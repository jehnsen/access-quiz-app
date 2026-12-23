import { useMemo, useSyncExternalStore } from 'react';
import { isSavedGame, summarize, type GameResult, type Progress, type SavedGame } from '@/lib/game/progress';
import { readStorage, writeStorage } from './storage';

/** There are no accounts, so progress lives in this browser only. */
const GAMES_KEY = 'quizgc:games';

const listeners = new Set<() => void>();
const NO_GAMES: SavedGame[] = [];
let cache: { raw: string | null; games: SavedGame[] } = { raw: null, games: NO_GAMES };

function parse(raw: string | null): SavedGame[] {
  if (!raw) return NO_GAMES;
  try {
    const data: unknown = JSON.parse(raw);
    return Array.isArray(data) ? data.filter(isSavedGame) : NO_GAMES;
  } catch {
    return NO_GAMES;
  }
}

function readGames(): SavedGame[] {
  const raw = readStorage('local', GAMES_KEY);
  if (raw !== cache.raw) cache = { raw, games: parse(raw) };
  return cache.games;
}

function writeGames(games: SavedGame[]): void {
  writeStorage('local', GAMES_KEY, games.length > 0 ? JSON.stringify(games) : null);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  // Fires when another window of this browser finishes a game.
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** Oldest first. Null while rendering on the server, where nothing is known. */
export function useSavedGames(): SavedGame[] | null {
  return useSyncExternalStore(subscribe, readGames, () => null);
}

export function useProgress(): Progress | null {
  const games = useSavedGames();
  return useMemo(() => games && summarize(games), [games]);
}

/** Adds a game, or corrects it if the host overruled an answer afterwards. */
export function saveGame(result: GameResult): void {
  const games = readGames();
  const known = games.find(({ id }) => id === result.id);
  const saved: SavedGame = { ...result, playedAt: known?.playedAt ?? Date.now() };
  if (known && JSON.stringify(known) === JSON.stringify(saved)) return;
  writeGames(known ? games.map((game) => (game.id === result.id ? saved : game)) : [...games, saved]);
}

export function clearGames(): void {
  writeGames([]);
}
