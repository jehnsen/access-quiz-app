import { isCorrectAnswer } from './answer-check';
import type { GameState, GameTimings, Phase, Question, Round } from './types';

export type GameEvent =
  | { type: 'START'; questions: Question[]; secondsPerQuestion: number }
  | { type: 'TIMEOUT' }
  | { type: 'SUBMIT'; playerId: string; roundIndex: number; text: string }
  | { type: 'LOCK' }
  | { type: 'SKIP' }
  | { type: 'NEXT' }
  | { type: 'PAUSE' }
  | { type: 'RESUME' }
  | { type: 'END' }
  | { type: 'OVERRULE'; playerId: string; roundIndex: number; correct: boolean }
  | { type: 'RESET' };

export type GameErrorCode =
  | 'INVALID_ACTION'
  | 'TOO_EARLY'
  | 'TIME_UP'
  | 'PAUSED'
  | 'ALREADY_ANSWERED'
  | 'WRONG_ROUND'
  | 'NO_SUCH_ANSWER';

export type TransitionResult =
  | { ok: true; state: GameState }
  | { ok: false; error: GameErrorCode };

/** Every event a phase accepts. Anything else is refused. */
const ALLOWED: Record<Phase, ReadonlySet<GameEvent['type']>> = {
  lobby: new Set(['START']),
  countdown: new Set(['TIMEOUT', 'PAUSE', 'RESUME', 'END']),
  question: new Set(['TIMEOUT', 'SUBMIT', 'LOCK', 'SKIP', 'PAUSE', 'RESUME', 'END']),
  locked: new Set(['TIMEOUT', 'PAUSE', 'RESUME', 'END']),
  reveal: new Set(['TIMEOUT', 'NEXT', 'PAUSE', 'RESUME', 'END', 'OVERRULE']),
  leaderboard: new Set(['TIMEOUT', 'NEXT', 'PAUSE', 'RESUME', 'END', 'OVERRULE']),
  finished: new Set(['RESET', 'OVERRULE']),
};

/** Events that make no sense while the clock is stopped. */
const BLOCKED_WHILE_PAUSED: ReadonlySet<GameEvent['type']> = new Set(['TIMEOUT', 'SUBMIT', 'LOCK', 'PAUSE']);

export function createGame(now: number): GameState {
  return {
    phase: 'lobby',
    phaseStartedAt: now,
    phaseEndsAt: null,
    pausedAt: null,
    secondsPerQuestion: 0,
    questions: [],
    rounds: [],
  };
}

export function currentRoundIndex(state: GameState): number {
  return state.rounds.length - 1;
}

export function currentRound(state: GameState): Round | null {
  return state.rounds.at(-1) ?? null;
}

export function isLastRound(state: GameState): boolean {
  return state.rounds.length >= state.questions.length;
}

/** True when somebody is playing and every one of them has answered. */
export function everyoneAnswered(state: GameState, playerIds: readonly string[]): boolean {
  const round = currentRound(state);
  if (state.phase !== 'question' || !round || playerIds.length === 0) return false;
  return playerIds.every((id) => round.submissions[id] !== undefined);
}

function durationOf(phase: Phase, state: GameState, timings: GameTimings): number | null {
  switch (phase) {
    case 'countdown':
      return timings.countdownMs;
    case 'question':
      return state.secondsPerQuestion * 1000;
    case 'locked':
      return timings.lockedMs;
    case 'reveal':
      return timings.revealMs;
    case 'leaderboard':
      return timings.leaderboardMs;
    case 'lobby':
    case 'finished':
      return null;
  }
}

function enter(phase: Phase, state: GameState, now: number, timings: GameTimings): GameState {
  const duration = durationOf(phase, state, timings);
  return {
    ...state,
    phase,
    phaseStartedAt: now,
    phaseEndsAt: duration === null ? null : now + duration,
    pausedAt: null,
  };
}

function updateLastRound(state: GameState, change: Partial<Round>): GameState {
  const last = state.rounds.length - 1;
  return { ...state, rounds: state.rounds.map((round, i) => (i === last ? { ...round, ...change } : round)) };
}

function startNextRound(state: GameState, now: number, timings: GameTimings): GameState {
  const question = state.questions[state.rounds.length];
  if (!question) return enter('finished', state, now, timings);
  const round: Round = { question, submissions: {}, skipped: false, revealed: false };
  return enter('countdown', { ...state, rounds: [...state.rounds, round] }, now, timings);
}

/** Where a phase goes when its timer runs out or the host presses "Next". */
function advance(state: GameState, now: number, timings: GameTimings): GameState {
  switch (state.phase) {
    case 'countdown':
      return enter('question', state, now, timings);
    case 'question':
      return enter('locked', state, now, timings);
    case 'locked':
      return enter('reveal', updateLastRound(state, { revealed: true }), now, timings);
    case 'reveal':
      // The final screen is the last round's leaderboard, so don't spoil it.
      return enter(isLastRound(state) ? 'finished' : 'leaderboard', state, now, timings);
    case 'leaderboard':
      return startNextRound(state, now, timings);
    case 'lobby':
    case 'finished':
      return state;
  }
}

/** The whole game as a pure function: same state, event and time, same result. */
export function transition(
  state: GameState,
  event: GameEvent,
  now: number,
  timings: GameTimings,
): TransitionResult {
  const fail = (error: GameErrorCode): TransitionResult => ({ ok: false, error });
  const done = (next: GameState): TransitionResult => ({ ok: true, state: next });

  if (event.type === 'SUBMIT' && event.roundIndex !== currentRoundIndex(state)) return fail('WRONG_ROUND');
  if (!ALLOWED[state.phase].has(event.type)) {
    const roundIsOver = ['locked', 'reveal', 'leaderboard'].includes(state.phase);
    return fail(event.type === 'SUBMIT' && roundIsOver ? 'TIME_UP' : 'INVALID_ACTION');
  }
  if (state.pausedAt !== null && BLOCKED_WHILE_PAUSED.has(event.type)) return fail('PAUSED');

  switch (event.type) {
    case 'START':
      if (event.questions.length === 0) return fail('INVALID_ACTION');
      return done(
        startNextRound(
          { ...createGame(now), questions: event.questions, secondsPerQuestion: event.secondsPerQuestion },
          now,
          timings,
        ),
      );

    case 'TIMEOUT':
      if (state.phaseEndsAt === null || now < state.phaseEndsAt) return fail('TOO_EARLY');
      return done(advance(state, now, timings));

    case 'SUBMIT': {
      const round = currentRound(state);
      if (!round) return fail('INVALID_ACTION');
      if (round.submissions[event.playerId]) return fail('ALREADY_ANSWERED');
      if (state.phaseEndsAt !== null && now > state.phaseEndsAt) return fail('TIME_UP');
      const submission = {
        text: event.text,
        responseMs: Math.max(0, now - state.phaseStartedAt),
        correct: isCorrectAnswer(round.question, event.text),
        overruled: false,
      };
      return done(
        updateLastRound(state, { submissions: { ...round.submissions, [event.playerId]: submission } }),
      );
    }

    case 'LOCK':
    case 'NEXT':
      return done(advance(state, now, timings));

    case 'SKIP':
      return done(enter('reveal', updateLastRound(state, { skipped: true, revealed: true }), now, timings));

    case 'PAUSE':
      return done({ ...state, pausedAt: now });

    case 'RESUME': {
      if (state.pausedAt === null) return fail('INVALID_ACTION');
      const pausedFor = now - state.pausedAt;
      return done({
        ...state,
        pausedAt: null,
        // Shifting the start too keeps response times free of paused time.
        phaseStartedAt: state.phaseStartedAt + pausedFor,
        phaseEndsAt: state.phaseEndsAt === null ? null : state.phaseEndsAt + pausedFor,
      });
    }

    case 'END':
      return done(
        enter('finished', { ...state, rounds: state.rounds.filter((round) => round.revealed) }, now, timings),
      );

    case 'OVERRULE': {
      const round = state.rounds[event.roundIndex];
      if (!round?.revealed || round.skipped) return fail('INVALID_ACTION');
      const submission = round.submissions[event.playerId];
      if (!submission) return fail('NO_SUCH_ANSWER');
      const updated = {
        ...submission,
        correct: event.correct,
        overruled: event.correct !== isCorrectAnswer(round.question, submission.text),
      };
      return done({
        ...state,
        rounds: state.rounds.map((other, i) =>
          i === event.roundIndex
            ? { ...round, submissions: { ...round.submissions, [event.playerId]: updated } }
            : other,
        ),
      });
    }

    case 'RESET':
      return done(createGame(now));
  }
}
