import { useSyncExternalStore } from 'react';
import { cleanNickname, nicknameKey } from '@/lib/game/nickname';
import type { ProfileGrant } from '@/types/events';
import { readStorage, writeStorage } from './storage';

/**
 * The players this browser can play as, most recently used first. Each name
 * has its own key, so windows of one browser can still be different players.
 * The key is the only proof of who someone is: losing it, without the recovery
 * code written down, loses the player.
 */
const PROFILES_KEY = 'quizgc:profiles';

export interface SavedProfile {
  name: string;
  key: string;
}

const listeners = new Set<() => void>();
const NONE: SavedProfile[] = [];
let cache: { raw: string | null; profiles: SavedProfile[] } = { raw: null, profiles: NONE };

function parse(raw: string | null): SavedProfile[] {
  if (!raw) return NONE;
  try {
    const data: unknown = JSON.parse(raw);
    if (!Array.isArray(data)) return NONE;
    return data.filter(
      (each): each is SavedProfile =>
        typeof each === 'object' && each !== null && typeof each.name === 'string' && typeof each.key === 'string',
    );
  } catch {
    return NONE;
  }
}

function read(): SavedProfile[] {
  const raw = readStorage('local', PROFILES_KEY);
  if (raw !== cache.raw) cache = { raw, profiles: parse(raw) };
  return cache.profiles;
}

function write(profiles: SavedProfile[]): void {
  writeStorage('local', PROFILES_KEY, profiles.length > 0 ? JSON.stringify(profiles) : null);
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

/** Null while rendering on the server, where nothing is known. */
export function useSavedProfiles(): SavedProfile[] | null {
  return useSyncExternalStore(subscribe, read, () => null);
}

const sameName = (a: string, b: string) => nicknameKey(a) === nicknameKey(b);

/** The key this browser holds for a name, to send when joining under it. */
export function profileKeyFor(name: string): string | undefined {
  return read().find((profile) => sameName(profile.name, name))?.key;
}

/** Keeps a new key, or moves a known player to the front after playing as them. */
export function rememberProfile({ name, key }: ProfileGrant): void {
  const profiles = read();
  const known = profiles.find((profile) => sameName(profile.name, name));
  const kept = key ?? known?.key;
  if (!kept) return;
  const others = profiles.filter((profile) => !sameName(profile.name, name));
  write([{ name: known?.name ?? cleanNickname(name), key: kept }, ...others]);
}

export function forgetProfile(key: string): void {
  write(read().filter((profile) => profile.key !== key));
}
