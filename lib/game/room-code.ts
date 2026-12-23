/**
 * No 0/O, 1/I/L (easy to misread) and no vowels, so a random code can never
 * spell a word nobody wants on a shared screen.
 */
export const ROOM_CODE_ALPHABET = 'BCDFGHJKMNPQRSTVWXYZ23456789';
export const ROOM_CODE_LENGTH = 5;

const PATTERN = new RegExp(`^[${ROOM_CODE_ALPHABET}]{${ROOM_CODE_LENGTH}}$`);

/** `randomInt(max)` must return an integer from 0 up to, not including, max. */
export function generateRoomCode(randomInt: (max: number) => number): string {
  return Array.from({ length: ROOM_CODE_LENGTH }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');
}

export function normalizeRoomCode(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function isRoomCode(code: string): boolean {
  return PATTERN.test(code);
}
