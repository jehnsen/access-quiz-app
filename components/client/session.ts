import type { Credentials } from '@/types/events';
import { readStorage, writeStorage } from './storage';

/**
 * localStorage lets a closed tab come back. sessionStorage says which of several
 * windows in the same browser is which player, so two people (or one tester) can
 * share a browser profile without sharing an identity.
 */
const keyFor = (code: string) => `quizgc:session:${code}`;

export interface SavedSession {
  sessionToken: string;
  hostToken: string | null;
  /** True when this very tab was using the session, e.g. after a refresh. */
  fromThisTab: boolean;
}

function parse(raw: string | null, fromThisTab: boolean): SavedSession | null {
  if (!raw) return null;
  try {
    const data: unknown = JSON.parse(raw);
    if (typeof data !== 'object' || data === null || !('sessionToken' in data)) return null;
    if (typeof data.sessionToken !== 'string') return null;
    const hostToken = 'hostToken' in data && typeof data.hostToken === 'string' ? data.hostToken : null;
    return { sessionToken: data.sessionToken, hostToken, fromThisTab };
  } catch {
    return null;
  }
}

export function loadSession(code: string): SavedSession | null {
  return parse(readStorage('session', keyFor(code)), true) ?? parse(readStorage('local', keyFor(code)), false);
}

export function saveSession({ code, sessionToken, hostToken }: Credentials): void {
  const value = JSON.stringify({ sessionToken, hostToken });
  writeStorage('session', keyFor(code), value);
  writeStorage('local', keyFor(code), value);
}

export function clearSession(code: string): void {
  writeStorage('session', keyFor(code), null);
  writeStorage('local', keyFor(code), null);
}
