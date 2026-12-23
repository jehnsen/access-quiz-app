import { ROOM_CODE_ALPHABET } from './room-code';

/**
 * A player's key, which is also their recovery code: "QGC-7KX4M-..." typed on
 * another device brings the player there. 20 characters from a 28-letter
 * alphabet is about 96 bits, far beyond guessing. It is shown in groups of five,
 * and dashes, spaces and case do not matter when typed back.
 */

const GROUPS = 4;
const GROUP_LENGTH = 5;
const PREFIX = 'QGC';
export const PROFILE_KEY_LENGTH = GROUPS * GROUP_LENGTH;

export function generateProfileKey(randomInt: (max: number) => number): string {
  const body = Array.from({ length: PROFILE_KEY_LENGTH }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]);
  return formatProfileKey(body.join(''));
}

/** "QGC-XXXXX-XXXXX-XXXXX-XXXXX" from the 20 characters of a normalized key. */
export function formatProfileKey(body: string): string {
  const groups = Array.from({ length: GROUPS }, (_, i) => body.slice(i * GROUP_LENGTH, (i + 1) * GROUP_LENGTH));
  return [PREFIX, ...groups].join('-');
}

/** The 20 characters that matter, or null if this cannot be a key. */
export function normalizeProfileKey(raw: string): string | null {
  const compact = raw.toUpperCase().replace(/[^A-Z0-9]/g, '');
  const body = compact.startsWith(PREFIX) && compact.length === PREFIX.length + PROFILE_KEY_LENGTH ? compact.slice(PREFIX.length) : compact;
  if (body.length !== PROFILE_KEY_LENGTH) return null;
  return [...body].every((character) => ROOM_CODE_ALPHABET.includes(character)) ? body : null;
}
