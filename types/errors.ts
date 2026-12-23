import type { GameErrorCode } from '../lib/game/machine';

export type ErrorCode =
  | GameErrorCode
  | 'BAD_REQUEST'
  | 'RATE_LIMITED'
  | 'ROOM_NOT_FOUND'
  | 'ROOM_FULL'
  | 'ROOM_NAME_TAKEN'
  | 'SERVER_FULL'
  | 'NICKNAME_TAKEN'
  | 'NICKNAME_INVALID'
  | 'NAME_RESERVED'
  | 'PROFILE_UNKNOWN'
  | 'NOT_IN_ROOM'
  | 'NOT_HOST'
  | 'NOT_PLAYING'
  | 'SESSION_UNKNOWN'
  | 'SESSION_IN_USE'
  | 'LOBBY_ONLY'
  | 'UNKNOWN_PACK'
  | 'PACK_TOO_SMALL'
  | 'PACK_INVALID'
  | 'NO_PLAYERS'
  | 'INTERNAL';

export const ERROR_MESSAGES: Record<ErrorCode, string> = {
  INVALID_ACTION: 'That is not possible right now.',
  TOO_EARLY: 'That is not possible yet.',
  TIME_UP: "Time's up. That answer arrived too late.",
  PAUSED: 'The game is paused.',
  ALREADY_ANSWERED: 'You already locked in an answer.',
  WRONG_ROUND: 'That question is over.',
  NO_SUCH_ANSWER: 'That player gave no answer.',
  BAD_REQUEST: 'Something in that request was not valid.',
  RATE_LIMITED: 'Too many tries. Wait a few seconds.',
  ROOM_NOT_FOUND: 'This room does not exist or has closed.',
  ROOM_FULL: 'This room is full.',
  ROOM_NAME_TAKEN: 'Another open room already uses that name.',
  SERVER_FULL: 'Too many rooms are open right now. Try again later.',
  NICKNAME_TAKEN: 'Someone in this room already uses that nickname.',
  NICKNAME_INVALID: 'Use 2 to 20 characters for your nickname.',
  NAME_RESERVED: 'Another player already uses that name. If it is yours, add it on the Progress page with your recovery code.',
  PROFILE_UNKNOWN: 'That code does not match any player.',
  NOT_IN_ROOM: 'You are not in this room.',
  NOT_HOST: 'Only the host can do that.',
  NOT_PLAYING: 'You are not playing this question.',
  SESSION_UNKNOWN: 'Your earlier session in this room has ended.',
  SESSION_IN_USE: 'You already have this room open in another window.',
  LOBBY_ONLY: 'You can only change that in the lobby.',
  UNKNOWN_PACK: 'That question pack does not exist.',
  PACK_TOO_SMALL: 'That pack does not have enough questions.',
  PACK_INVALID: 'The pack has errors. Fix them and try again.',
  NO_PLAYERS: 'At least one player must join first.',
  INTERNAL: 'Something went wrong on our side. Try again.',
};
