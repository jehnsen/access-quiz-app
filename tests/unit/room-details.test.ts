import { randomInt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cleanNickname, isValidNickname, nicknameKey } from '../../lib/game/nickname';
import { formatResults } from '../../lib/game/results';
import {
  generateRoomCode,
  isRoomCode,
  normalizeRoomCode,
  ROOM_CODE_ALPHABET,
  roomCodeFromLink,
} from '../../lib/game/room-code';

describe('room codes', () => {
  it('has no ambiguous characters', () => {
    expect(ROOM_CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it('generates valid codes', () => {
    for (let i = 0; i < 200; i++) expect(isRoomCode(generateRoomCode(randomInt))).toBe(true);
  });

  it('forgives how people type codes', () => {
    expect(normalizeRoomCode(' bcd-2f ')).toBe('BCD2F');
    expect(normalizeRoomCode('Net Suite')).toBe('NETSUITE');
  });

  it('accepts 5 to 20 letters and digits', () => {
    for (const code of ['BCD20', 'NETSUITE', 'A'.repeat(20)]) expect(isRoomCode(code)).toBe(true);
    for (const code of ['', 'BCD2', 'A'.repeat(21), 'NET_SUITE', 'NIÑOS']) expect(isRoomCode(code)).toBe(false);
  });

  it('finds the code in a pasted invite link', () => {
    expect(roomCodeFromLink('http://localhost:3000/room/H7KPX')).toBe('H7KPX');
    expect(roomCodeFromLink(' https://quiz.example.com/room/netsuite/?from=chat ')).toBe('NETSUITE');
    for (const text of ['NETSUITE', 'http://localhost:3000/', 'http://localhost:3000/room/abc']) {
      expect(roomCodeFromLink(text)).toBeNull();
    }
  });
});

describe('nicknames', () => {
  it('cleans spaces and invisible characters', () => {
    expect(cleanNickname('  Ana \n  Cruz ')).toBe('Ana Cruz');
    expect(cleanNickname('A\u200Bna\u202E')).toBe('Ana');
    expect(cleanNickname('\u3164\u3164\u3164')).toBe('');
  });

  it('enforces 2 to 20 characters', () => {
    expect(isValidNickname('A')).toBe(false);
    expect(isValidNickname('Al')).toBe(true);
    expect(isValidNickname('x'.repeat(20))).toBe(true);
    expect(isValidNickname('x'.repeat(21))).toBe(false);
  });

  it('treats look-alike spellings as the same name', () => {
    expect(nicknameKey('ANA')).toBe(nicknameKey(' ana\u200B '));
    expect(nicknameKey('Ａｎａ')).toBe(nicknameKey('Ana'));
  });
});

describe('formatResults', () => {
  const base = { correctResponseMs: 0, streak: 0 };

  it('is plain text, one player per line', () => {
    expect(
      formatResults({
        packName: 'Science & Math',
        questionCount: 10,
        standings: [
          { ...base, playerId: 'a', nickname: 'Ana', rank: 1, score: 7120, correctCount: 9 },
          { ...base, playerId: 'b', nickname: 'Ben', rank: 2, score: 0, correctCount: 0 },
        ],
        awards: [
          { kind: 'fastest', playerId: 'a', nickname: 'Ana', responseMs: 2_149, text: 'fission' },
          { kind: 'close', playerId: 'b', nickname: 'Ben', text: 'fusion', correctAnswer: 'Fission' },
        ],
      }),
    ).toBe(
      [
        'QuizGC results: Science & Math (10 questions)',
        '',
        '1. Ana - 7,120 pts (9/10 correct)',
        '2. Ben - 0 pts (0/10 correct)',
        '',
        'Awards',
        'Fastest finger: Ana, “fission” in 2.1s',
        'So close: Ben, “fusion”, not Fission',
      ].join('\n'),
    );
  });

  it('copes with an empty game', () => {
    expect(formatResults({ packName: 'X', questionCount: 0, standings: [], awards: [] })).toContain('Nobody played');
  });
});
