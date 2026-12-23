import { describe, expect, it } from 'vitest';
import { judgeAnswer } from '../../lib/game/answer-check';
import { loadPacks } from '../../server/packs';

const packs = await loadPacks('data/packs');

describe('starter packs', () => {
  it('has the four packs of 25 questions, with ids unique across all of them', () => {
    expect(packs.map((pack) => pack.name)).toEqual([
      'General Knowledge',
      'Philippines',
      'Science & Math',
      'Tech & Programming',
    ]);
    for (const pack of packs) expect(pack.questions).toHaveLength(25);
    expect(new Set(packs.flatMap((pack) => pack.questions.map((question) => question.id))).size).toBe(100);
  });

  const questions = packs.flatMap((pack) => pack.questions.map((question) => [question.id, question] as const));

  it.each(questions)('%s accepts every listed answer and refuses every reject', (_, question) => {
    for (const answer of question.answers) expect([answer, judgeAnswer(question, answer)]).toEqual([answer, 'exact']);
    for (const reject of question.reject ?? []) expect([reject, judgeAnswer(question, reject)]).toEqual([reject, 'rejected']);
  });

  it.each(questions)('%s does not print its answer in the question', (_, question) => {
    const words = ` ${question.question.toLowerCase()} `;
    for (const answer of question.answers) {
      if (answer.length > 3) expect(words).not.toContain(` ${answer.toLowerCase()} `);
    }
  });

  it('accepts "fision" for fission even though "fusion" is a reject', () => {
    const fission = questions.find(([id]) => id === 'sm-fission')![1];
    expect(judgeAnswer(fission, 'fision')).toBe('exact');
    expect(judgeAnswer(fission, 'fusion')).toBe('rejected');
  });

  it('accepts typical ways of typing awkward answers', () => {
    const accepts = (id: string, guess: string) => {
      const verdict = judgeAnswer(questions.find(([questionId]) => questionId === id)![1], guess);
      expect([id, guess, verdict === 'exact' || verdict === 'fuzzy']).toEqual([id, guess, true]);
    };
    accepts('tp-binary-search', 'O(logn)');
    accepts('tp-binary-search', 'o(log(n))');
    accepts('sm-minus-forty', '-40°C');
    accepts('sm-minus-forty', 'minus 40 degrees');
    accepts('sm-power-two', '1,024');
    accepts('sm-co2', 'CO₂');
    accepts('sm-circle', '360 degrees');
    accepts('ph-lapulapu', 'Lapu-Lapu');
    accepts('ph-noli', 'jose rizal');
    accepts('gk-vatican', 'the vatican');
    accepts('tp-ram', 'random-access memory');
  });
});
