import { describe, expect, it } from 'vitest';
import { computeAwards } from '../../lib/game/awards';
import type { Round, Submission } from '../../lib/game/types';
import { makeQuestion } from './helpers';

const DURATION = 15_000;

type Answers = Record<string, [text: string, correct: boolean, responseMs: number]>;

function round(answers: Answers, overrides: Partial<Round> = {}): Round {
  const submissions: Record<string, Submission> = {};
  for (const [playerId, [text, correct, responseMs]] of Object.entries(answers)) {
    submissions[playerId] = { text, correct, responseMs, overruled: false };
  }
  const question = makeQuestion('q', { answers: ['Fission'] });
  return { question, submissions, skipped: false, revealed: true, ...overrides };
}

const kinds = (rounds: Round[]) => computeAwards(rounds, DURATION).map(({ kind }) => kind);
const find = (rounds: Round[], kind: string) => computeAwards(rounds, DURATION).find((award) => award.kind === kind);

describe('computeAwards', () => {
  it('gives nothing for a game without answers', () => {
    expect(computeAwards([], DURATION)).toEqual([]);
    expect(kinds([round({})])).toEqual([]);
  });

  it('finds the fastest right answer and the fastest wrong one', () => {
    const rounds = [
      round({ ana: ['fission', true, 4_000], ben: ['no idea', false, 900], cy: ['gravity', false, 2_000] }),
      round({ ana: ['fission', true, 1_200], ben: ['', false, 50] }),
    ];
    expect(find(rounds, 'fastest')).toEqual({ kind: 'fastest', playerId: 'ana', text: 'fission', responseMs: 1_200 });
    // A blank answer is not confident about anything.
    expect(find(rounds, 'confident')).toEqual({
      kind: 'confident',
      playerId: 'ben',
      text: 'no idea',
      responseMs: 900,
      correctAnswer: 'Fission',
    });
  });

  it('gives the near miss to the closest guess, then the quickest', () => {
    const rounds = [
      round({ ana: ['gravity', false, 1_000], ben: ['fusion', false, 3_000], cy: ['fussion', false, 2_000] }),
      round({ ben: ['fusion', false, 500], cy: ['fussion', false, 2_500] }),
    ];
    // "fussion" is one edit from "fission" and "fusion" two; of the two "fussion"s, the quicker wins.
    expect(find(rounds, 'close')).toEqual({ kind: 'close', playerId: 'cy', text: 'fussion', correctAnswer: 'Fission' });
    // The fastest wrong answer is not the near miss, so it can win too.
    expect(find(rounds, 'confident')).toMatchObject({ playerId: 'ben', responseMs: 500 });
  });

  it('does not hand out the same guess twice', () => {
    const rounds = [round({ ana: ['fusion', false, 1_000] })];
    expect(kinds(rounds)).toEqual(['close']);
  });

  it('rewards the right answer with the least time to spare', () => {
    const rounds = [
      round({ ana: ['fission', true, 12_500], ben: ['fission', true, 14_600], cy: ['fission', true, 11_000] }),
    ];
    expect(find(rounds, 'buzzer')).toEqual({ kind: 'buzzer', playerId: 'ben', text: 'fission', spareMs: 400 });
    expect(find([round({ ana: ['fission', true, 11_000] })], 'buzzer')).toBeUndefined();
  });

  it('needs three in a row for a streak, and skipped questions neither add nor break', () => {
    const right = (ids: string[]) => round(Object.fromEntries(ids.map((id) => [id, ['fission', true, 5_000]])));
    expect(find([right(['ana']), right(['ana'])], 'streak')).toBeUndefined();

    const rounds = [
      right(['ana', 'ben']),
      right(['ana', 'ben']),
      round({}, { skipped: true }),
      right(['ana', 'ben']),
      right(['ben']),
      round({ ana: ['fission', true, 5_000], ben: ['wrong', false, 5_000] }),
    ];
    expect(find(rounds, 'streak')).toEqual({ kind: 'streak', playerId: 'ben', streak: 4 });
  });

  it('gives a tied streak to whoever reached it first', () => {
    const both = round({ ben: ['fission', true, 5_000], ana: ['fission', true, 5_000] });
    expect(find([both, both, both], 'streak')).toMatchObject({ playerId: 'ben', streak: 3 });
  });

  it('follows overrules, and ignores questions that do not count', () => {
    const overruled = round({ ana: ['fision', true, 800] });
    overruled.submissions.ana!.overruled = true;
    const unrevealed = round({ ben: ['fission', true, 100] }, { revealed: false });
    const skipped = round({ cy: ['fission', true, 100] }, { skipped: true });
    expect(find([overruled, unrevealed, skipped], 'fastest')).toMatchObject({ playerId: 'ana' });
  });
});
