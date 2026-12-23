import { levelFor, type TierName } from './progress';

/**
 * A season is a calendar month, written "2026-12". The board ranks the XP earned
 * in games finished that month; levels and achievements count every game ever.
 *
 * Months follow the server's local time, so set TZ (for example Asia/Manila) to
 * make a season change at midnight where the players are.
 */

export const SEASON_PATTERN = /^\d{4}-(0[1-9]|1[0-2])$/;

const pad = (value: number) => String(value).padStart(2, '0');

export function seasonOf(timestamp: number): string {
  const date = new Date(timestamp);
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}`;
}

/** The moment the season ends and the next one starts. */
export function seasonEndsAt(season: string): number {
  const [year, month] = season.split('-').map(Number) as [number, number];
  return new Date(year, month, 1).getTime();
}

const MONTH = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });

/** "December 2026", the same in every time zone. */
export function seasonLabel(season: string): string {
  const [year, month] = season.split('-').map(Number) as [number, number];
  return MONTH.format(Date.UTC(year, month - 1, 15));
}

export interface SeasonTotals {
  profileId: string;
  name: string;
  /** XP from this season's games. */
  xp: number;
  games: number;
  wins: number;
  /** XP from every game ever, for the level. */
  lifetimeXp: number;
}

export interface SeasonEntry {
  profileId: string;
  rank: number;
  name: string;
  xp: number;
  games: number;
  wins: number;
  level: number;
  tier: TierName;
}

/**
 * Most XP first, then most wins. Players level on both share a place
 * ("1, 2, 2, 4"), listed by name so the order does not shift between visits.
 */
export function rankSeason(totals: readonly SeasonTotals[]): SeasonEntry[] {
  const sorted = [...totals].sort((a, b) => b.xp - a.xp || b.wins - a.wins || a.name.localeCompare(b.name));
  const entries: SeasonEntry[] = [];
  sorted.forEach(({ profileId, name, xp, games, wins, lifetimeXp }, index) => {
    const above = entries[index - 1];
    const tied = above !== undefined && above.xp === xp && above.wins === wins;
    const { level, tier } = levelFor(lifetimeXp);
    entries.push({ profileId, rank: tied ? above.rank : index + 1, name, xp, games, wins, level, tier });
  });
  return entries;
}

/** "1st", "2nd", "3rd", "4th", "11th", "22nd". */
export function ordinal(n: number): string {
  const tens = n % 100;
  const suffix = tens >= 11 && tens <= 13 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th');
  return `${n}${suffix}`;
}

const DAY_MS = 24 * 60 * 60_000;

/** "Ends in 8 days", "Ends tomorrow", "Ends today". */
export function timeLeftText(ms: number): string {
  const days = Math.ceil(ms / DAY_MS);
  if (days <= 1) return 'Ends today';
  if (days === 2) return 'Ends tomorrow';
  return `Ends in ${days - 1} days`;
}
