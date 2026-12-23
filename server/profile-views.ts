import { formatProfileKey, normalizeProfileKey } from '../lib/game/profile-key';
import { rankSeason, seasonEndsAt, seasonOf, type SeasonEntry } from '../lib/game/seasons';
import type { LeaderboardEntry, LeaderboardView, ProfileView, Reply } from '../types/events';
import { fail } from './game-service';
import type { ProfileStore } from './profile-store';

/** How many places the board lists. Players of the asking browser are added below it. */
export const BOARD_SIZE = 100;

const done = <T>(data: T): Reply<T> => ({ ok: true, data });

export function leaderboardView(
  profiles: ProfileStore,
  season: string | undefined,
  keys: readonly string[],
  now: number,
): LeaderboardView {
  const current = seasonOf(now);
  const chosen = season ?? current;
  const yourIds = new Set(keys.flatMap((key) => profiles.byKey(key)?.id ?? []));
  const ranked = rankSeason(profiles.seasonTotals(chosen));
  const entry = ({ profileId, ...rest }: SeasonEntry): LeaderboardEntry => ({ ...rest, you: yourIds.has(profileId) });
  return {
    season: chosen,
    current: chosen === current,
    endsInMs: Math.max(0, seasonEndsAt(chosen) - now),
    seasons: [...new Set([current, ...profiles.seasons()])].sort().reverse(),
    entries: ranked.slice(0, BOARD_SIZE).map(entry),
    yours: ranked.slice(BOARD_SIZE).filter(({ profileId }) => yourIds.has(profileId)).map(entry),
  };
}

export function profileView(profiles: ProfileStore, key: string, now: number): Reply<ProfileView> {
  const profile = profiles.byKey(key);
  if (!profile) return fail('PROFILE_UNKNOWN');
  const season = seasonOf(now);
  const mine = rankSeason(profiles.seasonTotals(season)).find(({ profileId }) => profileId === profile.id);
  return done({
    name: profile.name,
    games: profiles.games(profile.id),
    season: { season, rank: mine?.rank ?? null, xp: mine?.xp ?? 0 },
  });
}

/** A recovery code typed on another device: hands back the player and their key, written out in full. */
export function recoverProfile(profiles: ProfileStore, code: string): Reply<{ name: string; key: string }> {
  const key = normalizeProfileKey(code);
  const profile = key ? profiles.byKey(key) : null;
  return profile && key ? done({ name: profile.name, key: formatProfileKey(key) }) : fail('PROFILE_UNKNOWN');
}

export function deleteProfile(profiles: ProfileStore, key: string): Reply<null> {
  const profile = profiles.byKey(key);
  if (!profile) return fail('PROFILE_UNKNOWN');
  profiles.delete(profile.id);
  return done(null);
}
