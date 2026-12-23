import type { PackError } from '../lib/game/packs';
import type { NamedAward } from '../lib/game/results';
import type { RecapEntry, SavedGame } from '../lib/game/progress';
import type { SeasonEntry } from '../lib/game/seasons';
import type { Standing } from '../lib/game/scoring';
import type { QuestionCount, SecondsPerQuestion } from '../lib/game/settings';
import type { Difficulty, Phase, QuestionType } from '../lib/game/types';
import type { ErrorCode } from './errors';
import type { ClientEvent, ClientPayload } from './payloads';

export interface PlayerView {
  id: string;
  nickname: string;
  connected: boolean;
  isHost: boolean;
  /** Joined mid-game and enters at the next question. */
  waiting: boolean;
}

export interface PackSummary {
  id: string;
  name: string;
  description: string;
  questionCount: number;
}

export interface SettingsView {
  packId: string;
  questionCount: QuestionCount;
  secondsPerQuestion: SecondsPerQuestion;
  hostPlays: boolean;
}

/** Everything a player may see before the reveal. Never add answers here. */
export interface QuestionView {
  text: string;
  category: string;
  difficulty: Difficulty;
  type: QuestionType;
}

export interface RoundView {
  index: number;
  total: number;
  /** Null during the countdown and while the question is paused. */
  question: QuestionView | null;
  answeredIds: string[];
}

export interface RevealedAnswer {
  playerId: string;
  nickname: string;
  text: string;
  responseMs: number;
  correct: boolean;
  overruled: boolean;
  /** Spelled nearly like an accepted answer. Only worth saying when it is wrong. */
  close: boolean;
  points: number;
  streakBonus: number;
}

export interface RevealView {
  roundIndex: number;
  category: string;
  difficulty: Difficulty;
  question: string;
  correctAnswer: string;
  explanation: string;
  skipped: boolean;
  /** Fastest first. */
  answers: RevealedAnswer[];
  /** Nicknames of players who gave no answer. */
  blanks: string[];
}

export interface StandingView extends Standing {
  previousRank: number | null;
  gained: number;
}

export type AwardView = NamedAward;

export interface TimerView {
  remainingMs: number;
  durationMs: number;
}

export interface YouView {
  id: string;
  nickname: string | null;
  isPlayer: boolean;
  isHost: boolean;
  waiting: boolean;
  /** Your own locked answer for the current round. */
  answer: { text: string; responseMs: number } | null;
}

export interface RoomSnapshot {
  code: string;
  /** Changes with every game played in the room. */
  gameId: string;
  phase: Phase;
  paused: boolean;
  timer: TimerView | null;
  hostName: string;
  hostConnected: boolean;
  settings: SettingsView;
  packs: PackSummary[];
  players: PlayerView[];
  round: RoundView | null;
  /** Only present during the reveal phase. */
  reveal: RevealView | null;
  standings: StandingView[];
  /** Only present once the game is finished. */
  awards: AwardView[];
  /** Revealed rounds that counted, for "7 of 10 correct". */
  countedRounds: number;
  /** Every revealed round, newest first. Sent to the host only, for overruling. */
  review: RevealView[] | null;
  /** Your own game, question by question. Only sent to players, once it is over. */
  recap: RecapEntry[] | null;
  you: YouView;
}

export interface RoomPreview {
  phase: Phase;
  playerCount: number;
  /** 1-based number of the question in play, or null outside a game. */
  questionNumber: number | null;
  questionCount: number;
}

export interface RoundProgress {
  roundIndex: number;
  answeredIds: string[];
}

/** The player a browser plays as. `key` is set only when the profile was just made, for the browser to keep. */
export interface ProfileGrant {
  name: string;
  key: string | null;
}

export interface Credentials {
  code: string;
  sessionToken: string;
  /** Present only for the host. */
  hostToken: string | null;
  /** Set when joining under a name. */
  profile: ProfileGrant | null;
}

export interface ProfileView {
  name: string;
  /** Every finished game, oldest first. */
  games: SavedGame[];
  season: { season: string; rank: number | null; xp: number };
}

export interface LeaderboardEntry extends Omit<SeasonEntry, 'profileId'> {
  /** One of the players this browser holds a key for. */
  you: boolean;
}

export interface LeaderboardView {
  season: string;
  /** False for a season that is over. */
  current: boolean;
  /** Time left in the season, by the server's clock. Zero once it is over. */
  endsInMs: number;
  /** Seasons with games, newest first, always including the current one. */
  seasons: string[];
  /** The best 100. */
  entries: LeaderboardEntry[];
  /** Players of this browser who are on the board but not in the top 100. */
  yours: LeaderboardEntry[];
}

export interface Failure {
  ok: false;
  error: ErrorCode;
  message: string;
  packErrors?: PackError[];
}

export type Reply<T> = { ok: true; data: T } | Failure;

interface ReplyData {
  'room:create': Credentials;
  'room:peek': RoomPreview;
  'room:join': Credentials;
  'room:leave': null;
  'session:resume': Credentials;
  'host:settings': null;
  'host:play': ProfileGrant | null;
  'host:pack': PackSummary;
  'host:control': null;
  'host:overrule': null;
  'profile:get': ProfileView;
  'profile:recover': { name: string; key: string };
  'profile:delete': null;
  'leaderboard:get': LeaderboardView;
  'answer:submit': { responseMs: number };
}

export type ReplyFor<E extends ClientEvent> = Reply<ReplyData[E]>;

export type ClientToServerEvents = {
  [E in ClientEvent]: (payload: ClientPayload<E>, reply: (reply: ReplyFor<E>) => void) => void;
};

export interface ServerToClientEvents {
  'room:state': (snapshot: RoomSnapshot) => void;
  'round:progress': (progress: RoundProgress) => void;
  'host:granted': (grant: { hostToken: string }) => void;
  'room:closed': () => void;
}
