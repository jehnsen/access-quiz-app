import { randomInt, randomUUID, timingSafeEqual } from 'node:crypto';
import { createGame, currentRoundIndex, everyoneAnswered, transition, type GameEvent } from '../lib/game/machine';
import { cleanNickname, isValidNickname, nicknameKey } from '../lib/game/nickname';
import { CUSTOM_PACK_ID, parseCustomPack } from '../lib/game/packs';
import { pickQuestions } from '../lib/game/pick-questions';
import { generateRoomCode } from '../lib/game/room-code';
import {
  DEFAULT_QUESTION_COUNT,
  DEFAULT_SECONDS_PER_QUESTION,
  DEFAULT_TIMINGS,
  QUESTION_COUNTS,
} from '../lib/game/settings';
import type { GameTimings, QuestionPack } from '../lib/game/types';
import { ERROR_MESSAGES, type ErrorCode } from '../types/errors';
import type {
  Credentials,
  Failure,
  PackSummary,
  ProfileGrant,
  Reply,
  RoomPreview,
  RoomSnapshot,
  RoundProgress,
} from '../types/events';
import type { HostAction, ParsedPayload } from '../types/payloads';
import type { Participant, Room, RoomStore } from './room-store';
import { ProfileStore } from './profile-store';
import { finishedResults, previewRoom, snapshotBuilder, summarizePack } from './snapshot';

/** How the service reaches clients. The socket layer implements it. */
export interface Notifier {
  /** Ties a connection to a participant, before any state is sent to them. */
  bind(connectionId: string, code: string, participantId: string): void;
  state(code: string, participantId: string, snapshot: RoomSnapshot): void;
  progress(code: string, progress: RoundProgress): void;
  hostGranted(code: string, participantId: string, hostToken: string): void;
  closed(code: string): void;
}

export interface GameServiceOptions {
  store: RoomStore;
  packs: readonly QuestionPack[];
  notifier: Notifier;
  /** Saved players and their results. In memory when left out. */
  profiles?: ProfileStore;
  timings?: GameTimings;
  hostGraceMs?: number;
  roomTtlMs?: number;
  maxRooms?: number;
  maxPlayersPerRoom?: number;
}

interface RoomTimers {
  phase?: NodeJS.Timeout;
  host?: NodeJS.Timeout;
}

type Mutation<T> = (room: Room) => Reply<T> | Promise<Reply<T>>;

export function fail(error: ErrorCode, message = ERROR_MESSAGES[error]): Failure {
  return { ok: false, error, message };
}

const done = <T>(data: T): Reply<T> => ({ ok: true, data });

function sameToken(a: string, b: string): boolean {
  const left = Buffer.from(a);
  const right = Buffer.from(b);
  return left.length === right.length && timingSafeEqual(left, right);
}

const isConnected = (participant: Participant): boolean => participant.connectionIds.length > 0;

const EVENT_FOR_ACTION: Record<Exclude<HostAction, 'start' | 'playAgain'>, GameEvent> = {
  skip: { type: 'SKIP' },
  next: { type: 'NEXT' },
  pause: { type: 'PAUSE' },
  resume: { type: 'RESUME' },
  end: { type: 'END' },
};

export class GameService {
  private readonly store: RoomStore;
  private readonly packs: readonly QuestionPack[];
  private readonly notifier: Notifier;
  readonly profiles: ProfileStore;
  private readonly timings: GameTimings;
  private readonly hostGraceMs: number;
  private readonly roomTtlMs: number;
  private readonly maxRooms: number;
  private readonly maxPlayersPerRoom: number;
  private readonly timers = new Map<string, RoomTimers>();
  private stopped = false;

  constructor(options: GameServiceOptions) {
    this.store = options.store;
    this.packs = options.packs;
    this.notifier = options.notifier;
    this.profiles = options.profiles ?? new ProfileStore(':memory:');
    this.timings = options.timings ?? DEFAULT_TIMINGS;
    this.hostGraceMs = options.hostGraceMs ?? 60_000;
    this.roomTtlMs = options.roomTtlMs ?? 30 * 60_000;
    this.maxRooms = options.maxRooms ?? 500;
    this.maxPlayersPerRoom = options.maxPlayersPerRoom ?? 50;
  }

  // --- Entering and leaving ------------------------------------------------

  async createRoom(connectionId: string, chosenCode?: string): Promise<Reply<Credentials>> {
    if ((await this.store.codes()).length >= this.maxRooms) return fail('SERVER_FULL');
    const now = Date.now();
    const host = this.newParticipant(connectionId, now);
    const pack = this.packs[0]!;
    const room: Room = {
      code: chosenCode ?? '',
      hostId: host.id,
      hostToken: randomUUID(),
      hostDisconnectedAt: null,
      lastActivityAt: now,
      participants: [host],
      packId: pack.id,
      questionCount: this.fitQuestionCount(pack, DEFAULT_QUESTION_COUNT),
      secondsPerQuestion: DEFAULT_SECONDS_PER_QUESTION,
      customPack: null,
      usedQuestions: [],
      gameId: randomUUID(),
      game: createGame(now),
    };
    if (chosenCode) {
      if (!(await this.store.create(room))) return fail('ROOM_NAME_TAKEN');
    } else {
      do {
        room.code = generateRoomCode(randomInt);
      } while (!(await this.store.create(room)));
    }

    return this.mutate(room.code, () => {
      this.notifier.bind(connectionId, room.code, host.id);
      return done(this.credentials(room, host));
    });
  }

  async peek(code: string): Promise<Reply<RoomPreview>> {
    const room = await this.store.get(code);
    return room ? done(previewRoom(room)) : fail('ROOM_NOT_FOUND');
  }

  /**
   * Adds a player. A connection that is already in the room as a spectator (a
   * former host who was not playing) becomes a player instead of a second person.
   */
  join(code: string, rawNickname: string, connectionId: string, profileKey?: string): Promise<Reply<Credentials>> {
    return this.mutate(code, (room) => {
      const now = Date.now();
      const existing = room.participants.find((participant) => participant.connectionIds.includes(connectionId));
      if (existing && (existing.isPlayer || existing.id === room.hostId)) return fail('INVALID_ACTION');
      if (room.participants.filter(({ isPlayer }) => isPlayer).length >= this.maxPlayersPerRoom) return fail('ROOM_FULL');

      const nickname = this.checkNickname(room, rawNickname, existing?.id);
      if (!nickname.ok) return nickname;
      const claim = this.profiles.claim(nickname.data, profileKey, now);
      if (!claim.ok) return fail('NAME_RESERVED');

      const player = existing ?? this.newParticipant(connectionId, now);
      if (!existing) room.participants.push(player);
      player.nickname = nickname.data;
      player.isPlayer = true;
      player.profileId = claim.profile.id;
      player.activeFromRound = this.nextOpenRound(room);
      room.lastActivityAt = now;
      this.notifier.bind(connectionId, code, player.id);
      this.replaceAbsentHost(room, now);
      return done({ ...this.credentials(room, player), profile: { name: nickname.data, key: claim.newKey } });
    });
  }

  resume(code: string, sessionToken: string, takeOver: boolean, connectionId: string): Promise<Reply<Credentials>> {
    return this.mutate(code, (room) => {
      const now = Date.now();
      const participant = room.participants.find((candidate) => sameToken(candidate.sessionToken, sessionToken));
      if (!participant) return fail('SESSION_UNKNOWN');
      const boundToOther = room.participants.some(
        (each) => each.id !== participant.id && each.connectionIds.includes(connectionId),
      );
      if (boundToOther) return fail('INVALID_ACTION');
      const usedElsewhere = participant.connectionIds.some((id) => id !== connectionId);
      if (usedElsewhere && !takeOver) return fail('SESSION_IN_USE');

      if (!isConnected(participant)) participant.connectedSince = now;
      if (!participant.connectionIds.includes(connectionId)) participant.connectionIds.push(connectionId);
      if (participant.id === room.hostId) room.hostDisconnectedAt = null;
      room.lastActivityAt = now;
      this.notifier.bind(connectionId, code, participant.id);
      this.replaceAbsentHost(room, now);
      return done(this.credentials(room, participant));
    });
  }

  async disconnect(code: string, participantId: string, connectionId: string): Promise<void> {
    await this.mutate(code, (room) => {
      const now = Date.now();
      const participant = room.participants.find(({ id }) => id === participantId);
      if (!participant) return fail('NOT_IN_ROOM');
      participant.connectionIds = participant.connectionIds.filter((id) => id !== connectionId);
      if (!isConnected(participant)) {
        participant.connectedSince = null;
        if (participant.id === room.hostId) room.hostDisconnectedAt = now;
        this.lockIfEveryoneAnswered(room, now);
      }
      return done(null);
    });
  }

  /**
   * Somebody chose to go, unlike `disconnect`, so nobody waits for them. In the
   * lobby they are gone; in a game they stay in the standings and may return. A
   * host hands over at once, and if nobody can take over, the room closes.
   */
  async leave(code: string, participantId: string, connectionId: string): Promise<Reply<null>> {
    const result = await this.mutate(code, (room) => {
      const now = Date.now();
      const participant = room.participants.find(({ id }) => id === participantId);
      if (!participant) return fail('NOT_IN_ROOM');
      participant.connectionIds = participant.connectionIds.filter((id) => id !== connectionId);
      // The same player may still be here in another window.
      if (isConnected(participant)) return done(null);

      participant.connectedSince = null;
      room.lastActivityAt = now;
      if (participant.id === room.hostId) {
        room.hostDisconnectedAt = now - this.hostGraceMs;
        this.replaceAbsentHost(room, now);
      }
      if (room.game.phase === 'lobby' || !participant.isPlayer) {
        room.participants = room.participants.filter(({ id }) => id !== participantId);
      }
      this.lockIfEveryoneAnswered(room, now);
      return done(null);
    });
    if (result.ok) await this.closeIfDeserted(code, participantId);
    return result;
  }

  // --- Host intents --------------------------------------------------------

  updateSettings(code: string, input: ParsedPayload<'host:settings'>): Promise<Reply<null>> {
    return this.asHost(code, input.hostToken, (room) => {
      if (room.game.phase !== 'lobby') return fail('LOBBY_ONLY');
      const pack = this.findPack(room, input.packId);
      if (!pack) return fail('UNKNOWN_PACK');
      room.packId = pack.id;
      room.questionCount = this.fitQuestionCount(pack, input.questionCount);
      room.secondsPerQuestion = input.secondsPerQuestion;
      return done(null);
    });
  }

  setHostPlays(code: string, input: ParsedPayload<'host:play'>): Promise<Reply<ProfileGrant | null>> {
    return this.asHost(code, input.hostToken, (room) => {
      if (room.game.phase !== 'lobby') return fail('LOBBY_ONLY');
      const host = room.participants.find(({ id }) => id === room.hostId);
      if (!host) return fail('NOT_IN_ROOM');
      let grant: ProfileGrant | null = null;
      if (input.plays) {
        const nickname = this.checkNickname(room, input.nickname, host.id);
        if (!nickname.ok) return nickname;
        const claim = this.profiles.claim(nickname.data, input.profileKey, Date.now());
        if (!claim.ok) return fail('NAME_RESERVED');
        host.nickname = nickname.data;
        host.profileId = claim.profile.id;
        grant = { name: nickname.data, key: claim.newKey };
      }
      host.isPlayer = input.plays;
      host.activeFromRound = 0;
      return done(grant);
    });
  }

  uploadPack(code: string, input: ParsedPayload<'host:pack'>): Promise<Reply<PackSummary>> {
    return this.asHost(code, input.hostToken, (room) => {
      if (room.game.phase !== 'lobby') return fail('LOBBY_ONLY');
      const parsed = parseCustomPack(input);
      if (!parsed.ok) return { ...fail('PACK_INVALID'), packErrors: parsed.errors.slice(0, 50) };
      room.customPack = parsed.pack;
      room.usedQuestions = room.usedQuestions.filter((key) => !key.startsWith(`${CUSTOM_PACK_ID}/`));
      room.packId = parsed.pack.id;
      room.questionCount = this.fitQuestionCount(parsed.pack, room.questionCount);
      return done(summarizePack(parsed.pack));
    });
  }

  control(code: string, hostToken: string, action: HostAction): Promise<Reply<null>> {
    return this.asHost(code, hostToken, (room) => {
      const now = Date.now();
      if (action === 'start') return this.startGame(room, now);
      if (action === 'playAgain') {
        const reset = this.apply(room, { type: 'RESET' }, now);
        if (!reset.ok) return reset;
        room.participants = room.participants.filter((each) => isConnected(each) || each.id === room.hostId);
        for (const participant of room.participants) participant.activeFromRound = 0;
        return done(null);
      }
      const applied = this.apply(room, EVENT_FOR_ACTION[action], now);
      // The last unanswered player may have left during the pause.
      if (applied.ok && action === 'resume') this.lockIfEveryoneAnswered(room, now);
      return applied;
    });
  }

  overrule(code: string, input: ParsedPayload<'host:overrule'>): Promise<Reply<null>> {
    const { hostToken, roundIndex, playerId, correct } = input;
    return this.asHost(code, hostToken, (room) =>
      this.apply(room, { type: 'OVERRULE', roundIndex, playerId, correct }, Date.now()),
    );
  }

  // --- Playing -------------------------------------------------------------

  /** `receivedAt` is when the server got the message, before any queueing. */
  submit(
    code: string,
    participantId: string,
    input: ParsedPayload<'answer:submit'>,
    receivedAt: number,
  ): Promise<Reply<{ responseMs: number }>> {
    return this.mutate(
      code,
      (room) => {
        const player = room.participants.find(({ id }) => id === participantId);
        if (!player) return fail('NOT_IN_ROOM');
        if (!player.isPlayer || player.activeFromRound > currentRoundIndex(room.game)) return fail('NOT_PLAYING');
        const { roundIndex, text } = input;
        const submitted = this.apply(room, { type: 'SUBMIT', playerId: player.id, roundIndex, text }, receivedAt);
        if (!submitted.ok) return submitted;
        room.lastActivityAt = receivedAt;
        this.lockIfEveryoneAnswered(room, receivedAt);
        return done({ responseMs: room.game.rounds[roundIndex]!.submissions[player.id]!.responseMs });
      },
      // While the round stays open, others only need to know who has answered.
      (room) => {
        if (room.game.phase !== 'question') return this.broadcast(room);
        const { roundIndex } = input;
        const answeredIds = Object.keys(room.game.rounds[roundIndex]?.submissions ?? {});
        this.notifier.progress(code, { roundIndex, answeredIds });
        const player = room.participants.find(({ id }) => id === participantId);
        if (player) this.notifier.state(code, player.id, snapshotBuilder(room, this.packs, Date.now())(player));
      },
    );
  }

  // --- Upkeep --------------------------------------------------------------

  /** Deletes rooms nobody has used for a while. Call it regularly. */
  async sweep(): Promise<void> {
    this.profiles.prune(Date.now());
    for (const code of await this.store.codes()) {
      await this.store.withLock(code, async () => {
        const room = await this.store.get(code);
        if (room && Date.now() - room.lastActivityAt >= this.roomTtlMs) await this.close(code);
      });
    }
  }

  async roomCount(): Promise<number> {
    return (await this.store.codes()).length;
  }

  stop(): void {
    this.stopped = true;
    for (const code of [...this.timers.keys()]) this.clearTimers(code);
  }

  // --- Internals -----------------------------------------------------------

  /**
   * Every change goes through here: lock the room, change a copy, save it, set
   * the timers for the new state, then tell the clients. A failed change saves
   * nothing.
   */
  private mutate<T>(
    code: string,
    change: Mutation<T>,
    notify: (room: Room) => void = (room) => this.broadcast(room),
  ): Promise<Reply<T>> {
    return this.store.withLock(code, async () => {
      const room = await this.store.get(code);
      if (!room) return fail('ROOM_NOT_FOUND');
      const hostToken = room.hostToken;
      const result = await change(room);
      if (!result.ok) return result;
      await this.store.save(room);
      // Saved before anyone hears the game is over, so their progress page already has it.
      for (const { profileId, result } of finishedResults(room, this.packs)) {
        this.profiles.record(profileId, result, Date.now());
      }
      this.schedule(room);
      notify(room);
      if (room.hostToken !== hostToken) this.notifier.hostGranted(code, room.hostId, room.hostToken);
      return result;
    });
  }

  private asHost<T>(code: string, hostToken: string, change: Mutation<T>): Promise<Reply<T>> {
    return this.mutate(code, (room) => {
      if (!sameToken(room.hostToken, hostToken)) return fail('NOT_HOST');
      room.lastActivityAt = Date.now();
      return change(room);
    });
  }

  private apply(room: Room, event: GameEvent, now: number): Reply<null> {
    const result = transition(room.game, event, now, this.timings);
    if (!result.ok) return fail(result.error);
    room.game = result.state;
    return done(null);
  }

  private startGame(room: Room, now: number): Reply<null> {
    const pack = this.findPack(room, room.packId);
    if (!pack) return fail('UNKNOWN_PACK');
    if (pack.questions.length < room.questionCount) return fail('PACK_TOO_SMALL');
    if (!room.participants.some((each) => each.isPlayer && isConnected(each))) return fail('NO_PLAYERS');

    const prefix = `${pack.id}/`;
    const played = room.usedQuestions.filter((key) => key.startsWith(prefix)).map((key) => key.slice(prefix.length));
    const questions = pickQuestions(pack.questions, room.questionCount, new Set(played), Math.random);
    const started = this.apply(
      room,
      { type: 'START', questions, secondsPerQuestion: room.secondsPerQuestion },
      now,
    );
    if (!started.ok) return started;
    room.gameId = randomUUID();

    // Once every question has been used, only the latest game counts as "used".
    const keys = questions.map(({ id }) => prefix + id);
    const exhausted = new Set([...played.map((id) => prefix + id), ...keys]).size >= pack.questions.length;
    room.usedQuestions = [
      ...new Set([...room.usedQuestions.filter((key) => !exhausted || !key.startsWith(prefix)), ...keys]),
    ];
    for (const participant of room.participants) participant.activeFromRound = 0;
    return started;
  }

  private lockIfEveryoneAnswered(room: Room, now: number): void {
    const roundIndex = currentRoundIndex(room.game);
    const waitingFor = room.participants
      .filter((each) => each.isPlayer && isConnected(each) && each.activeFromRound <= roundIndex)
      .map(({ id }) => id);
    if (everyoneAnswered(room.game, waitingFor)) this.apply(room, { type: 'LOCK' }, now);
  }

  /** Closes the room if this host has left and is still its host: nobody took over. */
  private closeIfDeserted(code: string, formerHostId: string): Promise<void> {
    return this.store.withLock(code, async () => {
      const room = await this.store.get(code);
      if (!room || room.hostId !== formerHostId) return;
      const host = room.participants.find(({ id }) => id === formerHostId);
      if (!host || !isConnected(host)) await this.close(code);
    });
  }

  /** Call only while holding the room's lock. */
  private async close(code: string): Promise<void> {
    await this.store.delete(code);
    this.clearTimers(code);
    this.notifier.closed(code);
  }

  /** Hands the room to the longest-connected player once the host's grace is over. */
  private replaceAbsentHost(room: Room, now: number): void {
    if (room.hostDisconnectedAt === null || now - room.hostDisconnectedAt < this.hostGraceMs) return;
    const [successor] = room.participants
      .filter((each) => each.isPlayer && isConnected(each))
      .sort((a, b) => (a.connectedSince ?? Infinity) - (b.connectedSince ?? Infinity));
    if (!successor) return;
    room.hostId = successor.id;
    room.hostToken = randomUUID();
    room.hostDisconnectedAt = null;
  }

  private schedule(room: Room): void {
    this.clearTimers(room.code);
    if (this.stopped) return;
    const timers: RoomTimers = {};
    const { phaseEndsAt, pausedAt } = room.game;
    if (phaseEndsAt !== null && pausedAt === null) {
      timers.phase = setTimeout(() => void this.onPhaseTimeout(room.code), Math.max(0, phaseEndsAt - Date.now()));
    }
    if (room.hostDisconnectedAt !== null) {
      const remaining = room.hostDisconnectedAt + this.hostGraceMs - Date.now();
      // Past the deadline there was nobody to promote; the next join retries.
      if (remaining > 0) timers.host = setTimeout(() => void this.onHostGraceOver(room.code), remaining);
    }
    if (timers.phase || timers.host) this.timers.set(room.code, timers);
  }

  private async onPhaseTimeout(code: string): Promise<void> {
    await this.mutate(code, (room) => {
      const result = this.apply(room, { type: 'TIMEOUT' }, Date.now());
      // Timers may fire a moment early; saving unchanged state re-arms them.
      return result.ok || result.error === 'TOO_EARLY' ? done(null) : result;
    });
  }

  private async onHostGraceOver(code: string): Promise<void> {
    await this.mutate(code, (room) => {
      this.replaceAbsentHost(room, Date.now());
      return done(null);
    });
  }

  private clearTimers(code: string): void {
    const timers = this.timers.get(code);
    clearTimeout(timers?.phase);
    clearTimeout(timers?.host);
    this.timers.delete(code);
  }

  private broadcast(room: Room): void {
    const snapshotFor = snapshotBuilder(room, this.packs, Date.now());
    for (const participant of room.participants) {
      if (isConnected(participant)) this.notifier.state(room.code, participant.id, snapshotFor(participant));
    }
  }

  private newParticipant(connectionId: string, now: number): Participant {
    return {
      id: randomUUID(),
      sessionToken: randomUUID(),
      nickname: null,
      isPlayer: false,
      connectionIds: [connectionId],
      connectedSince: now,
      activeFromRound: 0,
      profileId: null,
    };
  }

  private credentials(room: Room, participant: Participant): Credentials {
    return {
      code: room.code,
      sessionToken: participant.sessionToken,
      hostToken: participant.id === room.hostId ? room.hostToken : null,
      profile: null,
    };
  }

  private checkNickname(room: Room, raw: string, ownId?: string): Reply<string> {
    const nickname = cleanNickname(raw);
    if (!isValidNickname(nickname)) return fail('NICKNAME_INVALID');
    const key = nicknameKey(nickname);
    const taken = room.participants.some(
      (each) => each.id !== ownId && each.isPlayer && each.nickname !== null && nicknameKey(each.nickname) === key,
    );
    return taken ? fail('NICKNAME_TAKEN') : done(nickname);
  }

  private nextOpenRound(room: Room): number {
    const { phase, rounds } = room.game;
    if (phase === 'lobby') return 0;
    return phase === 'countdown' ? rounds.length - 1 : rounds.length;
  }

  private findPack(room: Room, packId: string): QuestionPack | null {
    if (packId === CUSTOM_PACK_ID) return room.customPack;
    return this.packs.find(({ id }) => id === packId) ?? null;
  }

  private fitQuestionCount(pack: QuestionPack, wanted: Room['questionCount']): Room['questionCount'] {
    const fitting = QUESTION_COUNTS.filter((count) => count <= pack.questions.length);
    return fitting.includes(wanted) ? wanted : (fitting.at(-1) ?? QUESTION_COUNTS[0]);
  }
}
