import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GameService, type Notifier } from '../../server/game-service';
import { InMemoryRoomStore } from '../../server/room-store';
import type { RoomSnapshot } from '../../types/events';
import { rightAnswer, startTestServer, testPack, type TestClient } from './harness';

describe('reconnecting over real sockets', () => {
  let server: Awaited<ReturnType<typeof startTestServer>>;
  beforeEach(async () => {
    server = await startTestServer();
  });
  afterEach(() => server.close());

  it('restores identity, score, round and locked answer after a mid-question refresh', async () => {
    const { host, players, code } = await server.lobby('Ana', 'Ben');
    const [ana] = players as [TestClient, TestClient];
    await host.control('start');
    const first = await ana.phase('question', 0);
    await ana.answer(rightAnswer(first));
    await players[1]!.answer('nope');
    await host.phase('reveal', 0);
    await host.control('next');
    await host.control('next');
    await ana.phase('question', 1);
    await ana.answer('locked text');
    const before = ana.state!;

    ana.socket.disconnect();
    await host.until((state) => state.players.some((player) => !player.connected), 'Ana offline');
    const refreshed = server.connect();
    await refreshed.enter('session:resume', {
      code,
      sessionToken: ana.credentials!.sessionToken,
      takeOver: false,
    });
    const after = await refreshed.phase('question', 1);
    expect(after.you.id).toBe(before.you.id);
    expect(after.you.answer?.text).toBe('locked text');
    expect(after.standings).toEqual(before.standings);
    expect(after.standings[0]).toMatchObject({ nickname: 'Ana' });
    expect(after.players).toHaveLength(2);
    expect(await refreshed.answer('another')).toMatchObject({ error: 'ALREADY_ANSWERED' });
  });

  it('gives the host their token back on resume', async () => {
    const { host, code } = await server.lobby('Ana');
    const { sessionToken, hostToken } = host.credentials!;
    host.socket.disconnect();
    const refreshed = server.connect();
    const resumed = await refreshed.enter('session:resume', { code, sessionToken, takeOver: true });
    expect(resumed.hostToken).toBe(hostToken);
    expect((await refreshed.control('start')).ok).toBe(true);
  });

  it('asks before sharing a session that is open in another window', async () => {
    const { players, code } = await server.lobby('Ana');
    const { sessionToken } = players[0]!.credentials!;
    const second = server.connect();
    expect(await second.send('session:resume', { code, sessionToken, takeOver: false })).toMatchObject({
      error: 'SESSION_IN_USE',
    });
    await second.enter('session:resume', { code, sessionToken, takeOver: true });
    players[0]!.socket.disconnect();
    // Still online through the second window.
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(second.state?.players[0]?.connected).toBe(true);
  });

  it('refuses unknown sessions and a second identity on one socket', async () => {
    const { players, code } = await server.lobby('Ana', 'Ben');
    const stranger = server.connect();
    expect(await stranger.send('session:resume', { code, sessionToken: 'made-up', takeOver: true })).toMatchObject({
      error: 'SESSION_UNKNOWN',
    });
    const bensSession = { code, sessionToken: players[1]!.credentials!.sessionToken, takeOver: true };
    expect(await players[0]!.send('session:resume', bensSession)).toMatchObject({ error: 'INVALID_ACTION' });
  });

  it('promotes a player over the wire and retires the old host token', async () => {
    await server.close();
    server = await startTestServer({ hostGraceMs: 80 });
    const { host, players, code } = await server.lobby('Ana', 'Ben');
    const [ana] = players as [TestClient, TestClient];
    const { hostToken: oldToken, sessionToken } = host.credentials!;
    host.socket.disconnect();

    await ana.until((state) => state.you.isHost, 'Ana promoted');
    await ana.until(() => ana.credentials?.hostToken != null, 'the new host token');
    expect(ana.hostToken).not.toBe(oldToken);

    const returned = server.connect();
    const credentials = await returned.enter('session:resume', { code, sessionToken, takeOver: false });
    expect(credentials.hostToken).toBeNull();
    expect(await returned.send('host:control', { hostToken: oldToken!, action: 'start' })).toMatchObject({
      error: 'NOT_HOST',
    });
    expect((await ana.control('start')).ok).toBe(true);

    // The former host can still play, without becoming a second person.
    await returned.enter('room:join', { code, nickname: 'Old host' });
    const joined = await returned.until((state) => state.you.isPlayer);
    expect(joined.players.map(({ nickname }) => nickname)).toEqual(['Old host', 'Ana', 'Ben']);
  });
});

/** Same service, no sockets, so the real 60-second and 30-minute limits can be tested. */
describe('time limits', () => {
  const latest = new Map<string, RoomSnapshot>();
  const granted: string[] = [];
  const closed: string[] = [];
  const notifier: Notifier = {
    bind: () => undefined,
    state: (_, participantId, snapshot) => latest.set(participantId, snapshot),
    progress: () => undefined,
    hostGranted: (_, participantId) => granted.push(participantId),
    closed: (code) => closed.push(code),
  };
  let service: GameService;

  beforeEach(() => {
    vi.useFakeTimers();
    latest.clear();
    granted.length = 0;
    closed.length = 0;
    service = new GameService({ store: new InMemoryRoomStore(), packs: [testPack], notifier });
  });
  afterEach(() => {
    service.stop();
    vi.useRealTimers();
  });

  async function room() {
    const created = await service.createRoom('host-socket');
    if (!created.ok) throw new Error(created.error);
    const { code, sessionToken, hostToken } = created.data;
    const idOf = (nickname: string) =>
      [...latest.values()].at(-1)!.players.find((player) => player.nickname === nickname)!.id;
    return { code, sessionToken, hostToken: hostToken!, hostId: [...latest.keys()][0]!, idOf };
  }

  it('keeps the host for 59.9 seconds, then promotes the longest-connected player', async () => {
    const { code, hostId, idOf } = await room();
    await service.join(code, 'Early', 'early-1');
    await vi.advanceTimersByTimeAsync(1_000);
    const second = await service.join(code, 'Second', 'second-1');
    await vi.advanceTimersByTimeAsync(1_000);
    await service.join(code, 'Third', 'third-1');
    // Early reconnects, so Second has now been connected the longest.
    await service.disconnect(code, idOf('Early'), 'early-1');
    expect(second.ok).toBe(true);
    await vi.advanceTimersByTimeAsync(1_000);
    await service.disconnect(code, hostId, 'host-socket');

    await vi.advanceTimersByTimeAsync(59_900);
    expect(granted).toEqual([]);
    await vi.advanceTimersByTimeAsync(100);
    expect(granted).toEqual([idOf('Second')]);
  });

  it('does not promote anyone if the host returns in time', async () => {
    const { code, hostId, sessionToken } = await room();
    await service.join(code, 'Ana', 'ana-1');
    await service.disconnect(code, hostId, 'host-socket');
    await vi.advanceTimersByTimeAsync(50_000);
    await service.resume(code, sessionToken, false, 'host-socket-2');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(granted).toEqual([]);
  });

  it('promotes the next player to arrive if nobody was there at 60 seconds', async () => {
    const { code, hostId } = await room();
    await service.disconnect(code, hostId, 'host-socket');
    await vi.advanceTimersByTimeAsync(90_000);
    const joined = await service.join(code, 'Ana', 'ana-1');
    expect(granted).toHaveLength(1);
    expect(joined).toMatchObject({ ok: true, data: { hostToken: expect.any(String) } });
  });

  it('deletes a room after 30 minutes without activity, and not before', async () => {
    const { code } = await room();
    await vi.advanceTimersByTimeAsync(20 * 60_000);
    await service.join(code, 'Ana', 'ana-1');
    await vi.advanceTimersByTimeAsync(29 * 60_000);
    await service.sweep();
    expect(closed).toEqual([]);
    await vi.advanceTimersByTimeAsync(60_000);
    await service.sweep();
    expect(closed).toEqual([code]);
    expect(await service.peek(code)).toMatchObject({ error: 'ROOM_NOT_FOUND' });
  });

  it('runs a whole round on the default timers when nobody touches anything', async () => {
    const { code, hostId, hostToken } = await room();
    await service.join(code, 'Ana', 'ana-1');
    const phase = () => latest.get(hostId)!.phase;
    expect((await service.control(code, hostToken, 'start')).ok).toBe(true);

    const steps: [ms: number, before: string, after: string][] = [
      [3_000, 'countdown', 'question'],
      [15_000, 'question', 'locked'],
      [1_500, 'locked', 'reveal'],
      [15_000, 'reveal', 'leaderboard'],
      [6_000, 'leaderboard', 'countdown'],
    ];
    for (const [ms, before, after] of steps) {
      await vi.advanceTimersByTimeAsync(ms - 1);
      expect(phase()).toBe(before);
      await vi.advanceTimersByTimeAsync(1);
      expect(phase()).toBe(after);
    }
    expect(latest.get(hostId)!.round?.index).toBe(1);
  });

  it('keeps a paused game still until it is resumed', async () => {
    const { code, hostId, hostToken } = await room();
    await service.join(code, 'Ana', 'ana-1');
    await service.control(code, hostToken, 'start');
    await vi.advanceTimersByTimeAsync(3_000 + 5_000);
    await service.control(code, hostToken, 'pause');
    await vi.advanceTimersByTimeAsync(10 * 60_000);
    expect(latest.get(hostId)).toMatchObject({ phase: 'question', timer: { remainingMs: 10_000 } });
    await service.control(code, hostToken, 'resume');
    await vi.advanceTimersByTimeAsync(10_000);
    expect(latest.get(hostId)!.phase).toBe('locked');
  });
});
