import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { seasonOf } from '../../lib/game/seasons';
import { rightAnswer, startTestServer, type TestClient } from './harness';

let server: Awaited<ReturnType<typeof startTestServer>>;
beforeEach(async () => {
  server = await startTestServer();
});
afterEach(() => server.close());

const keyOf = (client: TestClient) => client.credentials!.profile!.key!;

/** Plays every question: Ana right each time, Ben wrong. */
async function playGame(host: TestClient, ana: TestClient, ben: TestClient) {
  await host.control('start');
  for (let round = 0; round < 5; round++) {
    const snapshot = await ana.phase('question', round);
    await Promise.all([ana.answer(rightAnswer(snapshot)), ben.answer('no idea')]);
    await host.phase('reveal', round);
    await host.control('next');
    if (round < 4) {
      await host.phase('leaderboard', round);
      await host.control('next');
    }
  }
  await host.phase('finished');
}

describe('saved players', () => {
  it('gives each new name a key, and saves only games that were finished', async () => {
    const { host, players } = await server.lobby('Ana', 'Ben');
    const [ana, ben] = players as [TestClient, TestClient];
    expect(ana.credentials?.profile).toEqual({ name: 'Ana', key: expect.stringMatching(/^QGC(-[A-Z0-9]{5}){4}$/) });

    // Nothing is saved before the end.
    await host.control('start');
    await ana.phase('question', 0);
    expect(await ana.send('profile:get', { key: keyOf(ana) })).toMatchObject({ ok: true, data: { games: [] } });
    await host.control('end');
    await host.phase('finished');
    expect(await ana.send('profile:get', { key: keyOf(ana) })).toMatchObject({ ok: true, data: { games: [] } });

    await host.control('playAgain');
    await ana.phase('lobby');
    await playGame(host, ana, ben);

    const mine = await ana.send('profile:get', { key: keyOf(ana) });
    if (!mine.ok) throw new Error(mine.error);
    expect(mine.data.name).toBe('Ana');
    expect(mine.data.games).toHaveLength(1);
    expect(mine.data.games[0]).toMatchObject({ rank: 1, players: 2, questions: 5, packName: 'Test pack' });
    expect(mine.data.season).toEqual({ season: seasonOf(Date.now()), rank: 1, xp: expect.any(Number) });
  });

  it('ranks the season, marks your own players, and follows an overrule after the game', async () => {
    const { host, players } = await server.lobby('Ana', 'Ben');
    const [ana, ben] = players as [TestClient, TestClient];
    await playGame(host, ana, ben);

    const board = await ben.send('leaderboard:get', { keys: [keyOf(ben)] });
    if (!board.ok) throw new Error(board.error);
    expect(board.data).toMatchObject({ season: seasonOf(Date.now()), current: true, yours: [] });
    expect(board.data.seasons).toEqual([seasonOf(Date.now())]);
    expect(board.data.entries.map(({ name, rank, games, wins, you }) => ({ name, rank, games, wins, you }))).toEqual([
      { name: 'Ana', rank: 1, games: 1, wins: 1, you: false },
      { name: 'Ben', rank: 2, games: 1, wins: 0, you: true },
    ]);
    const before = board.data.entries[1]!.xp;

    const benId = ben.state!.you.id;
    await host.send('host:overrule', { hostToken: host.hostToken, roundIndex: 0, playerId: benId, correct: true });
    await ben.until((state) => state.standings.find(({ playerId }) => playerId === benId)!.score > 0);
    const after = await ben.send('leaderboard:get', {});
    if (!after.ok) throw new Error(after.error);
    expect(after.data.entries.find(({ name }) => name === 'Ben')!.xp).toBeGreaterThan(before);
    // Corrected, not counted twice.
    expect(after.data.entries.find(({ name }) => name === 'Ben')!.games).toBe(1);
  });

  it('lists an empty past season, and refuses a season that is not a month', async () => {
    const past = await server.connect().send('leaderboard:get', { season: '2020-01' });
    expect(past).toMatchObject({ ok: true, data: { season: '2020-01', current: false, entries: [] } });
    expect(await server.connect().send('leaderboard:get', { season: '2020-13' })).toMatchObject({ error: 'BAD_REQUEST' });
  });

  it('moves a player to another device with the recovery code, and deletes them', async () => {
    const { players, code } = await server.lobby('Ana');
    const key = keyOf(players[0]!);
    const typed = key.toLowerCase().replaceAll('-', ' ');

    const phone = server.connect();
    expect(await phone.send('profile:recover', { code: typed })).toEqual({ ok: true, data: { name: 'Ana', key } });
    expect(await phone.send('profile:recover', { code: 'QGC-NOPE' })).toMatchObject({ error: 'PROFILE_UNKNOWN' });

    expect(await phone.send('profile:delete', { key })).toEqual({ ok: true, data: null });
    expect(await phone.send('profile:get', { key })).toMatchObject({ error: 'PROFILE_UNKNOWN' });
    // The name is free again once its player is gone.
    await players[0]!.send('room:leave', {});
    expect((await phone.send('room:join', { code, nickname: 'Ana' })).ok).toBe(true);
  });

  it('gives a host who plays too a saved player of their own', async () => {
    const { host } = await server.lobby('Ana');
    const reply = await host.send('host:play', { hostToken: host.hostToken, plays: true, nickname: 'Hana' });
    expect(reply).toEqual({ ok: true, data: { name: 'Hana', key: expect.stringMatching(/^QGC-/) } });
    const taken = await host.send('host:play', { hostToken: host.hostToken, plays: true, nickname: 'ana' });
    expect(taken).toMatchObject({ error: 'NICKNAME_TAKEN' });
  });
});
