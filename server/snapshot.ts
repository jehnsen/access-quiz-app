import { isNearMiss } from '../lib/game/answer-check';
import { computeAwards } from '../lib/game/awards';
import { currentRoundIndex } from '../lib/game/machine';
import { resultFromRecap, type GameResult, type RecapEntry } from '../lib/game/progress';
import { computeStandings, roundScore, type ScoredPlayer } from '../lib/game/scoring';
import type { QuestionPack, Round } from '../lib/game/types';
import type {
  PackSummary,
  PlayerView,
  RevealView,
  RoomPreview,
  RoomSnapshot,
  RoundView,
  StandingView,
  TimerView,
} from '../types/events';
import type { Participant, Room } from './room-store';

/**
 * The only place that turns private room state into something clients receive.
 * Answers, explanations and verdicts leave through `revealView`, which is only
 * ever called for rounds marked `revealed`.
 */

const isConnected = (participant: Participant): boolean => participant.connectionIds.length > 0;

export function summarizePack(pack: QuestionPack): PackSummary {
  return { id: pack.id, name: pack.name, description: pack.description, questionCount: pack.questions.length };
}

function nicknameOf(room: Room, playerId: string): string {
  return room.participants.find(({ id }) => id === playerId)?.nickname ?? 'Former player';
}

function isWaiting(room: Room, participant: Participant): boolean {
  return (
    participant.isPlayer &&
    room.game.phase !== 'lobby' &&
    participant.activeFromRound > currentRoundIndex(room.game)
  );
}

function revealView(room: Room, round: Round, roundIndex: number): RevealView {
  const { rounds, secondsPerQuestion } = room.game;
  const answers = Object.entries(round.submissions)
    .map(([playerId, submission]) => ({
      playerId,
      nickname: nicknameOf(room, playerId),
      text: submission.text,
      responseMs: submission.responseMs,
      correct: submission.correct,
      overruled: submission.overruled,
      close: isNearMiss(round.question, submission.text),
      ...roundScore(rounds, roundIndex, playerId, secondsPerQuestion * 1000),
    }))
    .sort((a, b) => a.responseMs - b.responseMs);
  const blanks = room.participants
    .filter(({ id, isPlayer, activeFromRound }) => isPlayer && activeFromRound <= roundIndex && !round.submissions[id])
    .map(({ id }) => nicknameOf(room, id));
  return {
    roundIndex,
    category: round.question.category,
    difficulty: round.question.difficulty,
    question: round.question.question,
    correctAnswer: round.question.answers[0]!,
    explanation: round.question.explanation,
    skipped: round.skipped,
    answers,
    blanks,
  };
}

/** Only called for finished games, where every round left is revealed. */
function recapFor(room: Room, participant: Participant): RecapEntry[] {
  const { rounds, secondsPerQuestion } = room.game;
  return rounds.flatMap((round, roundIndex): RecapEntry[] => {
    if (!round.revealed || round.skipped || roundIndex < participant.activeFromRound) return [];
    const { category, difficulty, question, answers, explanation } = round.question;
    const submission = round.submissions[participant.id];
    const answer = submission
      ? {
          text: submission.text,
          responseMs: submission.responseMs,
          correct: submission.correct,
          points: roundScore(rounds, roundIndex, participant.id, secondsPerQuestion * 1000).points,
        }
      : null;
    return [{ roundIndex, category, difficulty, question, correctAnswer: answers[0]!, explanation, answer }];
  });
}

/**
 * What a finished game is worth to each saved player in it. Players who never
 * answered, and those without a profile, get nothing.
 */
export function finishedResults(
  room: Room,
  packs: readonly QuestionPack[],
): { profileId: string; result: GameResult }[] {
  if (room.game.phase !== 'finished') return [];
  const standings = standingViews(room);
  const pack = [...packs, ...(room.customPack ? [room.customPack] : [])].find(({ id }) => id === room.packId);
  return room.participants.flatMap((participant) => {
    const standing = standings.find(({ playerId }) => playerId === participant.id);
    if (!participant.profileId || !standing) return [];
    const facts = {
      id: `${room.gameId}:${participant.profileId}`,
      packName: pack?.name ?? 'Quiz',
      players: standings.length,
      rank: standing.rank,
      score: standing.score,
    };
    const result = resultFromRecap(facts, recapFor(room, participant));
    return result ? [{ profileId: participant.profileId, result }] : [];
  });
}

function roundView(room: Room): RoundView | null {
  const { game } = room;
  const index = currentRoundIndex(game);
  const round = game.rounds[index];
  if (!round || game.phase === 'finished') return null;
  // A paused question is hidden so that a pause is not extra thinking time.
  const visible = game.phase !== 'countdown' && !(game.phase === 'question' && game.pausedAt !== null);
  const { question, category, difficulty, type } = round.question;
  return {
    index,
    total: game.questions.length,
    question: visible ? { text: question, category, difficulty, type } : null,
    answeredIds: Object.keys(round.submissions),
  };
}

function standingViews(room: Room): StandingView[] {
  const { rounds, secondsPerQuestion } = room.game;
  const durationMs = secondsPerQuestion * 1000;
  const revealed = rounds.filter((round) => round.revealed);
  if (revealed.length === 0) return [];

  const players = room.participants.flatMap((participant): ScoredPlayer[] => {
    if (!participant.isPlayer || participant.activeFromRound >= revealed.length) return [];
    // Someone who left before answering anything would only be clutter.
    const hasPlayed = revealed.some((round) => round.submissions[participant.id]);
    if (!hasPlayed && !isConnected(participant)) return [];
    return [{ id: participant.id, nickname: participant.nickname ?? 'Host' }];
  });

  const before = revealed.length > 1 ? computeStandings(revealed.slice(0, -1), players, durationMs) : [];
  return computeStandings(revealed, players, durationMs).map((standing) => ({
    ...standing,
    previousRank: before.find(({ playerId }) => playerId === standing.playerId)?.rank ?? null,
    gained: roundScore(revealed, revealed.length - 1, standing.playerId, durationMs).points,
  }));
}

function timerView(room: Room, now: number): TimerView | null {
  const { phaseStartedAt, phaseEndsAt, pausedAt } = room.game;
  if (phaseEndsAt === null) return null;
  return {
    remainingMs: Math.max(0, phaseEndsAt - (pausedAt ?? now)),
    durationMs: phaseEndsAt - phaseStartedAt,
  };
}

function awardViews(room: Room): RoomSnapshot['awards'] {
  const { phase, rounds, secondsPerQuestion } = room.game;
  if (phase !== 'finished') return [];
  return computeAwards(rounds, secondsPerQuestion * 1000).map((award) => ({
    ...award,
    nickname: nicknameOf(room, award.playerId),
  }));
}

export type SnapshotBuilder = (participant: Participant) => RoomSnapshot;

/** Computes the shared part once, then adds what is private to each person. */
export function snapshotBuilder(room: Room, packs: readonly QuestionPack[], now: number): SnapshotBuilder {
  const { game } = room;
  const roundIndex = currentRoundIndex(game);
  const round = game.rounds[roundIndex];
  const host = room.participants.find(({ id }) => id === room.hostId);
  const players = room.participants
    .filter(({ isPlayer }) => isPlayer)
    .map(
      (participant): PlayerView => ({
        id: participant.id,
        nickname: participant.nickname ?? 'Host',
        connected: isConnected(participant),
        isHost: participant.id === room.hostId,
        waiting: isWaiting(room, participant),
      }),
    );

  const shared = {
    code: room.code,
    gameId: room.gameId,
    phase: game.phase,
    paused: game.pausedAt !== null,
    timer: timerView(room, now),
    hostName: (host?.isPlayer && host.nickname) || 'Host',
    hostConnected: host ? isConnected(host) : false,
    settings: {
      packId: room.packId,
      questionCount: room.questionCount,
      secondsPerQuestion: room.secondsPerQuestion,
      hostPlays: host?.isPlayer ?? false,
    },
    packs: [...packs, ...(room.customPack ? [room.customPack] : [])].map(summarizePack),
    players,
    round: roundView(room),
    reveal: game.phase === 'reveal' && round?.revealed ? revealView(room, round, roundIndex) : null,
    standings: standingViews(room),
    awards: awardViews(room),
    countedRounds: game.rounds.filter(({ revealed, skipped }) => revealed && !skipped).length,
  };

  const canReview = ['reveal', 'leaderboard', 'finished'].includes(game.phase);
  const review = canReview
    ? game.rounds.flatMap((past, i) => (past.revealed ? [revealView(room, past, i)] : [])).reverse()
    : null;

  return (participant) => {
    const submission = game.phase === 'finished' ? undefined : round?.submissions[participant.id];
    const isHost = participant.id === room.hostId;
    return {
      ...shared,
      review: isHost ? review : null,
      recap: game.phase === 'finished' && participant.isPlayer ? recapFor(room, participant) : null,
      you: {
        id: participant.id,
        nickname: participant.nickname,
        isPlayer: participant.isPlayer,
        isHost,
        waiting: isWaiting(room, participant),
        answer: submission ? { text: submission.text, responseMs: submission.responseMs } : null,
      },
    };
  };
}

/** What someone with only the room code may know. */
export function previewRoom(room: Room): RoomPreview {
  const { phase, questions } = room.game;
  const inGame = phase !== 'lobby' && phase !== 'finished';
  return {
    phase,
    playerCount: room.participants.filter(({ isPlayer }) => isPlayer).length,
    questionNumber: inGame ? currentRoundIndex(room.game) + 1 : null,
    questionCount: questions.length,
  };
}
