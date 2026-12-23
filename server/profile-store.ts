import { createHash, randomInt, randomUUID } from 'node:crypto';
import { mkdirSync } from 'node:fs';
import path from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { nicknameKey } from '../lib/game/nickname';
import { generateProfileKey, normalizeProfileKey } from '../lib/game/profile-key';
import { isSavedGame, isWin, xpOf, type GameResult, type SavedGame } from '../lib/game/progress';
import { seasonOf, type SeasonTotals } from '../lib/game/seasons';

export interface Profile {
  id: string;
  name: string;
}

export type Claim =
  | { ok: true; profile: Profile; /** Only for a profile made just now. */ newKey: string | null }
  | { ok: false };

/** Profiles that never finished a game are forgotten after this long, freeing their name. */
const UNPLAYED_TTL_MS = 7 * 24 * 60 * 60_000;
const PRUNE_EVERY_MS = 60 * 60_000;

const SCHEMA = `
  CREATE TABLE IF NOT EXISTS profiles (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    name_key TEXT NOT NULL UNIQUE,
    key_hash TEXT NOT NULL UNIQUE,
    created_at INTEGER NOT NULL
  ) STRICT;
  CREATE TABLE IF NOT EXISTS results (
    id TEXT PRIMARY KEY,
    profile_id TEXT NOT NULL REFERENCES profiles(id) ON DELETE CASCADE,
    season TEXT NOT NULL,
    played_at INTEGER NOT NULL,
    xp INTEGER NOT NULL,
    won INTEGER NOT NULL,
    data TEXT NOT NULL
  ) STRICT;
  CREATE INDEX IF NOT EXISTS results_by_season ON results (season, profile_id);
  CREATE INDEX IF NOT EXISTS results_by_profile ON results (profile_id, played_at);
`;

/** Only the hash is stored, so a copy of the database cannot be used to sign in. */
const hashKey = (key: string): string => createHash('sha256').update(key).digest('hex');

const isUniqueViolation = (error: unknown): boolean =>
  error instanceof Error && /UNIQUE constraint failed/.test(error.message);

/**
 * Players and their finished games, in one SQLite file. Every call is
 * synchronous and short, so it is safe inside a room's lock. `:memory:` keeps
 * everything in memory, for tests.
 */
export class ProfileStore {
  private readonly db: DatabaseSync;
  private lastPruneAt = 0;

  constructor(file: string) {
    if (file !== ':memory:') mkdirSync(path.dirname(path.resolve(file)), { recursive: true });
    this.db = new DatabaseSync(file);
    this.db.exec('PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL; PRAGMA busy_timeout = 2000;');
    this.db.exec(SCHEMA);
  }

  /**
   * The profile to play as under this name. A key that belongs to the name signs
   * in. A free name makes a new profile. A name that belongs to someone else, to
   * a key that does not match, is refused.
   */
  claim(name: string, rawKey: string | undefined, now: number): Claim {
    const nameKey = nicknameKey(name);
    const key = rawKey === undefined ? null : normalizeProfileKey(rawKey);
    if (key) {
      const owner = this.byKey(key);
      if (owner && nicknameKey(owner.name) === nameKey) return { ok: true, profile: owner, newKey: null };
    }
    if (this.db.prepare('SELECT 1 FROM profiles WHERE name_key = ?').get(nameKey)) return { ok: false };

    const newKey = generateProfileKey(randomInt);
    const profile = { id: randomUUID(), name };
    try {
      this.db
        .prepare('INSERT INTO profiles (id, name, name_key, key_hash, created_at) VALUES (?, ?, ?, ?, ?)')
        .run(profile.id, name, nameKey, hashKey(normalizeProfileKey(newKey)!), now);
    } catch (error) {
      if (isUniqueViolation(error)) return { ok: false };
      throw error;
    }
    return { ok: true, profile, newKey };
  }

  byKey(rawKey: string): Profile | null {
    const key = normalizeProfileKey(rawKey);
    if (!key) return null;
    const row = this.db.prepare('SELECT id, name FROM profiles WHERE key_hash = ?').get(hashKey(key));
    return row ? { id: String(row.id), name: String(row.name) } : null;
  }

  /** Adds a finished game, or corrects it after an overrule. It keeps its first date and season. */
  record(profileId: string, result: GameResult, now: number): void {
    this.db
      .prepare(
        `INSERT INTO results (id, profile_id, season, played_at, xp, won, data) VALUES (?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT (id) DO UPDATE SET xp = excluded.xp, won = excluded.won, data = excluded.data`,
      )
      .run(result.id, profileId, seasonOf(now), now, xpOf(result), isWin(result) ? 1 : 0, JSON.stringify(result));
  }

  /** Oldest first. */
  games(profileId: string): SavedGame[] {
    const rows = this.db
      .prepare('SELECT data, played_at FROM results WHERE profile_id = ? ORDER BY played_at, id')
      .all(profileId);
    return rows.flatMap((row) => {
      const game: unknown = { ...(JSON.parse(String(row.data)) as object), playedAt: Number(row.played_at) };
      return isSavedGame(game) ? [game] : [];
    });
  }

  /** Everyone who finished a game in the season, unsorted. */
  seasonTotals(season: string): SeasonTotals[] {
    const rows = this.db
      .prepare(
        `SELECT p.id, p.name, SUM(r.xp) AS xp, COUNT(*) AS games, SUM(r.won) AS wins,
           (SELECT SUM(xp) FROM results WHERE profile_id = p.id) AS lifetime_xp
         FROM results r JOIN profiles p ON p.id = r.profile_id
         WHERE r.season = ?
         GROUP BY p.id`,
      )
      .all(season);
    return rows.map((row) => ({
      profileId: String(row.id),
      name: String(row.name),
      xp: Number(row.xp),
      games: Number(row.games),
      wins: Number(row.wins),
      lifetimeXp: Number(row.lifetime_xp),
    }));
  }

  /** Seasons that have at least one game, newest first. */
  seasons(): string[] {
    return this.db
      .prepare('SELECT DISTINCT season FROM results ORDER BY season DESC LIMIT 24')
      .all()
      .map((row) => String(row.season));
  }

  /** Removes the player and every game they finished. */
  delete(profileId: string): void {
    this.db.prepare('DELETE FROM profiles WHERE id = ?').run(profileId);
  }

  /** Frees names held by profiles that never finished a game. Runs at most once an hour. */
  prune(now: number): void {
    if (now - this.lastPruneAt < PRUNE_EVERY_MS) return;
    this.lastPruneAt = now;
    this.db
      .prepare('DELETE FROM profiles WHERE created_at < ? AND NOT EXISTS (SELECT 1 FROM results WHERE profile_id = profiles.id)')
      .run(now - UNPLAYED_TTL_MS);
  }

  close(): void {
    this.db.close();
  }
}
