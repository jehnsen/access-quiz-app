import { levenshtein } from './levenshtein';
import { canonicalNumber, normalizeText, stripUnits } from './normalize';
import type { Question } from './types';

export type AnswerVerdict = 'exact' | 'fuzzy' | 'rejected' | 'wrong';

type Checkable = Pick<Question, 'type' | 'answers' | 'reject' | 'units'>;

/** Typos allowed for an accepted answer of this (normalized) length. */
export function allowedTypos(length: number): number {
  if (length <= 4) return 0;
  if (length <= 8) return 1;
  return 2;
}

function digitsOf(text: string): string {
  return text.replace(/\P{N}+/gu, ' ').trim();
}

function judgeText(question: Checkable, raw: string): AnswerVerdict {
  const guess = normalizeText(raw);
  if (!guess) return 'wrong';

  const answers = question.answers.map(normalizeText);
  const rejects = (question.reject ?? []).map(normalizeText);
  if (answers.includes(guess)) return 'exact';
  if (rejects.includes(guess)) return 'rejected';

  let closestAnswer = Infinity;
  for (const answer of answers) {
    // Typo tolerance is for letters: "Apollo 13" is not a typo of "Apollo 11".
    if (digitsOf(answer) !== digitsOf(guess)) continue;
    const distance = levenshtein(guess, answer);
    if (distance <= allowedTypos([...answer].length)) {
      closestAnswer = Math.min(closestAnswer, distance);
    }
  }
  if (closestAnswer === Infinity) return 'wrong';

  const closestReject = Math.min(Infinity, ...rejects.map((reject) => levenshtein(guess, reject)));
  return closestReject <= closestAnswer ? 'rejected' : 'fuzzy';
}

function judgeNumber(question: Checkable, raw: string): AnswerVerdict {
  const units = question.units ?? [];
  const guessValue = canonicalNumber(raw, units);
  const guessText = normalizeText(stripUnits(raw, units));

  // An entry matches by value when both sides are numbers. Entries written as
  // words ("eight") match as text. Neither path tolerates typos.
  const matches = (entry: string): boolean => {
    const entryValue = canonicalNumber(entry, units);
    if (entryValue !== null) return guessValue === entryValue;
    return guessValue === null && guessText !== '' && guessText === normalizeText(entry);
  };

  if (question.answers.some(matches)) return 'exact';
  if ((question.reject ?? []).some(matches)) return 'rejected';
  return 'wrong';
}

/** Judges a typed answer. Order: exact answers, exact rejects, then fuzzy. */
export function judgeAnswer(question: Checkable, raw: string): AnswerVerdict {
  return question.type === 'number' ? judgeNumber(question, raw) : judgeText(question, raw);
}

/** How much of the nearest accepted answer a near miss must get right. */
export const NEAR_MISS = 0.6;

/**
 * How close a typed answer is to the nearest accepted one, from 0 to 1, by edit
 * distance. Null for number questions, where being one digit off is not close.
 */
export function closeness(question: Checkable, raw: string): number | null {
  if (question.type === 'number') return null;
  const guess = normalizeText(raw);
  if (!guess) return 0;
  let best = 0;
  for (const answer of question.answers.map(normalizeText)) {
    const longest = Math.max([...guess].length, [...answer].length);
    best = Math.max(best, 1 - levenshtein(guess, answer) / longest);
  }
  return best;
}

/** Spelled nearly like an accepted answer. Only worth saying when it was judged wrong. */
export function isNearMiss(question: Checkable, raw: string): boolean {
  return (closeness(question, raw) ?? 0) >= NEAR_MISS;
}

export function isCorrectAnswer(question: Checkable, raw: string): boolean {
  const verdict = judgeAnswer(question, raw);
  return verdict === 'exact' || verdict === 'fuzzy';
}
