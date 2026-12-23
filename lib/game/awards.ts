import { closeness, NEAR_MISS } from './answer-check';
import { fastestCorrectAnswer, STREAK_THRESHOLD } from './scoring';
import type { Round } from './types';

/** A right answer with this little time left on the clock was a close call. */
export const BUZZER_MS = 3_000;

/**
 * Light-hearted titles handed out on the results screen. Like scores, they are
 * worked out from the answers, so an overruled answer changes them too.
 */
export type Award =
  | { kind: 'fastest'; playerId: string; text: string; responseMs: number }
  | { kind: 'streak'; playerId: string; streak: number }
  | { kind: 'buzzer'; playerId: string; text: string; spareMs: number }
  | { kind: 'close'; playerId: string; text: string; correctAnswer: string }
  | { kind: 'confident'; playerId: string; text: string; responseMs: number; correctAnswer: string };

interface Entry {
  roundIndex: number;
  playerId: string;
  text: string;
  responseMs: number;
  correct: boolean;
  round: Round;
}

function entriesOf(rounds: readonly Round[]): Entry[] {
  return rounds.flatMap((round, roundIndex) =>
    round.revealed && !round.skipped
      ? Object.entries(round.submissions).map(([playerId, { text, responseMs, correct }]) => ({
          roundIndex,
          playerId,
          text,
          responseMs,
          correct,
          round,
        }))
      : [],
  );
}

/** The first item that sorts lowest, so ties go to whoever got there first. */
function first<T>(items: readonly T[], compare: (a: T, b: T) => number): T | null {
  let best: T | null = null;
  for (const item of items) if (best === null || compare(item, best) < 0) best = item;
  return best;
}

function longestStreak(rounds: readonly Round[]): { playerId: string; streak: number } | null {
  const counted = rounds.filter(({ revealed, skipped }) => revealed && !skipped);
  const playerIds = [...new Set(counted.flatMap(({ submissions }) => Object.keys(submissions)))];
  const current = new Map<string, number>();
  let best: { playerId: string; streak: number } | null = null;
  for (const round of counted) {
    for (const playerId of playerIds) {
      const streak = round.submissions[playerId]?.correct ? (current.get(playerId) ?? 0) + 1 : 0;
      current.set(playerId, streak);
      if (streak >= STREAK_THRESHOLD && streak > (best?.streak ?? 0)) best = { playerId, streak };
    }
  }
  return best;
}

export function computeAwards(rounds: readonly Round[], durationMs: number): Award[] {
  const entries = entriesOf(rounds);
  const wrong = entries.filter(({ correct, text }) => !correct && text.trim() !== '');
  const awards: Award[] = [];

  const fastest = fastestCorrectAnswer(rounds);
  if (fastest) {
    const { playerId, text, responseMs } = fastest;
    awards.push({ kind: 'fastest', playerId, text, responseMs });
  }

  const streak = longestStreak(rounds);
  if (streak) awards.push({ kind: 'streak', ...streak });

  const spare = ({ responseMs }: Entry) => Math.max(0, durationMs - responseMs);
  const buzzer = first(
    entries.filter((entry) => entry.correct && spare(entry) <= BUZZER_MS),
    (a, b) => spare(a) - spare(b),
  );
  if (buzzer) awards.push({ kind: 'buzzer', playerId: buzzer.playerId, text: buzzer.text, spareMs: spare(buzzer) });

  // The closest guess, and of equally close ones the quickest: that hurts most.
  const near = wrong.flatMap((entry) => {
    const score = closeness(entry.round.question, entry.text) ?? 0;
    return score >= NEAR_MISS ? [{ entry, score }] : [];
  });
  const close = first(near, (a, b) => b.score - a.score || a.entry.responseMs - b.entry.responseMs)?.entry ?? null;
  if (close) {
    awards.push({
      kind: 'close',
      playerId: close.playerId,
      text: close.text,
      correctAnswer: close.round.question.answers[0]!,
    });
  }

  // A different answer from the near miss, so one guess does not win twice.
  const confident = first(
    wrong.filter((entry) => entry !== close),
    (a, b) => a.responseMs - b.responseMs,
  );
  if (confident) {
    awards.push({
      kind: 'confident',
      playerId: confident.playerId,
      text: confident.text,
      responseMs: confident.responseMs,
      correctAnswer: confident.round.question.answers[0]!,
    });
  }

  return awards;
}
