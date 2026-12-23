import { describe, expect, it } from 'vitest';
import { INTRO_MS, planShow } from '../../components/room/reveal-show';
import type { RevealedAnswer } from '../../types/events';

function answer(nickname: string, correct: boolean, responseMs: number, extra: Partial<RevealedAnswer> = {}): RevealedAnswer {
  return {
    playerId: nickname.toLowerCase(),
    nickname,
    text: nickname,
    responseMs,
    correct,
    overruled: false,
    close: false,
    points: correct ? 500 : 0,
    streakBonus: 0,
    ...extra,
  };
}

const names = (answers: RevealedAnswer[], skipped = false) =>
  planShow(answers, skipped).answers.map(({ answer: { nickname } }) => nickname);

describe('planShow', () => {
  const answers = [
    answer('Fast', true, 1_000),
    answer('Slow', true, 9_000),
    answer('Bold', false, 500),
    answer('Shy', false, 8_000),
    answer('Near', false, 4_000, { close: true }),
  ];

  it('brings in misses slowest first, then near misses, then right answers fastest first', () => {
    expect(names(answers)).toEqual(['Shy', 'Bold', 'Near', 'Fast', 'Slow']);
  });

  it('lands the answer after every miss and before every right answer', () => {
    const show = planShow(answers, false);
    const at = Object.fromEntries(show.answers.map(({ answer: { nickname }, at }) => [nickname, at]));
    expect(at.Shy).toBe(INTRO_MS);
    expect(show.answerAt).toBeGreaterThan(at.Near!);
    expect(at.Fast).toBeGreaterThan(show.answerAt);
    expect(at.Slow).toBeGreaterThan(at.Fast!);
    expect(show.marks).toEqual([...show.marks].sort((a, b) => a - b));
    for (const time of [INTRO_MS, show.answerAt, ...Object.values(at)]) expect(show.marks).toContain(time);
  });

  it('keeps an overruled answer where the automatic verdict put it', () => {
    const overruled = answers.map((each) => (each.nickname === 'Shy' ? { ...each, correct: true, overruled: true } : each));
    expect(names(overruled)).toEqual(names(answers));
  });

  it('fits a big room into the same time as a small one', () => {
    const crowd = Array.from({ length: 50 }, (_, i) => answer(`P${i}`, i % 2 === 0, 1_000 + i * 100));
    const show = planShow(crowd, false);
    expect(show.answers.at(-1)!.at).toBeLessThanOrEqual(9_000);
  });

  it('shows everything at once when the question was skipped', () => {
    const show = planShow(answers, true);
    expect(show.answerAt).toBe(0);
    expect(show.answers.every(({ at }) => at === 0)).toBe(true);
  });

  it('still has a drumroll when nobody missed', () => {
    const show = planShow([answer('Fast', true, 1_000)], false);
    expect(show.answerAt).toBeGreaterThan(INTRO_MS);
  });
});
