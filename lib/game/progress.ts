import type { Difficulty } from './types';

/**
 * A player's progress across games. Like scores, nothing here is stored as a
 * total: XP, level, achievements and topics are all worked out from the list of
 * finished games, so an overruled answer corrects them too.
 */

/** One counted question of a finished game, from one player's point of view. */
export interface RecapEntry {
  roundIndex: number;
  category: string;
  difficulty: Difficulty;
  question: string;
  correctAnswer: string;
  explanation: string;
  /** Null when the player gave no answer. */
  answer: { text: string; responseMs: number; correct: boolean; points: number } | null;
}

export interface TopicResult {
  correct: number;
  total: number;
}

export interface GameResult {
  /** Unique per game and player. */
  id: string;
  packName: string;
  players: number;
  rank: number;
  score: number;
  questions: number;
  correct: Record<Difficulty, number>;
  bestStreak: number;
  fastestMs: number | null;
  topics: Record<string, TopicResult>;
}

export interface SavedGame extends GameResult {
  playedAt: number;
}

const DIFFICULTIES = ['easy', 'medium', 'hard'] as const satisfies readonly Difficulty[];

export const correctCount = ({ correct }: GameResult): number => correct.easy + correct.medium + correct.hard;

/** Beating nobody is not a win, and neither is a scoreless first place. */
export const isWin = ({ rank, players, score }: GameResult): boolean => rank === 1 && players > 1 && score > 0;

type GameFacts = Pick<GameResult, 'id' | 'packName' | 'players' | 'rank' | 'score'>;

/** Null when the player never answered: watching a game earns nothing. */
export function resultFromRecap(facts: GameFacts, recap: readonly RecapEntry[]): GameResult | null {
  if (!recap.some(({ answer }) => answer)) return null;
  const correct: Record<Difficulty, number> = { easy: 0, medium: 0, hard: 0 };
  const topics = new Map<string, TopicResult>();
  let streak = 0;
  let bestStreak = 0;
  let fastestMs: number | null = null;

  for (const { category, difficulty, answer } of recap) {
    const topic = topics.get(category) ?? { correct: 0, total: 0 };
    topic.total += 1;
    topics.set(category, topic);
    if (!answer?.correct) {
      streak = 0;
      continue;
    }
    topic.correct += 1;
    correct[difficulty] += 1;
    streak += 1;
    bestStreak = Math.max(bestStreak, streak);
    fastestMs = Math.min(fastestMs ?? Infinity, answer.responseMs);
  }
  return { ...facts, questions: recap.length, correct, bestStreak, fastestMs, topics: Object.fromEntries(topics) };
}

// --- XP and levels ---------------------------------------------------------

export const XP_FOR_FINISHING = 50;
export const XP_PER_CORRECT: Record<Difficulty, number> = { easy: 20, medium: 30, hard: 50 };
export const XP_FOR_PLACE = [100, 60, 30] as const;

export interface XpSource {
  reason: string;
  xp: number;
}

const ORDINALS = ['1st', '2nd', '3rd'] as const;

/** What a game paid, line by line. A place only pays if somebody finished below it. */
export function xpSources(game: GameResult): XpSource[] {
  const { rank, players, score, correct } = game;
  const right = correctCount(game);
  const sources: XpSource[] = [{ reason: 'Finished the game', xp: XP_FOR_FINISHING }];
  if (right > 0) {
    sources.push({
      reason: right === 1 ? '1 right answer' : `${right} right answers`,
      xp: DIFFICULTIES.reduce((sum, difficulty) => sum + correct[difficulty] * XP_PER_CORRECT[difficulty], 0),
    });
  }
  const place = XP_FOR_PLACE[rank - 1];
  if (place && rank < players && score > 0) {
    sources.push({ reason: `${ORDINALS[rank - 1]} of ${players} players`, xp: place });
  }
  return sources;
}

export const xpOf = (game: GameResult): number => xpSources(game).reduce((sum, { xp }) => sum + xp, 0);

/** Each level costs 50 XP more than the one before; the first costs 150. */
const costOfLevel = (level: number): number => 100 + 50 * level;

export const TIERS = [
  { name: 'Rookie', fromLevel: 1 },
  { name: 'Scholar', fromLevel: 5 },
  { name: 'Specialist', fromLevel: 10 },
  { name: 'Expert', fromLevel: 15 },
  { name: 'Master', fromLevel: 20 },
  { name: 'Grandmaster', fromLevel: 30 },
] as const;

export type TierName = (typeof TIERS)[number]['name'];

export interface Level {
  level: number;
  tier: TierName;
  /** The next tier, or null at the top. */
  nextTier: { name: TierName; fromLevel: number } | null;
  /** XP earned since this level started, and what the level costs in total. */
  into: number;
  needed: number;
}

export function levelFor(xp: number): Level {
  let level = 1;
  let into = xp;
  while (into >= costOfLevel(level)) {
    into -= costOfLevel(level);
    level += 1;
  }
  const next = TIERS.findIndex(({ fromLevel }) => fromLevel > level);
  const tier = TIERS.at(next === -1 ? -1 : next - 1)!;
  return { level, tier: tier.name, nextTier: TIERS[next] ?? null, into, needed: costOfLevel(level) };
}

// --- Achievements ----------------------------------------------------------

const FLAWLESS_MIN_QUESTIONS = 5;
const QUICK_MS = 3_000;

const sum = (games: readonly GameResult[], value: (game: GameResult) => number): number =>
  games.reduce((total, game) => total + value(game), 0);

interface AchievementRule {
  id: string;
  name: string;
  description: string;
  target: number;
  count: (games: readonly GameResult[]) => number;
}

const RULES = [
  {
    id: 'first-win',
    name: 'First win',
    description: 'Finish first against at least one other player.',
    target: 1,
    count: (games) => games.filter(isWin).length,
  },
  {
    id: 'flawless',
    name: 'Flawless',
    description: `Get every question right in a game of ${FLAWLESS_MIN_QUESTIONS} or more.`,
    target: 1,
    count: (games) =>
      games.filter((game) => game.questions >= FLAWLESS_MIN_QUESTIONS && correctCount(game) === game.questions).length,
  },
  {
    id: 'on-a-roll',
    name: 'On a roll',
    description: 'Get 5 in a row right in one game.',
    target: 5,
    count: (games) => Math.max(0, ...games.map(({ bestStreak }) => bestStreak)),
  },
  {
    id: 'quickdraw',
    name: 'Quickdraw',
    description: `Lock in a right answer in under ${QUICK_MS / 1000} seconds.`,
    target: 1,
    count: (games) => games.filter(({ fastestMs }) => fastestMs !== null && fastestMs < QUICK_MS).length,
  },
  {
    id: 'polymath',
    name: 'Polymath',
    description: 'Get a right answer in 10 different topics.',
    target: 10,
    count: (games) => topicTotals(games).filter(({ correct }) => correct > 0).length,
  },
  {
    id: 'deep-end',
    name: 'Deep end',
    description: 'Get 50 medium or hard questions right.',
    target: 50,
    count: (games) => sum(games, ({ correct }) => correct.medium + correct.hard),
  },
  {
    id: 'regular',
    name: 'Regular',
    description: 'Finish 10 games.',
    target: 10,
    count: (games) => games.length,
  },
  {
    id: 'century',
    name: 'Century',
    description: 'Get 100 questions right.',
    target: 100,
    count: (games) => sum(games, correctCount),
  },
] as const satisfies readonly AchievementRule[];

export type AchievementId = (typeof RULES)[number]['id'];

export interface Achievement {
  id: AchievementId;
  name: string;
  description: string;
  target: number;
  /** Never more than the target. */
  count: number;
  unlocked: boolean;
}

export function achievements(games: readonly GameResult[]): Achievement[] {
  return RULES.map(({ id, name, description, target, count }) => {
    const reached = Math.min(target, count(games));
    return { id, name, description, target, count: reached, unlocked: reached >= target };
  });
}

// --- Summary ---------------------------------------------------------------

export interface Topic extends TopicResult {
  name: string;
}

/** Most-asked first, because a topic asked once says little. */
export function topicTotals(games: readonly GameResult[]): Topic[] {
  const totals = new Map<string, Topic>();
  for (const { topics } of games) {
    for (const [name, { correct, total }] of Object.entries(topics)) {
      const topic = totals.get(name) ?? { name, correct: 0, total: 0 };
      topic.correct += correct;
      topic.total += total;
      totals.set(name, topic);
    }
  }
  return [...totals.values()].sort((a, b) => b.total - a.total || b.correct - a.correct || a.name.localeCompare(b.name));
}

export interface Progress extends Level {
  xp: number;
  games: number;
  wins: number;
  questions: number;
  correct: number;
  bestStreak: number;
  fastestMs: number | null;
  achievements: Achievement[];
  topics: Topic[];
}

export function summarize(games: readonly GameResult[]): Progress {
  const xp = sum(games, xpOf);
  const times = games.flatMap(({ fastestMs }) => (fastestMs === null ? [] : [fastestMs]));
  return {
    ...levelFor(xp),
    xp,
    games: games.length,
    wins: games.filter(isWin).length,
    questions: sum(games, ({ questions }) => questions),
    correct: sum(games, correctCount),
    bestStreak: Math.max(0, ...games.map(({ bestStreak }) => bestStreak)),
    fastestMs: times.length > 0 ? Math.min(...times) : null,
    achievements: achievements(games),
    topics: topicTotals(games),
  };
}

// --- Reading saved games ---------------------------------------------------

const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isFinite(value) && value >= 0;

/** Browser storage can hold anything, so check before trusting it. */
export function isSavedGame(value: unknown): value is SavedGame {
  if (!isObject(value)) return false;
  const { id, packName, playedAt, players, rank, score, questions, correct, bestStreak, fastestMs, topics } = value;
  return (
    typeof id === 'string' &&
    typeof packName === 'string' &&
    [playedAt, players, rank, score, questions, bestStreak].every(isCount) &&
    (fastestMs === null || isCount(fastestMs)) &&
    isObject(correct) &&
    DIFFICULTIES.every((difficulty) => isCount(correct[difficulty])) &&
    isObject(topics) &&
    Object.values(topics).every((topic) => isObject(topic) && isCount(topic.correct) && isCount(topic.total))
  );
}
