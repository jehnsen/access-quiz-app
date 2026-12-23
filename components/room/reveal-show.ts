import type { RevealedAnswer } from '@/types/events';

/**
 * The reveal as a short show, in milliseconds from the start of the phase. The
 * misses come in one by one, slowest first, so the most confident wrong answer
 * is the last of them. Near misses follow, then a beat, then the answer lands
 * and the right answers pour in, fastest first.
 *
 * Timed from the server's clock, so a refresh or a late arrival joins the show
 * where everyone else is instead of starting it again.
 */

export const INTRO_MS = 1_000;
const MISS_STEP_MS = 650;
const MISSES_WITHIN_MS = 4_500;
const BEAT_MS = 1_000;
const AFTER_ANSWER_MS = 500;
const RIGHT_STEP_MS = 220;
const RIGHTS_WITHIN_MS = 1_500;

export interface TimedAnswer {
  answer: RevealedAnswer;
  at: number;
}

export interface RevealShow {
  /** In the order they appear. */
  answers: TimedAnswer[];
  /** When the right answer lands on the stage. */
  answerAt: number;
  /** Every moment something changes, for the clock to watch. */
  marks: number[];
}

/** The automatic verdict. Ordering by it means an overrule never moves an answer. */
const judgedRight = ({ correct, overruled }: RevealedAnswer): boolean => correct !== overruled;

function spaced(answers: readonly RevealedAnswer[], start: number, step: number, within: number): TimedAnswer[] {
  const gap = Math.min(step, within / Math.max(1, answers.length));
  return answers.map((answer, i) => ({ answer, at: Math.round(start + i * gap) }));
}

export function planShow(answers: readonly RevealedAnswer[], skipped: boolean): RevealShow {
  if (skipped) {
    return { answers: answers.map((answer) => ({ answer, at: 0 })), answerAt: 0, marks: [0] };
  }
  const slowestFirst = (a: RevealedAnswer, b: RevealedAnswer) => b.responseMs - a.responseMs;
  const misses = answers.filter((answer) => !judgedRight(answer));
  const ordered = [
    ...misses.filter(({ close }) => !close).sort(slowestFirst),
    ...misses.filter(({ close }) => close).sort(slowestFirst),
  ];
  const right = answers.filter(judgedRight).sort((a, b) => a.responseMs - b.responseMs);

  const timedMisses = spaced(ordered, INTRO_MS, MISS_STEP_MS, MISSES_WITHIN_MS);
  const answerAt = (timedMisses.at(-1)?.at ?? INTRO_MS) + BEAT_MS;
  const timedRight = spaced(right, answerAt + AFTER_ANSWER_MS, RIGHT_STEP_MS, RIGHTS_WITHIN_MS);
  const timed = [...timedMisses, ...timedRight];
  const marks = [...new Set([INTRO_MS, answerAt, ...timed.map(({ at }) => at)])].sort((a, b) => a - b);
  return { answers: timed, answerAt, marks };
}
