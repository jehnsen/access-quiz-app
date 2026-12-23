import { describe, expect, it } from 'vitest';
import { readConfig } from '../../server/config';
import { RateLimiter } from '../../server/rate-limit';
import { InMemoryRoomStore } from '../../server/room-store';

describe('readConfig', () => {
  it('uses defaults for missing and empty values', () => {
    expect(readConfig({ PORT: '', ALLOWED_ORIGINS: '' })).toEqual({
      PORT: 3000,
      HOST: '0.0.0.0',
      MAX_ROOMS: 500,
      MAX_PLAYERS_PER_ROOM: 50,
      ALLOWED_ORIGINS: [],
      DATABASE_PATH: 'storage/quizgc.db',
    });
  });

  it('reads numbers and names the variable that is wrong', () => {
    expect(readConfig({ PORT: '8080' }).PORT).toBe(8080);
    expect(() => readConfig({ PORT: 'abc' })).toThrow(/PORT/);
    expect(() => readConfig({ MAX_ROOMS: '0' })).toThrow(/MAX_ROOMS/);
  });

  it('reads origins the way browsers send them', () => {
    const { ALLOWED_ORIGINS } = readConfig({ ALLOWED_ORIGINS: 'https://Quiz.example.com/, http://localhost:3000' });
    expect(ALLOWED_ORIGINS).toEqual(['https://quiz.example.com', 'http://localhost:3000']);
    expect(() => readConfig({ ALLOWED_ORIGINS: 'quiz.example.com' })).toThrow(/ALLOWED_ORIGINS/);
  });
});

describe('RateLimiter', () => {
  it('allows a burst, then the steady rate', () => {
    const limiter = new RateLimiter(3, 2, 0);
    expect([0, 0, 0, 0].map((now) => limiter.allow(now))).toEqual([true, true, true, false]);
    expect(limiter.allow(490)).toBe(false);
    expect(limiter.allow(510)).toBe(true);
    expect(limiter.allow(510)).toBe(false);
  });

  it('never saves up more than the burst', () => {
    const limiter = new RateLimiter(2, 1, 0);
    expect([1e6, 1e6, 1e6].map((now) => limiter.allow(now))).toEqual([true, true, false]);
  });
});

describe('InMemoryRoomStore', () => {
  it('runs tasks for one room in order, even after a failure', async () => {
    const store = new InMemoryRoomStore();
    const order: string[] = [];
    const slow = store.withLock('A', async () => {
      await new Promise((resolve) => setTimeout(resolve, 20));
      order.push('slow');
      throw new Error('boom');
    });
    const next = store.withLock('A', async () => order.push('next'));
    const other = store.withLock('B', async () => order.push('other room'));
    await expect(slow).rejects.toThrow('boom');
    await Promise.all([next, other]);
    expect(order).toEqual(['other room', 'slow', 'next']);
  });
});
