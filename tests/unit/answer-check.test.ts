import { describe, expect, it } from 'vitest';
import { allowedTypos, closeness, isCorrectAnswer, isNearMiss, judgeAnswer } from '../../lib/game/answer-check';
import { levenshtein } from '../../lib/game/levenshtein';
import { canonicalNumber, normalizeText } from '../../lib/game/normalize';

const text = (answers: string[], reject: string[] = []) => ({ type: 'text' as const, answers, reject });
const number = (answers: string[], units: string[] = [], reject: string[] = []) => ({
  type: 'number' as const,
  answers,
  units,
  reject,
});

describe('normalizeText', () => {
  it.each([
    ['  Radioactive   Decay ', 'radioactive decay'],
    ['José Rizal', 'jose rizal'],
    ['Biñan', 'binan'],
    ["Newton's Laws!", 'newtons laws'],
    ['The Beatles', 'beatles'],
    ['an apple', 'apple'],
    ['A tale', 'tale'],
    ['a', 'a'],
    ['The', 'the'],
    ['Theatre', 'theatre'],
    ['Android', 'android'],
    ['the the', 'the'],
    ['TCP/IP', 'tcpip'],
    ['ＨＴＭＬ', 'html'],
    ['C++', 'c++'],
    ['C#', 'c#'],
    ['#1 + 2', '1 2'],
    ['?!...', ''],
  ])('%j -> %j', (raw, expected) => {
    expect(normalizeText(raw)).toBe(expected);
  });
});

describe('levenshtein', () => {
  it.each([
    ['', '', 0],
    ['', 'abc', 3],
    ['fision', 'fission', 1],
    ['fusion', 'fission', 2],
    ['fision', 'fusion', 1],
    ['kitten', 'sitting', 3],
  ])('%j vs %j = %i, in both directions', (a, b, distance) => {
    expect(levenshtein(a, b)).toBe(distance);
    expect(levenshtein(b, a)).toBe(distance);
  });
});

describe('typo allowance', () => {
  it.each([
    [1, 0],
    [4, 0],
    [5, 1],
    [8, 1],
    [9, 2],
    [30, 2],
  ])('length %i allows %i typos', (length, typos) => {
    expect(allowedTypos(length)).toBe(typos);
  });

  it('applies exactly at the boundaries', () => {
    expect(isCorrectAnswer(text(['Mars']), 'Marz')).toBe(false);
    expect(isCorrectAnswer(text(['Venus']), 'Venis')).toBe(true);
    expect(isCorrectAnswer(text(['Venus']), 'Vinis')).toBe(false);
    expect(isCorrectAnswer(text(['hydrogen']), 'hidrogen')).toBe(true);
    expect(isCorrectAnswer(text(['hydrogen']), 'hidrogin')).toBe(false);
    expect(isCorrectAnswer(text(['Archimedes']), 'Arkimedis')).toBe(false);
    expect(isCorrectAnswer(text(['Archimedes']), 'Archimedis')).toBe(true);
    expect(isCorrectAnswer(text(['Archimedes']), 'Arcimedis')).toBe(true);
  });
});

describe('text answers: cases required by the brief', () => {
  it('"fision" matches "fission"', () => {
    expect(judgeAnswer(text(['fission']), 'fision')).toBe('fuzzy');
  });

  it('"fusion" does not match "fission" when listed in reject', () => {
    expect(judgeAnswer(text(['fission'], ['fusion']), 'fusion')).toBe('rejected');
  });

  it('"radioactive decy" matches "radioactive decay"', () => {
    expect(judgeAnswer(text(['radioactive decay']), 'radioactive decy')).toBe('fuzzy');
  });

  it('"180" does not match "360"', () => {
    expect(judgeAnswer(number(['360']), '180')).toBe('wrong');
  });
});

describe('reject entries', () => {
  // "fision" is one edit from "fission" and one edit from "fusion", so the
  // equal-distance rule marks it wrong. Listing it as an accepted variant wins,
  // because exact answers are checked first.
  it('marks a guess wrong when it is equally close to a reject entry', () => {
    expect(judgeAnswer(text(['fission'], ['fusion']), 'fision')).toBe('rejected');
    expect(judgeAnswer(text(['fission', 'fision'], ['fusion']), 'fision')).toBe('exact');
  });

  it('marks a guess wrong when it is closer to a reject entry', () => {
    expect(judgeAnswer(text(['stalactite'], ['stalagmite']), 'stalaxmite')).toBe('rejected');
  });

  it('still accepts a guess that is closer to the answer', () => {
    expect(judgeAnswer(text(['stalactite'], ['stalagmite']), 'stalactit')).toBe('fuzzy');
  });

  it('checks exact answers before exact rejects', () => {
    expect(judgeAnswer(text(['Holland'], ['the Holland']), 'holland')).toBe('exact');
  });
});

describe('text answers: other rules', () => {
  it('accepts any listed variant, ignoring case, accents and punctuation', () => {
    const question = text(['José Rizal', 'Rizal']);
    for (const guess of ['jose rizal', 'JOSÉ RIZAL!', 'rizal', 'the rizal']) {
      expect(judgeAnswer(question, guess)).toBe('exact');
    }
  });

  it('is wrong for blank and punctuation-only guesses', () => {
    expect(isCorrectAnswer(text(['Mars']), '   ')).toBe(false);
    expect(isCorrectAnswer(text(['Mars']), '???')).toBe(false);
  });

  it('never treats a different digit as a typo', () => {
    expect(isCorrectAnswer(text(['Apollo 11']), 'Apollo 13')).toBe(false);
    expect(isCorrectAnswer(text(['Apollo 11']), 'Apolo 11')).toBe(true);
  });

  it('keeps C, C++ and C# apart', () => {
    expect(isCorrectAnswer(text(['C++']), 'C')).toBe(false);
    expect(isCorrectAnswer(text(['C#']), 'C++')).toBe(false);
    expect(isCorrectAnswer(text(['C#']), 'c#')).toBe(true);
  });
});

describe('canonicalNumber', () => {
  it.each([
    ['360', [], '360'],
    [' 1,000 ', [], '1000'],
    ['12,345,678.50', [], '12345678.5'],
    ['300 000', [], '300000'],
    ['007', [], '7'],
    ['.5', [], '0.5'],
    ['0.0', [], '0'],
    ['-0', [], '0'],
    ['\u221240', [], '-40'],
    ['+5', [], '5'],
    ['360.', [], '360'],
    ['360 degrees', ['degrees'], '360'],
    ['360°', ['°'], '360'],
    ['360º', ['°'], '360'],
    ['360DEGREES', ['degrees'], '360'],
    ['$5', ['$'], '5'],
    ['9007199254740993', [], '9007199254740993'],
  ])('%j with units %j -> %j', (raw, units, expected) => {
    expect(canonicalNumber(raw, units)).toBe(expected);
  });

  it.each(['', 'abc', '3,14', '1,00', '1.2.3', '0x10', '1e3', '12 34', '360 degrees', '-'])('%j is not a number', (raw) => {
    expect(canonicalNumber(raw)).toBeNull();
  });
});

describe('number answers', () => {
  const circle = number(['360'], ['degrees', 'degree', '°']);

  it.each(['360', '360 degrees', '360°', '360 °', '360.0', '0360', '360 Degrees!'])('accepts %j for 360 degrees', (guess) => {
    expect(isCorrectAnswer(circle, guess)).toBe(true);
  });

  it.each(['180', '36', '3600', '-360', '361', '360 radians', '3.60', ''])('refuses %j for 360 degrees', (guess) => {
    expect(isCorrectAnswer(circle, guess)).toBe(false);
  });

  it('never applies typo tolerance to numbers', () => {
    expect(isCorrectAnswer(number(['123456789']), '123456780')).toBe(false);
  });

  it('does not confuse decimals or signs that share the same digits', () => {
    expect(isCorrectAnswer(number(['3.6']), '36')).toBe(false);
    expect(isCorrectAnswer(number(['-40']), '40')).toBe(false);
  });

  it('matches number words only when they are listed', () => {
    expect(isCorrectAnswer(number(['8', 'eight'], ['legs']), 'Eight')).toBe(true);
    expect(isCorrectAnswer(number(['8', 'eight'], ['legs']), 'eight legs')).toBe(true);
    expect(isCorrectAnswer(number(['8']), 'eight')).toBe(false);
  });

  it('reports a listed near-miss as rejected', () => {
    expect(judgeAnswer(number(['206'], [], ['208']), '208')).toBe('rejected');
  });
});

describe('near misses', () => {
  it('scores how much of the nearest accepted answer a guess got right', () => {
    expect(closeness(text(['Jupiter']), 'jupiter')).toBe(1);
    expect(closeness(text(['Fission']), 'fusion')).toBeCloseTo(5 / 7);
    expect(closeness(text(['Mars', 'Jupiter']), 'jupitr')).toBeCloseTo(6 / 7);
    expect(closeness(text(['Jupiter']), '')).toBe(0);
  });

  it.each([
    ['fusion', ['Fission'], true],
    ['Apollo 13', ['Apollo 11'], true],
    ['Canberra', ['Sydney'], false],
    ['my forehead', ['Jupiter'], false],
    ['Ag', ['Au'], false],
  ])('%j for %j is a near miss: %s', (guess, answers, expected) => {
    expect(isNearMiss(text(answers), guess)).toBe(expected);
  });

  it('never calls a number close', () => {
    expect(closeness(number(['1969']), '1968')).toBeNull();
    expect(isNearMiss(number(['1969']), '1968')).toBe(false);
  });
});
