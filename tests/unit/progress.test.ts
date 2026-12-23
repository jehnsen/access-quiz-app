import { describe, expect, it } from 'vitest';
import {
  isSavedGame,
  levelFor,
  resultFromRecap,
  summarize,
  topicTotals,
  xpOf,
  xpSources,
  type GameResult,
  type RecapEntry,
} from '../../lib/game/progress';

const facts = { id: 'g:p', packName: 'Pack', players: 3, rank: 1, score: 1_000 };

/** "r" is right, "w" wrong and "-" no answer. */
function recap(verdicts: string, overrides: Partial<RecapEntry> = {}): RecapEntry[] {
  return [...verdicts].map((verdict, roundIndex) => ({
    roundIndex,
    category: 'Test',
    difficulty: 'easy',
    question: '?',
    correctAnswer: '!',
    explanation: '.',
    answer: verdict === '-' ? null : { text: 'x', responseMs: 5_000 - roundIndex, correct: verdict === 'r', points: 0 },
    ...overrides,
  }));
}

function game(overrides: Partial<GameResult> = {}): GameResult {
  return { ...resultFromRecap(facts, recap('rrwrr'))!, ...overrides };
}

const unlocked = (games: GameResult[]) =>
  summarize(games)
    .achievements.filter((each) => each.unlocked)
    .map(({ id }) => id);

describe('resultFromRecap', () => {
  it('counts right answers, topics, the best streak and the fastest right answer', () => {
    expect(resultFromRecap(facts, [...recap('rrw'), ...recap('r', { category: 'Art', difficulty: 'hard' })])).toEqual({
      ...facts,
      questions: 4,
      correct: { easy: 2, medium: 0, hard: 1 },
      bestStreak: 2,
      fastestMs: 4_999,
      topics: { Test: { correct: 2, total: 3 }, Art: { correct: 1, total: 1 } },
    });
  });

  it('breaks a streak on a blank answer, and has no fastest time without a right one', () => {
    expect(resultFromRecap(facts, recap('r-r'))).toMatchObject({ bestStreak: 1, questions: 3 });
    expect(resultFromRecap(facts, recap('w'))).toMatchObject({ bestStreak: 0, fastestMs: null });
  });

  it('gives nothing to somebody who never answered', () => {
    expect(resultFromRecap(facts, recap('---'))).toBeNull();
    expect(resultFromRecap(facts, [])).toBeNull();
  });

  it('copes with a custom topic named like an object property', () => {
    const result = resultFromRecap(facts, recap('r', { category: '__proto__' }))!;
    expect(topicTotals([JSON.parse(JSON.stringify(result))])).toEqual([{ name: '__proto__', correct: 1, total: 1 }]);
  });
});

describe('XP', () => {
  it('pays for finishing, for right answers by difficulty, and for the place', () => {
    const played = game({ correct: { easy: 1, medium: 1, hard: 1 }, rank: 2 });
    expect(xpSources(played)).toEqual([
      { reason: 'Finished the game', xp: 50 },
      { reason: '3 right answers', xp: 100 },
      { reason: '2nd of 3 players', xp: 60 },
    ]);
    expect(xpOf(played)).toBe(210);
  });

  it.each([
    ['playing alone', { players: 1, rank: 1 }],
    ['coming last', { players: 2, rank: 2 }],
    ['a shared first place without points', { players: 2, rank: 1, score: 0 }],
    ['fourth place', { players: 9, rank: 4 }],
  ])('pays no place bonus for %s', (_, overrides) => {
    expect(xpSources(game(overrides)).map(({ reason }) => reason)).toEqual(['Finished the game', '4 right answers']);
  });
});

describe('levelFor', () => {
  it.each([
    [0, 1, 0, 150],
    [149, 1, 149, 150],
    [150, 2, 0, 200],
    [349, 2, 199, 200],
    [350, 3, 0, 250],
  ])('%i XP is level %i', (xp, level, into, needed) => {
    expect(levelFor(xp)).toMatchObject({ level, into, needed });
  });

  it('names the tier and the next one, up to the last', () => {
    expect(levelFor(0)).toMatchObject({ tier: 'Rookie', nextTier: { name: 'Scholar', fromLevel: 5 } });
    expect(levelFor(899)).toMatchObject({ level: 4, tier: 'Rookie' });
    expect(levelFor(900)).toMatchObject({ level: 5, tier: 'Scholar' });
    expect(levelFor(1_000_000)).toMatchObject({ tier: 'Grandmaster', nextTier: null });
  });
});

describe('achievements', () => {
  it('starts with none', () => {
    expect(unlocked([])).toEqual([]);
    expect(summarize([])).toMatchObject({ level: 1, games: 0, wins: 0, bestStreak: 0, fastestMs: null, topics: [] });
  });

  it('needs somebody to beat for a win', () => {
    expect(unlocked([game()])).toEqual(['first-win']);
    expect(unlocked([game({ players: 1 })])).toEqual([]);
    expect(unlocked([game({ score: 0 })])).toEqual([]);
  });

  it('needs five questions for a flawless game', () => {
    const solo = { ...facts, players: 1 };
    expect(unlocked([resultFromRecap(solo, recap('rrrr'))!])).toEqual([]);
    expect(unlocked([resultFromRecap(solo, recap('rrrrr'))!])).toEqual(['flawless', 'on-a-roll']);
  });

  it('counts only answers under three seconds as quick', () => {
    expect(unlocked([game({ players: 1, fastestMs: 3_000 })])).toEqual([]);
    expect(unlocked([game({ players: 1, fastestMs: 2_999 })])).toEqual(['quickdraw']);
  });

  it('adds up across games and never shows more than the target', () => {
    const topics = Object.fromEntries(Array.from({ length: 12 }, (_, i) => [`T${i}`, { correct: 1, total: 1 }]));
    const games = Array.from({ length: 11 }, () => game({ players: 1, topics, correct: { easy: 0, medium: 4, hard: 6 } }));
    expect(unlocked(games)).toEqual(['polymath', 'deep-end', 'regular', 'century']);
    expect(summarize(games).achievements.every(({ count, target }) => count <= target)).toBe(true);
  });
});

describe('isSavedGame', () => {
  const saved = { ...game(), playedAt: 1 };

  it('accepts what the app saves, after a round trip through JSON', () => {
    expect(isSavedGame(JSON.parse(JSON.stringify(saved)))).toBe(true);
    expect(isSavedGame({ ...saved, fastestMs: null })).toBe(true);
  });

  it.each([
    null,
    [],
    'text',
    {},
    { ...saved, score: '12' },
    { ...saved, rank: -1 },
    { ...saved, correct: { easy: 1 } },
    { ...saved, topics: { Art: 3 } },
    { ...saved, playedAt: undefined },
  ])('refuses anything else: %j', (value) => {
    expect(isSavedGame(value)).toBe(false);
  });
});
