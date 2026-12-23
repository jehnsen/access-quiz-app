import { randomInt } from 'node:crypto';
import { afterEach, describe, expect, it } from 'vitest';
import { formatProfileKey, generateProfileKey, normalizeProfileKey } from '../../lib/game/profile-key';
import type { GameResult } from '../../lib/game/progress';
import { ordinal, rankSeason, seasonEndsAt, seasonLabel, seasonOf, timeLeftText } from '../../lib/game/seasons';
import { ProfileStore } from '../../server/profile-store';

const DAY = 24 * 60 * 60_000;

function result(id: string, overrides: Partial<GameResult> = {}): GameResult {
  return {
    id,
    packName: 'Test',
    players: 2,
    rank: 1,
    score: 1_000,
    questions: 5,
    correct: { easy: 5, medium: 0, hard: 0 },
    bestStreak: 5,
    fastestMs: 2_000,
    topics: { Test: { correct: 5, total: 5 } },
    ...overrides,
  };
}

describe('profile keys', () => {
  it('reads back what it writes, however it is typed', () => {
    for (let i = 0; i < 50; i++) {
      const key = generateProfileKey(randomInt);
      expect(key).toMatch(/^QGC(-[A-Z0-9]{5}){4}$/);
      const body = normalizeProfileKey(key)!;
      expect(formatProfileKey(body)).toBe(key);
      expect(normalizeProfileKey(` ${key.toLowerCase().replaceAll('-', ' ')} `)).toBe(body);
      expect(normalizeProfileKey(body)).toBe(body);
    }
  });

  it('refuses anything that cannot be a key', () => {
    for (const raw of ['', 'QGC', 'QGC-BCDFG', 'BCDFG'.repeat(5) + 'B', 'OOOOO'.repeat(4)]) {
      expect(normalizeProfileKey(raw)).toBeNull();
    }
  });
});

describe('seasons', () => {
  it('names months and knows when they end', () => {
    const mid = new Date(2026, 11, 15, 12).getTime();
    expect(seasonOf(mid)).toBe('2026-12');
    expect(seasonEndsAt('2026-12')).toBe(new Date(2027, 0, 1).getTime());
    expect(seasonOf(seasonEndsAt('2026-12'))).toBe('2027-01');
    expect(seasonOf(seasonEndsAt('2026-12') - 1)).toBe('2026-12');
    expect(seasonLabel('2026-12')).toBe('December 2026');
  });

  it('ranks by XP, then wins, and shares a place only when both are level', () => {
    const totals = [
      { profileId: 'b', name: 'Ben', xp: 300, games: 3, wins: 1, lifetimeXp: 300 },
      { profileId: 'a', name: 'Ana', xp: 300, games: 2, wins: 2, lifetimeXp: 900 },
      { profileId: 'c', name: 'Cy', xp: 300, games: 3, wins: 1, lifetimeXp: 300 },
      { profileId: 'd', name: 'Dee', xp: 50, games: 1, wins: 0, lifetimeXp: 50 },
    ];
    expect(rankSeason(totals).map(({ name, rank }) => [name, rank])).toEqual([
      ['Ana', 1],
      ['Ben', 2],
      ['Cy', 2],
      ['Dee', 4],
    ]);
    expect(rankSeason(totals)[0]).toMatchObject({ level: 5, tier: 'Scholar' });
  });

  it.each([
    [1, '1st'],
    [2, '2nd'],
    [3, '3rd'],
    [4, '4th'],
    [11, '11th'],
    [12, '12th'],
    [13, '13th'],
    [21, '21st'],
    [102, '102nd'],
  ])('%i is %s', (n, text) => {
    expect(ordinal(n)).toBe(text);
  });

  it('counts the days left to midnight at the end of the month', () => {
    expect(timeLeftText(3 * 60 * 60_000)).toBe('Ends today');
    expect(timeLeftText(DAY + 1)).toBe('Ends tomorrow');
    expect(timeLeftText(8.5 * DAY)).toBe('Ends in 8 days');
  });
});

describe('ProfileStore', () => {
  let store: ProfileStore;
  afterEach(() => store.close());

  it('reserves a name for the key that made it', () => {
    store = new ProfileStore(':memory:');
    const made = store.claim('Ana', undefined, 0);
    if (!made.ok) throw new Error('expected a new profile');
    expect(made.newKey).toMatch(/^QGC-/);

    expect(store.claim('ana', undefined, 0)).toEqual({ ok: false });
    expect(store.claim('ANA', 'QGC-BCDFG-BCDFG-BCDFG-BCDFG', 0)).toEqual({ ok: false });
    expect(store.claim('ana', made.newKey!, 0)).toEqual({ ok: true, profile: made.profile, newKey: null });
    // A key for one name does not open another; a free name gets a profile of its own.
    const other = store.claim('Ben', made.newKey!, 0);
    expect(other).toMatchObject({ ok: true, newKey: expect.any(String) });
    expect(other.ok && other.profile.id).not.toBe(made.profile.id);
  });

  it('corrects a game without moving its date or season, and sums seasons', () => {
    store = new ProfileStore(':memory:');
    const ana = store.claim('Ana', undefined, 0);
    if (!ana.ok) throw new Error();
    const november = new Date(2026, 10, 20).getTime();
    const december = new Date(2026, 11, 2).getTime();
    store.record(ana.profile.id, result('g1:ana', { score: 100 }), november);
    store.record(ana.profile.id, result('g1:ana', { score: 900 }), december);
    store.record(ana.profile.id, result('g2:ana', { players: 1 }), december);

    const games = store.games(ana.profile.id);
    expect(games.map(({ id, score, playedAt }) => [id, score, playedAt])).toEqual([
      ['g1:ana', 900, november],
      ['g2:ana', 1_000, december],
    ]);
    expect(store.seasons()).toEqual(['2026-12', '2026-11']);
    const [november_] = store.seasonTotals('2026-11');
    // 50 to finish, 5 easy right answers, 100 for first of two.
    expect(november_).toMatchObject({ name: 'Ana', xp: 250, games: 1, wins: 1 });
    // Solo: no place XP and no win. Lifetime counts both games.
    expect(store.seasonTotals('2026-12')[0]).toMatchObject({ xp: 150, games: 1, wins: 0, lifetimeXp: 400 });
  });

  it('frees names of players who never finished a game, after a week', () => {
    store = new ProfileStore(':memory:');
    const idle = store.claim('Idle', undefined, 0);
    const busy = store.claim('Busy', undefined, 0);
    if (!idle.ok || !busy.ok) throw new Error();
    store.record(busy.profile.id, result('g:busy'), 0);

    const HOUR = 60 * 60_000;
    store.prune(6 * DAY);
    expect(store.claim('Idle', undefined, 0)).toEqual({ ok: false });
    store.prune(7 * DAY + HOUR);
    expect(store.claim('Idle', undefined, 0)).toMatchObject({ ok: true });
    expect(store.claim('Busy', undefined, 0)).toEqual({ ok: false });

    // Pruning runs at most once an hour.
    store.prune(7 * DAY + 90 * 60_000);
    expect(store.claim('Idle', undefined, 0)).toEqual({ ok: false });
    store.prune(7 * DAY + 2 * HOUR);
    expect(store.claim('Idle', undefined, 0)).toMatchObject({ ok: true });
  });

  it('deletes a player with all their games', () => {
    store = new ProfileStore(':memory:');
    const ana = store.claim('Ana', undefined, 0);
    if (!ana.ok) throw new Error();
    store.record(ana.profile.id, result('g:ana'), 0);
    store.delete(ana.profile.id);
    expect(store.byKey(ana.newKey!)).toBeNull();
    expect(store.games(ana.profile.id)).toEqual([]);
    expect(store.seasons()).toEqual([]);
  });
});
