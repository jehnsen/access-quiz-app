export type QuestionType = 'text' | 'number';
export type Difficulty = 'easy' | 'medium' | 'hard';

export interface Question {
  id: string;
  category: string;
  question: string;
  type: QuestionType;
  /** Accepted variants. The first one is what the reveal shows. */
  answers: string[];
  /** Known wrong near-misses that typo tolerance must not let through. */
  reject?: string[] | undefined;
  /** Units that may be typed next to a number, e.g. "degrees" or "°". */
  units?: string[] | undefined;
  explanation: string;
  difficulty: Difficulty;
}

export interface QuestionPack {
  id: string;
  name: string;
  description: string;
  questions: Question[];
}

export type Phase =
  | 'lobby'
  | 'countdown'
  | 'question'
  | 'locked'
  | 'reveal'
  | 'leaderboard'
  | 'finished';

export interface Submission {
  text: string;
  responseMs: number;
  correct: boolean;
  /** True once the host has changed the automatic verdict. */
  overruled: boolean;
}

export interface Round {
  question: Question;
  submissions: Record<string, Submission>;
  /** The host voided this question: nobody scores and streaks are untouched. */
  skipped: boolean;
  /** Only revealed rounds count towards scores. */
  revealed: boolean;
}

export interface GameState {
  phase: Phase;
  phaseStartedAt: number;
  /** Null when the phase has no timer (lobby, finished). */
  phaseEndsAt: number | null;
  pausedAt: number | null;
  secondsPerQuestion: number;
  questions: Question[];
  /** rounds[i] belongs to questions[i]; the last entry is the current round. */
  rounds: Round[];
}

export interface GameTimings {
  countdownMs: number;
  lockedMs: number;
  revealMs: number;
  leaderboardMs: number;
}
