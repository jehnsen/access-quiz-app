import { randomInt } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { cleanNickname, isValidNickname, nicknameKey } from '../../lib/game/nickname';
import { formatResults } from '../../lib/game/results';
import { generateRoomCode, isRoomCode, normalizeRoomCode, ROOM_CODE_ALPHABET } from '../../lib/game/room-code';

describe('room codes', () => {
  it('has no ambiguous characters', () => {
    expect(ROOM_CODE_ALPHABET).not.toMatch(/[01OIL]/);
  });

  it('generates valid codes', () => {
    for (let i = 0; i < 200; i++) expect(isRoomCode(generateRoomCode(randomInt))).toBe(true);
  });

  it('forgives how people type codes', () => {
    expect(normalizeRoomCode(' bcd-2f ')).toBe('BCD2F');
    expect(isRoomCode('BCD2')).toBe(false);
    expect(isRoomCode('BCD20')).toBe(false);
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
        fastest: { nickname: 'Ana', responseMs: 2_149, text: 'fission' },
      }),
    ).toBe(
      [
        'QuizGC results: Science & Math (10 questions)',
        '',
        '1. Ana - 7,120 pts (9/10 correct)',
        '2. Ben - 0 pts (0/10 correct)',
        '',
        'Fastest correct answer: Ana, 2.1s ("fission")',
      ].join('\n'),
    );
  });

  it('copes with an empty game', () => {
    expect(formatResults({ packName: 'X', questionCount: 0, standings: [], fastest: null })).toContain('Nobody played');
  });
});
