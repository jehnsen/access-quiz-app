import { z } from 'zod';
import { MAX_PACK_CHARACTERS } from '../lib/game/packs';
import { MAX_ANSWER_LENGTH, QUESTION_COUNTS, SECONDS_PER_QUESTION } from '../lib/game/settings';
import { isRoomCode, normalizeRoomCode, ROOM_CODE_MAX_LENGTH } from '../lib/game/room-code';

/**
 * One schema per client intent. The server parses every payload with these, and
 * the event types are inferred from them, so the two cannot drift apart.
 * Client code must import this file with `import type` only.
 */
const code = z.string().max(ROOM_CODE_MAX_LENGTH).transform(normalizeRoomCode).refine(isRoomCode, 'That is not a room code');
const token = z.string().min(1).max(100);
const nickname = z.string().max(200);
const roundIndex = z.number().int().min(0).max(1_000);

export const payloadSchemas = {
  /** `code` is the name the host chose. Without one the room gets a random code. */
  'room:create': z.object({ code: code.optional() }),
  'room:peek': z.object({ code }),
  'room:join': z.object({ code, nickname }),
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
    z.object({ hostToken: token, plays: z.literal(true), nickname }),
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
  'answer:submit': z.object({
    roundIndex,
    text: z.string().trim().min(1, 'Type an answer first').max(MAX_ANSWER_LENGTH),
  }),
} as const;

export type ClientEvent = keyof typeof payloadSchemas;
export type ClientPayload<E extends ClientEvent> = z.input<(typeof payloadSchemas)[E]>;
export type ParsedPayload<E extends ClientEvent> = z.output<(typeof payloadSchemas)[E]>;
export type HostAction = ParsedPayload<'host:control'>['action'];
