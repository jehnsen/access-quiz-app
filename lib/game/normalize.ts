/**
 * Text form used for every comparison: lowercase, no accents, no punctuation,
 * single spaces, no leading article.
 *
 * "+" and "#" survive when they directly follow a letter, because dropping them
 * would make "C++", "C#" and "C" the same answer.
 */
export function normalizeText(raw: string): string {
  return raw
    .normalize('NFKD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s+#]/gu, '')
    .replace(/(?<![\p{L}+#])[+#]+/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^(?:an?|the) (?=\S)/, '');
}

function cleanNumeric(raw: string): string {
  return raw
    .replace(/º/g, '°')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\u2212\u2012\u2013]/g, '-')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[\s.,!?]+$/, '');
}

/** Removes one listed unit from the end ("360 degrees") or start ("$5"). */
export function stripUnits(raw: string, units: readonly string[] = []): string {
  const value = cleanNumeric(raw);
  const candidates = units
    .map(cleanNumeric)
    .filter((unit) => unit.length > 0)
    .sort((a, b) => b.length - a.length);
  for (const unit of candidates) {
    if (value.endsWith(unit)) return value.slice(0, -unit.length).trim();
    if (value.startsWith(unit)) return value.slice(unit.length).trim();
  }
  return value;
}

/**
 * Canonical decimal string for a number, or null if the text is not one.
 * Comparing strings instead of floats keeps long numbers exact.
 */
export function canonicalNumber(raw: string, units: readonly string[] = []): string | null {
  const match = /^([+-]?) ?(\d{1,3}(?:,\d{3})+|\d{1,3}(?: \d{3})+|\d*)(?:\.(\d+))?$/.exec(
    stripUnits(raw, units),
  );
  if (!match) return null;
  const [, sign, integerPart = '', fractionPart = ''] = match;
  if (!integerPart && !fractionPart) return null;

  const integer = integerPart.replace(/[, ]/g, '').replace(/^0+(?=\d)/, '') || '0';
  const fraction = fractionPart.replace(/0+$/, '');
  const value = fraction ? `${integer}.${fraction}` : integer;
  return sign === '-' && value !== '0' ? `-${value}` : value;
}
