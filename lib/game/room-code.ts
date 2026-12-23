/**
 * For random codes only. No 0/O, 1/I/L (easy to misread) and no vowels, so a
 * random code can never spell a word nobody wants on a shared screen.
 */
export const ROOM_CODE_ALPHABET = 'BCDFGHJKMNPQRSTVWXYZ23456789';
/** Random codes have exactly this length. Names chosen by a host may be longer. */
export const ROOM_CODE_MIN_LENGTH = 5;
export const ROOM_CODE_MAX_LENGTH = 20;

const PATTERN = new RegExp(`^[A-Z0-9]{${ROOM_CODE_MIN_LENGTH},${ROOM_CODE_MAX_LENGTH}}$`);

/** `randomInt(max)` must return an integer from 0 up to, not including, max. */
export function generateRoomCode(randomInt: (max: number) => number): string {
  return Array.from({ length: ROOM_CODE_MIN_LENGTH }, () => ROOM_CODE_ALPHABET[randomInt(ROOM_CODE_ALPHABET.length)]).join('');
}

export function normalizeRoomCode(raw: string): string {
  return raw.replace(/[\s-]/g, '').toUpperCase();
}

export function isRoomCode(code: string): boolean {
  return PATTERN.test(code);
}

/** The code in an invite link such as https://example.com/room/H7KPX. */
export function roomCodeFromLink(text: string): string | null {
  const code = normalizeRoomCode(/\/room\/([^/?#\s]+)/i.exec(text)?.[1] ?? '');
  return isRoomCode(code) ? code : null;
}
