import type { GameTimings } from './types';

export const QUESTION_COUNTS = [5, 10, 15, 20] as const;
export const SECONDS_PER_QUESTION = [10, 15, 20, 30] as const;

export type QuestionCount = (typeof QUESTION_COUNTS)[number];
export type SecondsPerQuestion = (typeof SECONDS_PER_QUESTION)[number];

export const DEFAULT_QUESTION_COUNT: QuestionCount = 10;
export const DEFAULT_SECONDS_PER_QUESTION: SecondsPerQuestion = 15;

export const MAX_ANSWER_LENGTH = 100;

export const DEFAULT_TIMINGS: GameTimings = {
  countdownMs: 3_000,
  lockedMs: 1_500,
  // Long enough for the answers to come in one by one, then be read.
  revealMs: 15_000,
  leaderboardMs: 6_000,
};
