import type { Round } from './types';

export const BASE_POINTS = 500;
export const MAX_SPEED_BONUS = 500;
export const STREAK_BONUS = 100;
export const STREAK_THRESHOLD = 3;

export interface ScoredPlayer {
  id: string;
  nickname: string;
}

export interface RoundScore {
  points: number;
  streakBonus: number;
}

export interface Standing {
  playerId: string;
  nickname: string;
  rank: number;
  score: number;
  correctCount: number;
  streak: number;
  /** Total response time on correct answers; lower wins ties. */
  correctResponseMs: number;
}

export interface FastestAnswer {
  playerId: string;
  responseMs: number;
  text: string;
  question: string;
}

const NO_POINTS: RoundScore = { points: 0, streakBonus: 0 };

export function speedBonus(responseMs: number, durationMs: number): number {
  const remaining = 1 - responseMs / durationMs;
  return Math.round(MAX_SPEED_BONUS * Math.min(1, Math.max(0, remaining)));
}

/** Rounds that count: revealed and not voided by the host. */
function countedRounds(rounds: readonly Round[]): Round[] {
  return rounds.filter((round) => round.revealed && !round.skipped);
}

/**
 * Replays one player's game. Scores are always derived from the answers, never
 * stored, so overruling an old answer also corrects every later streak bonus.
 */
function replay(rounds: readonly Round[], playerId: string, durationMs: number) {
  const perRound: RoundScore[] = [];
  let score = 0;
  let streak = 0;
  let correctCount = 0;
  let correctResponseMs = 0;

  for (const round of rounds) {
    const submission = round.submissions[playerId];
    if (!round.revealed || round.skipped) {
      perRound.push(NO_POINTS);
      continue;
    }
    if (!submission?.correct) {
      streak = 0;
      perRound.push(NO_POINTS);
      continue;
    }
    streak += 1;
    correctCount += 1;
    correctResponseMs += submission.responseMs;
    const streakBonus = streak >= STREAK_THRESHOLD ? STREAK_BONUS : 0;
    const points = BASE_POINTS + speedBonus(submission.responseMs, durationMs) + streakBonus;
    score += points;
    perRound.push({ points, streakBonus });
  }
  return { perRound, score, streak, correctCount, correctResponseMs };
}

export function roundScore(
  rounds: readonly Round[],
  roundIndex: number,
  playerId: string,
  durationMs: number,
): RoundScore {
  return replay(rounds.slice(0, roundIndex + 1), playerId, durationMs).perRound[roundIndex] ?? NO_POINTS;
}

/** Ranked best first. Equal score and equal time share a rank ("1, 2, 2, 4"). */
export function computeStandings(
  rounds: readonly Round[],
  players: readonly ScoredPlayer[],
  durationMs: number,
): Standing[] {
  const standings = players.map((player): Standing => {
    const { score, streak, correctCount, correctResponseMs } = replay(rounds, player.id, durationMs);
    return {
      playerId: player.id,
      nickname: player.nickname,
      rank: 0,
      score,
      streak,
      correctCount,
      correctResponseMs,
    };
  });
  standings.sort((a, b) => b.score - a.score || a.correctResponseMs - b.correctResponseMs);
  standings.forEach((standing, index) => {
    const above = standings[index - 1];
    const tied =
      above !== undefined &&
      above.score === standing.score &&
      above.correctResponseMs === standing.correctResponseMs;
    standing.rank = tied ? above.rank : index + 1;
  });
  return standings;
}

export function fastestCorrectAnswer(rounds: readonly Round[]): FastestAnswer | null {
  let fastest: FastestAnswer | null = null;
  for (const round of countedRounds(rounds)) {
    for (const [playerId, submission] of Object.entries(round.submissions)) {
      if (!submission.correct) continue;
      if (fastest && fastest.responseMs <= submission.responseMs) continue;
      fastest = {
        playerId,
        responseMs: submission.responseMs,
        text: submission.text,
        question: round.question.question,
      };
    }
  }
  return fastest;
}
