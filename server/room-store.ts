import type { GameState, QuestionPack } from '../lib/game/types';
import type { QuestionCount, SecondsPerQuestion } from '../lib/game/settings';

export interface Participant {
  id: string;
  sessionToken: string;
  /** Null for a host who has never chosen to play. */
  nickname: string | null;
  isPlayer: boolean;
  /** Open sockets; one person may have the room open in several tabs. */
  connectionIds: string[];
  connectedSince: number | null;
  /** First round this player takes part in. */
  activeFromRound: number;
  /** The saved player whose progress this game counts towards. */
  profileId: string | null;
}

/** Plain JSON data only, so any store can serialize it. */
export interface Room {
  code: string;
  hostId: string;
  hostToken: string;
  hostDisconnectedAt: number | null;
  lastActivityAt: number;
  participants: Participant[];
  packId: string;
  questionCount: QuestionCount;
  secondsPerQuestion: SecondsPerQuestion;
  customPack: QuestionPack | null;
  /** "packId/questionId" of questions this room has already played. */
  usedQuestions: string[];
  /** Identifies one play-through, so a browser can tell games of one room apart. */
  gameId: string;
  game: GameState;
}

/**
 * Where rooms live. `get` returns a private copy: changes only count after
 * `save`. Every read-change-save cycle must run inside `withLock`.
 */
export interface RoomStore {
  /** Returns false if the code is already taken. */
  create(room: Room): Promise<boolean>;
  get(code: string): Promise<Room | null>;
  save(room: Room): Promise<void>;
  delete(code: string): Promise<void>;
  codes(): Promise<string[]>;
  /** Runs tasks for the same room one at a time, in the order they arrived. */
  withLock<T>(code: string, task: () => Promise<T>): Promise<T>;
}

export class InMemoryRoomStore implements RoomStore {
  private readonly rooms = new Map<string, Room>();
  private readonly queues = new Map<string, Promise<unknown>>();

  async create(room: Room): Promise<boolean> {
    if (this.rooms.has(room.code)) return false;
    this.rooms.set(room.code, structuredClone(room));
    return true;
  }

  async get(code: string): Promise<Room | null> {
    const room = this.rooms.get(code);
    return room ? structuredClone(room) : null;
  }

  async save(room: Room): Promise<void> {
    this.rooms.set(room.code, structuredClone(room));
  }

  async delete(code: string): Promise<void> {
    this.rooms.delete(code);
  }

  async codes(): Promise<string[]> {
    return [...this.rooms.keys()];
  }

  async withLock<T>(code: string, task: () => Promise<T>): Promise<T> {
    const previous = this.queues.get(code) ?? Promise.resolve();
    const run = previous.then(task, task);
    const settled = run.then(
      () => undefined,
      () => undefined,
    );
    this.queues.set(code, settled);
    try {
      return await run;
    } finally {
      if (this.queues.get(code) === settled) this.queues.delete(code);
    }
  }
}
