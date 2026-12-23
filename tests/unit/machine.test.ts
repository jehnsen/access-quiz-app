import { describe, expect, it } from 'vitest';
import { createGame, currentRound, everyoneAnswered, transition, type GameEvent } from '../../lib/game/machine';
import { computeStandings } from '../../lib/game/scoring';
import type { GameState, GameTimings } from '../../lib/game/types';
import { makeQuestion } from './helpers';

const timings: GameTimings = { countdownMs: 3_000, lockedMs: 1_000, revealMs: 8_000, leaderboardMs: 5_000 };
const T0 = 1_000_000;

/** Drives the machine with a movable clock, failing loudly on refused events. */
function play(questionCount = 2) {
  const questions = Array.from({ length: questionCount }, (_, i) => makeQuestion(String(i)));
  const game = {
    now: T0,
    state: createGame(T0),
    try(event: GameEvent) {
      return transition(game.state, event, game.now, timings);
    },
    send(event: GameEvent) {
      const result = game.try(event);
      if (!result.ok) throw new Error(`${event.type} refused in ${game.state.phase}: ${result.error}`);
      game.state = result.state;
      return game;
    },
    wait(ms: number) {
      game.now += ms;
      return game;
    },
    timeout() {
      game.now = game.state.phaseEndsAt ?? game.now;
      return game.send({ type: 'TIMEOUT' });
    },
    answer(playerId: string, text: string) {
      return game.send({ type: 'SUBMIT', playerId, text, roundIndex: game.state.rounds.length - 1 });
    },
  };
  game.send({ type: 'START', questions, secondsPerQuestion: 10 });
  return game;
}

describe('phase order', () => {
  it('runs countdown, question, locked, reveal, leaderboard, then the next round', () => {
    const game = play();
    const phases = [game.state.phase];
    for (let i = 0; i < 9; i++) phases.push(game.timeout().state.phase);
    expect(phases).toEqual([
      'countdown', 'question', 'locked', 'reveal', 'leaderboard',
      'countdown', 'question', 'locked', 'reveal', 'finished',
    ]);
  });

  it('gives every phase its own deadline', () => {
    const game = play();
    expect(game.state.phaseEndsAt).toBe(T0 + 3_000);
    expect(game.timeout().state.phaseEndsAt).toBe(T0 + 3_000 + 10_000);
  });

  it('refuses a timeout that fires early', () => {
    expect(play().wait(2_999).try({ type: 'TIMEOUT' })).toEqual({ ok: false, error: 'TOO_EARLY' });
  });

  it('refuses events that do not belong to the phase', () => {
    const game = play();
    for (const event of [{ type: 'NEXT' }, { type: 'SKIP' }, { type: 'LOCK' }, { type: 'RESET' }] as const) {
      expect(game.try(event)).toEqual({ ok: false, error: 'INVALID_ACTION' });
    }
  });

  it('does not mutate the previous state', () => {
    const game = play().timeout();
    const before = structuredClone(game.state);
    const previous = game.state;
    game.answer('ana', 'answer 0');
    expect(previous).toEqual(before);
  });
});

describe('answers', () => {
  it('records the server time and locks the first answer', () => {
    const game = play().timeout().wait(2_500).answer('ana', 'anser 0');
    expect(currentRound(game.state)?.submissions['ana']).toEqual({
      text: 'anser 0',
      responseMs: 2_500,
      correct: true,
      overruled: false,
    });
    expect(game.try({ type: 'SUBMIT', playerId: 'ana', text: 'other', roundIndex: 0 })).toEqual({
      ok: false,
      error: 'ALREADY_ANSWERED',
    });
  });

  it('accepts an answer on the deadline and refuses one just after it', () => {
    const submit: GameEvent = { type: 'SUBMIT', playerId: 'ana', text: 'x', roundIndex: 0 };
    expect(play().timeout().wait(10_000).try(submit).ok).toBe(true);
    expect(play().timeout().wait(10_001).try(submit)).toEqual({ ok: false, error: 'TIME_UP' });
  });

  it('refuses answers before the question, after the lock and for another round', () => {
    const submit = (roundIndex: number): GameEvent => ({ type: 'SUBMIT', playerId: 'ana', text: 'x', roundIndex });
    const game = play();
    expect(game.try(submit(0))).toEqual({ ok: false, error: 'INVALID_ACTION' });
    game.timeout();
    expect(game.try(submit(1))).toEqual({ ok: false, error: 'WRONG_ROUND' });
    game.timeout();
    expect(game.try(submit(0))).toEqual({ ok: false, error: 'TIME_UP' });
  });

  it('knows when everyone has answered', () => {
    const game = play().timeout().answer('ana', 'x');
    expect(everyoneAnswered(game.state, ['ana', 'ben'])).toBe(false);
    expect(everyoneAnswered(game.state, ['ana'])).toBe(true);
    expect(everyoneAnswered(game.state, [])).toBe(false);
    expect(game.send({ type: 'LOCK' }).state.phase).toBe('locked');
  });
});

describe('host controls', () => {
  it('pausing freezes the clock and keeps response times free of paused time', () => {
    const game = play().timeout().wait(2_000).send({ type: 'PAUSE' });
    const submit: GameEvent = { type: 'SUBMIT', playerId: 'ana', text: 'answer 0', roundIndex: 0 };
    expect(game.wait(60_000).try(submit)).toEqual({ ok: false, error: 'PAUSED' });
    expect(game.try({ type: 'TIMEOUT' })).toEqual({ ok: false, error: 'PAUSED' });

    game.send({ type: 'RESUME' }).wait(1_000).send(submit);
    expect(currentRound(game.state)?.submissions['ana']?.responseMs).toBe(3_000);
    expect(game.state.phaseEndsAt).toBe(game.now + 7_000);
  });

  it('refuses to resume when not paused', () => {
    expect(play().try({ type: 'RESUME' }).ok).toBe(false);
  });

  it('skipping voids the question and shows its answer', () => {
    const game = play().timeout().answer('ana', 'answer 0').send({ type: 'SKIP' });
    expect(game.state.phase).toBe('reveal');
    expect(currentRound(game.state)).toMatchObject({ skipped: true, revealed: true });
    expect(computeStandings(game.state.rounds, [{ id: 'ana', nickname: 'Ana' }], 10_000)[0]?.score).toBe(0);
  });

  it('next moves on early and clears a pause', () => {
    const game = play().timeout().timeout().timeout();
    expect(game.state.phase).toBe('reveal');
    game.send({ type: 'PAUSE' }).send({ type: 'NEXT' });
    expect(game.state).toMatchObject({ phase: 'leaderboard', pausedAt: null });
    expect(game.send({ type: 'NEXT' }).state.phase).toBe('countdown');
  });

  it('ending mid-question discards the question nobody saw the answer to', () => {
    const game = play(3).timeout().timeout().timeout().timeout().timeout().timeout();
    expect(game.state).toMatchObject({ phase: 'question' });
    game.answer('ana', 'answer 1').send({ type: 'END' });
    expect(game.state).toMatchObject({ phase: 'finished', phaseEndsAt: null });
    expect(game.state.rounds).toHaveLength(1);
  });

  it('reset returns to an empty lobby', () => {
    const game = play(1).timeout().timeout().timeout().timeout();
    expect(game.state.phase).toBe('finished');
    expect(game.send({ type: 'RESET' }).state).toMatchObject({ phase: 'lobby', rounds: [], questions: [] });
  });
});

describe('overruling', () => {
  const score = (state: GameState) => computeStandings(state.rounds, [{ id: 'ana', nickname: 'Ana' }], 10_000)[0]?.score;

  it('is refused before the reveal', () => {
    const game = play().timeout().answer('ana', 'nope');
    const overrule: GameEvent = { type: 'OVERRULE', playerId: 'ana', roundIndex: 0, correct: true };
    expect(game.try(overrule).ok).toBe(false);
    game.send({ type: 'LOCK' });
    expect(game.try(overrule).ok).toBe(false);
  });

  it('changes the score at once and can be undone', () => {
    const game = play().timeout().wait(5_000).answer('ana', 'nope').send({ type: 'LOCK' }).timeout();
    expect(score(game.state)).toBe(0);
    game.send({ type: 'OVERRULE', playerId: 'ana', roundIndex: 0, correct: true });
    expect(score(game.state)).toBe(750);
    expect(game.state.rounds[0]?.submissions['ana']?.overruled).toBe(true);
    game.send({ type: 'OVERRULE', playerId: 'ana', roundIndex: 0, correct: false });
    expect(score(game.state)).toBe(0);
    expect(game.state.rounds[0]?.submissions['ana']?.overruled).toBe(false);
  });

  it('on an early round also repairs later streak bonuses', () => {
    const game = play(3);
    for (const text of ['nope', 'answer 1', 'answer 2']) {
      game.timeout().wait(10_000).answer('ana', text).send({ type: 'LOCK' }).timeout();
      if (game.state.rounds.length < 3) game.timeout().timeout();
    }
    expect(score(game.state)).toBe(1_000);
    game.timeout().send({ type: 'OVERRULE', playerId: 'ana', roundIndex: 0, correct: true });
    expect(score(game.state)).toBe(1_600);
  });

  it('needs an answer to overrule', () => {
    const game = play().timeout().timeout().timeout();
    expect(game.try({ type: 'OVERRULE', playerId: 'ana', roundIndex: 0, correct: true })).toEqual({
      ok: false,
      error: 'NO_SUCH_ANSWER',
    });
  });
});
