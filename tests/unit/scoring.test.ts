import { describe, expect, it } from 'vitest';
import { pickQuestions } from '../../lib/game/pick-questions';
import { computeStandings, fastestCorrectAnswer, roundScore, speedBonus } from '../../lib/game/scoring';
import type { Round, Submission } from '../../lib/game/types';
import { makeQuestion } from './helpers';

const DURATION = 10_000;
const ana = { id: 'ana', nickname: 'Ana' };
const ben = { id: 'ben', nickname: 'Ben' };
const cy = { id: 'cy', nickname: 'Cy' };

type Answers = Record<string, [correct: boolean, responseMs: number]>;

function round(answers: Answers, overrides: Partial<Round> = {}): Round {
  const submissions: Record<string, Submission> = {};
  for (const [playerId, [correct, responseMs]] of Object.entries(answers)) {
    submissions[playerId] = { text: `${playerId} text`, correct, responseMs, overruled: false };
  }
  return { question: makeQuestion('q'), submissions, skipped: false, revealed: true, ...overrides };
}

describe('speedBonus', () => {
  it.each([
    [0, 500],
    [2_500, 375],
    [5_000, 250],
    [10_000, 0],
    [12_000, 0],
    [-5, 500],
  ])('%i ms of 10 s gives %i', (ms, bonus) => {
    expect(speedBonus(ms, DURATION)).toBe(bonus);
  });
});

describe('scores and streaks', () => {
  it('gives 500 plus speed for correct, 0 for wrong and blank', () => {
    const standings = computeStandings([round({ ana: [true, 5_000], ben: [false, 100] })], [ana, ben, cy], DURATION);
    expect(standings.map((s) => [s.playerId, s.score])).toEqual([
      ['ana', 750],
      ['ben', 0],
      ['cy', 0],
    ]);
  });

  it('adds 100 from the third correct answer in a row and stops when the streak breaks', () => {
    const correct = () => round({ ana: [true, DURATION] });
    const rounds = [correct(), correct(), correct(), correct(), round({ ana: [false, 1] }), correct()];
    const points = rounds.map((_, i) => roundScore(rounds, i, 'ana', DURATION));
    expect(points.map((p) => p.points)).toEqual([500, 500, 600, 600, 0, 500]);
    expect(points.map((p) => p.streakBonus)).toEqual([0, 0, 100, 100, 0, 0]);
  });

  it('breaks a streak on a blank answer but not on a skipped question', () => {
    const correct = () => round({ ana: [true, DURATION] });
    const withSkip = [correct(), correct(), round({}, { skipped: true }), correct()];
    expect(roundScore(withSkip, 3, 'ana', DURATION).streakBonus).toBe(100);
    const withBlank = [correct(), correct(), round({}), correct()];
    expect(roundScore(withBlank, 3, 'ana', DURATION).streakBonus).toBe(0);
  });

  it('gives nothing for skipped or unrevealed rounds', () => {
    const rounds = [round({ ana: [true, 0] }, { skipped: true }), round({ ana: [true, 0] }, { revealed: false })];
    expect(computeStandings(rounds, [ana], DURATION)[0]?.score).toBe(0);
    expect(fastestCorrectAnswer(rounds)).toBeNull();
  });
});

describe('ranking', () => {
  it('breaks ties by lowest total response time on correct answers', () => {
    // Both score 1250: Ana 750 + 500, Ben 500 + 750, but over different times.
    const rounds = [
      round({ ana: [true, 5_000], ben: [true, 10_000] }),
      round({ ana: [true, 10_000], ben: [true, 4_999] }),
    ];
    const standings = computeStandings(rounds, [ana, ben], DURATION);
    expect(standings.map((s) => s.score)).toEqual([1250, 1250]);
    expect(standings.map((s) => s.playerId)).toEqual(['ben', 'ana']);
    expect(standings.map((s) => s.rank)).toEqual([1, 2]);
  });

  it('shares a rank only when score and time are both equal', () => {
    const standings = computeStandings(
      [round({ ana: [true, 1_000], ben: [true, 1_000], cy: [true, 2_000] })],
      [cy, ana, ben],
      DURATION,
    );
    expect(standings.map((s) => s.rank)).toEqual([1, 1, 3]);
  });

  it('ignores time spent on wrong answers', () => {
    const [first] = computeStandings([round({ ana: [false, 9_000] })], [ana], DURATION);
    expect(first?.correctResponseMs).toBe(0);
  });
});

describe('fastestCorrectAnswer', () => {
  it('ignores faster wrong answers', () => {
    const fastest = fastestCorrectAnswer([
      round({ ana: [false, 100], ben: [true, 3_000] }),
      round({ ana: [true, 2_000], ben: [true, 2_500] }),
    ]);
    expect(fastest).toMatchObject({ playerId: 'ana', responseMs: 2_000 });
  });
});

describe('pickQuestions', () => {
  const pool = Array.from({ length: 10 }, (_, i) => makeQuestion(String(i)));

  it('returns distinct questions', () => {
    const picked = pickQuestions(pool, 5, new Set(), Math.random);
    expect(new Set(picked.map((q) => q.id)).size).toBe(5);
  });

  it('uses unseen questions first, then repeats old ones', () => {
    const used = new Set(['0', '1', '2', '3', '4', '5', '6']);
    const ids = pickQuestions(pool, 5, used, Math.random).map((q) => q.id);
    expect(ids).toEqual(expect.arrayContaining(['7', '8', '9']));
    expect(new Set(ids).size).toBe(5);
  });
});
