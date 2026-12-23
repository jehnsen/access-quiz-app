import { z } from 'zod';
import { MAX_PACK_CHARACTERS } from '../lib/game/packs';
import { MAX_ANSWER_LENGTH, QUESTION_COUNTS, SECONDS_PER_QUESTION } from '../lib/game/settings';
import { isRoomCode, normalizeRoomCode, ROOM_CODE_MAX_LENGTH } from '../lib/game/room-code';
import { SEASON_PATTERN } from '../lib/game/seasons';

/**
 * One schema per client intent. The server parses every payload with these, and
 * the event types are inferred from them, so the two cannot drift apart.
 * Client code must import this file with `import type` only.
 */
const code = z.string().max(ROOM_CODE_MAX_LENGTH).transform(normalizeRoomCode).refine(isRoomCode, 'That is not a room code');
const token = z.string().min(1).max(100);
const nickname = z.string().max(200);
const roundIndex = z.number().int().min(0).max(1_000);
/** A player's key. Checked against the database, so only its size matters here. */
const profileKey = z.string().min(1).max(60);

export const payloadSchemas = {
  /** `code` is the name the host chose. Without one the room gets a random code. */
  'room:create': z.object({ code: code.optional() }),
  'room:peek': z.object({ code }),
  /** `profileKey`: the key this browser holds for that name, if any. */
  'room:join': z.object({ code, nickname, profileKey: profileKey.optional() }),
  'room:leave': z.object({}),
  'session:resume': z.object({
    code,
    sessionToken: token,
    /** Continue even if another window is already using this session. */
    takeOver: z.boolean(),
  }),
  'host:settings': z.object({
    hostToken: token,
    packId: z.string().min(1).max(60),
    questionCount: z.literal(QUESTION_COUNTS),
    secondsPerQuestion: z.literal(SECONDS_PER_QUESTION),
  }),
  'host:play': z.discriminatedUnion('plays', [
    z.object({ hostToken: token, plays: z.literal(true), nickname, profileKey: profileKey.optional() }),
    z.object({ hostToken: token, plays: z.literal(false) }),
  ]),
  'host:pack': z.object({
    hostToken: token,
    format: z.enum(['json', 'csv']),
    name: z.string().max(100),
    content: z.string().max(MAX_PACK_CHARACTERS),
  }),
  'host:control': z.object({
    hostToken: token,
    action: z.enum(['start', 'skip', 'next', 'pause', 'resume', 'end', 'playAgain']),
  }),
  'host:overrule': z.object({
    hostToken: token,
    roundIndex,
    playerId: z.string().min(1).max(100),
    correct: z.boolean(),
  }),
  'profile:get': z.object({ key: profileKey }),
  /** A recovery code typed on another device. */
  'profile:recover': z.object({ code: profileKey }),
  'profile:delete': z.object({ key: profileKey }),
  'leaderboard:get': z.object({
    /** The current season when left out. */
    season: z.string().regex(SEASON_PATTERN).optional(),
    /** Keys this browser holds, to mark its players on the board. */
    keys: z.array(profileKey).max(20).default([]),
  }),
  'answer:submit': z.object({
    roundIndex,
    text: z.string().trim().min(1, 'Type an answer first').max(MAX_ANSWER_LENGTH),
  }),
} as const;

export type ClientEvent = keyof typeof payloadSchemas;
export type ClientPayload<E extends ClientEvent> = z.input<(typeof payloadSchemas)[E]>;
export type ParsedPayload<E extends ClientEvent> = z.output<(typeof payloadSchemas)[E]>;
export type HostAction = ParsedPayload<'host:control'>['action'];
