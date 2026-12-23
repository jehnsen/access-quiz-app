export const NICKNAME_MIN = 2;
export const NICKNAME_MAX = 20;

/** Removes invisible characters, stacked accents and extra spaces. */
export function cleanNickname(raw: string): string {
  return raw
    .normalize('NFKC')
    .replace(/\s+/gu, ' ')
    .replace(/[\p{C}\p{Default_Ignorable_Code_Point}]/gu, '')
    .replace(/(\p{M}{2})\p{M}+/gu, '$1')
    .trim();
}

export function isValidNickname(nickname: string): boolean {
  const length = [...nickname].length;
  return length >= NICKNAME_MIN && length <= NICKNAME_MAX;
}

/** Two nicknames with the same key count as the same name. */
export function nicknameKey(nickname: string): string {
  return cleanNickname(nickname).toLowerCase();
}
