import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { rightAnswer, startTestServer, type TestClient } from './harness';

let server: Awaited<ReturnType<typeof startTestServer>>;
beforeEach(async () => {
  server = await startTestServer();
});
afterEach(() => server.close());

const scoreOf = (client: TestClient, nickname: string) =>
  client.state?.standings.find((standing) => standing.nickname === nickname)?.score;

describe('a full game', () => {
  it('plays five questions with one host and three players, then plays again', async () => {
    const { host, players } = await server.lobby('Ana', 'Ben', 'Cy');
    const [ana, ben, cy] = players as [TestClient, TestClient, TestClient];
    expect(await host.control('start')).toEqual({ ok: true, data: null });

    for (let round = 0; round < 5; round++) {
      const snapshot = await ana.phase('question', round);
      await Promise.all([ana.answer(rightAnswer(snapshot)), ben.answer('no idea'), cy.answer(rightAnswer(snapshot))]);
      const { reveal } = await host.phase('reveal', round);
      expect(reveal?.answers).toHaveLength(3);
      expect(reveal?.answers.find((answer) => answer.nickname === 'Ben')).toMatchObject({
        text: 'no idea',
        correct: false,
        close: false,
        points: 0,
      });
      expect(host.state?.awards).toEqual([]);
      await host.control('next');
      if (round < 4) {
        await host.phase('leaderboard', round);
        await host.control('next');
      }
    }

    const final = await ben.phase('finished');
    expect(final.standings.map((standing) => standing.nickname)).toHaveLength(3);
    expect(final.standings.at(-1)).toMatchObject({ nickname: 'Ben', score: 0, rank: 3 });
    // Five correct in a row: 5 x 500, three streak bonuses, some speed bonus.
    expect(final.standings[0]?.score).toBeGreaterThan(2_800);
    const award = (kind: string) => final.awards.find((each) => each.kind === kind);
    expect(award('fastest')?.nickname).toMatch(/Ana|Cy/);
    expect(award('streak')).toMatchObject({ nickname: expect.stringMatching(/Ana|Cy/), streak: 5 });
    expect(award('confident')).toMatchObject({ nickname: 'Ben', text: 'no idea' });

    expect((await host.control('playAgain')).ok).toBe(true);
    const lobby = await ana.phase('lobby');
    expect(lobby.standings).toEqual([]);
    expect(lobby.players).toHaveLength(3);
    expect((await host.control('start')).ok).toBe(true);
    await ana.phase('question', 0);
  });

  it('shows who has answered while a round is open, but nothing else', async () => {
    const { host, players } = await server.lobby('Ana', 'Ben');
    const [ana, ben] = players as [TestClient, TestClient];
    await host.control('start');
    const snapshot = await ana.phase('question');
    const reply = await ana.answer(rightAnswer(snapshot));
    expect(reply).toEqual({ ok: true, data: { responseMs: expect.any(Number) } });

    const seen = await ben.until((state) => state.round?.answeredIds.length === 1);
    expect(seen.round?.answeredIds).toEqual([ana.state?.you.id]);
    expect(seen.you.answer).toBeNull();
    expect(ana.state?.you.answer?.text).toBe(rightAnswer(snapshot));
    expect(await ana.answer('second try')).toMatchObject({ ok: false, error: 'ALREADY_ANSWERED' });
  });

  it('ends the round when the only player still missing disconnects', async () => {
    const { host, players } = await server.lobby('Ana', 'Ben');
    const [ana, ben] = players as [TestClient, TestClient];
    await host.control('start');
    await ana.phase('question');
    await ana.answer('x');
    expect(host.state?.phase).toBe('question');
    ben.socket.disconnect();
    await host.phase('reveal');
  });

  it('voids a skipped question, and refuses late answers', async () => {
    const { host, players } = await server.lobby('Ana');
    const [ana] = players as [TestClient];
    await host.control('start');
    await ana.phase('question');
    await host.control('skip');
    const { reveal } = await ana.phase('reveal');
    expect(reveal).toMatchObject({ skipped: true, blanks: ['Ana'] });
    expect(await ana.answer('late')).toMatchObject({ ok: false, error: 'TIME_UP' });
  });

  it('lets a late joiner in at the next question', async () => {
    const { host, players, code } = await server.lobby('Ana');
    const [ana] = players as [TestClient];
    await host.control('start');
    await ana.phase('question');

    const late = server.connect();
    expect(await late.send('room:peek', { code })).toMatchObject({
      ok: true,
      data: { phase: 'question', questionNumber: 1, questionCount: 5, playerCount: 1 },
    });
    await late.enter('room:join', { code, nickname: 'Late' });
    expect((await late.until(() => true)).you.waiting).toBe(true);
    expect(await late.answer('x')).toMatchObject({ ok: false, error: 'NOT_PLAYING' });

    // The round does not wait for somebody who is not in it yet.
    await ana.answer('x');
    await host.phase('reveal', 0);
    expect(host.state?.standings.map(({ nickname }) => nickname)).toEqual(['Ana']);
    await host.control('next');
    await host.control('next');
    const next = await late.phase('question', 1);
    expect(next.you.waiting).toBe(false);
    expect((await late.answer(rightAnswer(next))).ok).toBe(true);
  });

  it('pauses, hiding the question, and resumes', async () => {
    const { host, players } = await server.lobby('Ana');
    const [ana] = players as [TestClient];
    await host.control('start');
    await ana.phase('question');
    await host.control('pause');
    const paused = await ana.until((state) => state.paused);
    expect(paused.round?.question).toBeNull();
    expect(await ana.answer('x')).toMatchObject({ ok: false, error: 'PAUSED' });
    await host.control('resume');
    const resumed = await ana.until((state) => !state.paused);
    expect(resumed.round?.question).not.toBeNull();
    expect(resumed.timer!.remainingMs).toBeGreaterThan(9_000);
  });

  it('recalculates scores for everyone as soon as the host overrules', async () => {
    const { host, players } = await server.lobby('Ana', 'Ben');
    const [ana, ben] = players as [TestClient, TestClient];
    await host.control('start');
    await ana.phase('question');
    await Promise.all([ana.answer('close enough'), ben.phase('question').then(() => ben.answer('nope'))]);
    await ben.phase('reveal');
    expect(scoreOf(ben, 'Ana')).toBe(0);

    const overrule = { hostToken: host.hostToken, roundIndex: 0, playerId: ana.state!.you.id, correct: true };
    expect((await host.send('host:overrule', overrule)).ok).toBe(true);
    await ben.until(() => (scoreOf(ben, 'Ana') ?? 0) > 500, 'the new score');
    expect(ben.state?.reveal?.answers.find((answer) => answer.nickname === 'Ana')).toMatchObject({
      correct: true,
      overruled: true,
    });
  });
});

describe('the recap', () => {
  it('goes to each player once the game is over, with only the rounds they were in', async () => {
    const { host, players, code } = await server.lobby('Ana');
    const [ana] = players as [TestClient];
    const lobbyGameId = ana.state!.gameId;
    await host.control('start');
    const first = await ana.phase('question', 0);
    const { gameId } = first;
    expect(gameId).not.toBe(lobbyGameId);
    const late = server.connect();
    await late.enter('room:join', { code, nickname: 'Late' });
    await ana.answer(rightAnswer(first));
    expect((await ana.phase('reveal', 0)).recap).toBeNull();
    await host.control('next');
    expect((await ana.phase('leaderboard')).recap).toBeNull();
    await host.control('next');

    await late.phase('question', 1);
    await late.answer('a wrong guess');
    await ana.answer('ana was wrong too');
    await host.phase('reveal', 1);
    await host.control('next');
    await host.control('next');
    await host.phase('question', 2);
    await host.control('skip');
    await host.control('end');

    const anasRecap = (await ana.phase('finished')).recap!;
    expect(anasRecap.map(({ roundIndex, answer }) => [roundIndex, answer?.correct])).toEqual([
      [0, true],
      [1, false],
    ]);
    expect(anasRecap[0]).toMatchObject({
      category: 'Test',
      difficulty: 'easy',
      question: first.round!.question!.text,
      correctAnswer: rightAnswer(first),
      explanation: expect.stringMatching(/^Because/),
    });
    const latesRecap = (await late.phase('finished')).recap!;
    expect(latesRecap.map(({ roundIndex, answer }) => [roundIndex, answer?.text])).toEqual([[1, 'a wrong guess']]);
    expect((await host.phase('finished')).recap).toBeNull();

    // Overruling after the end corrects the recap, and the game keeps its id.
    const overrule = { hostToken: host.hostToken, roundIndex: 1, playerId: ana.state!.you.id, correct: true };
    expect((await host.send('host:overrule', overrule)).ok).toBe(true);
    const corrected = await ana.until(({ recap }) => recap?.[1]?.answer?.correct === true, 'the corrected recap');
    expect(corrected.gameId).toBe(gameId);
    expect(corrected.recap![1]!.answer!.points).toBeGreaterThanOrEqual(500);

    await host.control('playAgain');
    expect((await ana.phase('lobby')).recap).toBeNull();
    await host.control('start');
    expect((await ana.phase('countdown', 0)).gameId).not.toBe(gameId);
  });
});

describe('leaving', () => {
  const namesIn = (client: TestClient) => client.state!.players.map(({ nickname }) => nickname);

  it('takes a player off the lobby list and frees the nickname', async () => {
    const { host, players, code } = await server.lobby('Ana', 'Ben');
    const [ana] = players as [TestClient, TestClient];
    expect(await ana.send('room:leave', {})).toEqual({ ok: true, data: null });
    await host.until((state) => state.players.length === 1);
    expect(namesIn(host)).toEqual(['Ben']);
    expect(ana.closed).toBe(false);
    expect(await ana.send('room:leave', {})).toMatchObject({ ok: false, error: 'NOT_IN_ROOM' });
    const { sessionToken } = ana.credentials!;
    expect(await ana.send('session:resume', { code, sessionToken, takeOver: true })).toMatchObject({
      error: 'SESSION_UNKNOWN',
    });
    // Her name stays hers: a stranger cannot take it, and her own key can.
    expect(await server.connect().send('room:join', { code, nickname: 'ana' })).toMatchObject({ error: 'NAME_RESERVED' });
    const profileKey = ana.credentials!.profile!.key!;
    expect((await ana.send('room:join', { code, nickname: 'Ana', profileKey })).ok).toBe(true);
  });

  it('does not hold up a round, keeps the score, and lets the player return', async () => {
    const { host, players, code } = await server.lobby('Ana', 'Ben');
    const [ana, ben] = players as [TestClient, TestClient];
    await host.control('start');
    await ana.answer(rightAnswer(await ana.phase('question', 0)));
    await ben.answer('no idea');
    await host.phase('reveal', 0);
    const score = scoreOf(host, 'Ana');
    expect(score).toBeGreaterThan(500);
    await host.control('next');
    await host.control('next');

    await ben.phase('question', 1);
    await ben.answer('still no idea');
    expect(host.state?.phase).toBe('question');
    await ana.send('room:leave', {});
    await host.phase('reveal', 1);
    expect(host.state?.players.find(({ nickname }) => nickname === 'Ana')?.connected).toBe(false);
    expect(scoreOf(host, 'Ana')).toBe(score);

    const { sessionToken } = ana.credentials!;
    expect((await ana.send('session:resume', { code, sessionToken, takeOver: true })).ok).toBe(true);
    await host.until((state) => state.players.every(({ connected }) => connected));
    expect(scoreOf(ana, 'Ana')).toBe(score);
  });

  it('hands over at once when the host leaves, and retires the old token', async () => {
    const { host, players, code } = await server.lobby('Ana', 'Ben');
    const [ana, ben] = players as [TestClient, TestClient];
    await host.control('start');
    await ben.phase('question');
    const oldToken = host.hostToken;
    await host.send('room:leave', {});
    await ana.until(({ you }) => you.isHost);
    expect(ben.state?.you.isHost).toBe(false);
    expect(ana.state).toMatchObject({ hostName: 'Ana', hostConnected: true, phase: 'question' });
    await vi.waitFor(() => expect(ana.credentials!.hostToken).toEqual(expect.any(String)));
    expect(ana.hostToken).not.toBe(oldToken);
    expect((await ana.control('pause')).ok).toBe(true);
    // The old host only presented, so there is no player to come back as.
    const { sessionToken } = host.credentials!;
    expect(await host.send('session:resume', { code, sessionToken, takeOver: true })).toMatchObject({ ok: false });
  });

  it('closes the room when the host leaves and nobody can take over', async () => {
    const host = server.connect();
    await host.enter('room:create', { code: 'NETSUITE' });
    await host.send('room:leave', {});
    const other = server.connect();
    expect(await other.send('room:peek', { code: 'NETSUITE' })).toMatchObject({ error: 'ROOM_NOT_FOUND' });
    expect((await other.send('room:create', { code: 'NETSUITE' })).ok).toBe(true);
  });

  it('keeps a player who still has the room open in another window', async () => {
    const { host, players, code } = await server.lobby('Ana');
    const [ana] = players as [TestClient];
    const second = server.connect();
    await second.enter('session:resume', { code, sessionToken: ana.credentials!.sessionToken, takeOver: true });
    await ana.send('room:leave', {});
    await second.send('room:peek', { code });
    expect(namesIn(host)).toEqual(['Ana']);
    expect(host.state?.players[0]?.connected).toBe(true);
  });
});

describe('joining', () => {
  it('refuses duplicate and invalid nicknames', async () => {
    const { code } = await server.lobby('Ana');
    const other = server.connect();
    expect(await other.send('room:join', { code, nickname: ' ANA ' })).toMatchObject({ error: 'NICKNAME_TAKEN' });
    expect(await other.send('room:join', { code, nickname: 'x' })).toMatchObject({ error: 'NICKNAME_INVALID' });
    expect(await other.send('room:join', { code, nickname: 'x'.repeat(21) })).toMatchObject({ error: 'NICKNAME_INVALID' });
    expect(await other.send('room:join', { code: code.toLowerCase(), nickname: 'Ben' })).toMatchObject({ ok: true });
  });

  it('lets the host name the room, once at a time', async () => {
    const host = server.connect();
    expect(await host.enter('room:create', { code: 'net suite' })).toMatchObject({ code: 'NETSUITE' });
    const ana = server.connect();
    await ana.enter('room:join', { code: 'netsuite', nickname: 'Ana' });
    expect((await ana.until(() => true)).code).toBe('NETSUITE');

    const other = server.connect();
    expect(await other.send('room:create', { code: 'NETSUITE' })).toMatchObject({ error: 'ROOM_NAME_TAKEN' });
    expect(await other.send('room:create', { code: 'NET' })).toMatchObject({ error: 'BAD_REQUEST' });
    expect(await other.send('room:create', { code: 'NET_SUITE' })).toMatchObject({ error: 'BAD_REQUEST' });
    expect((await other.enter('room:create', {})).code).toMatch(/^[A-Z0-9]{5}$/);
    // The refused attempts changed nothing in the first room.
    expect(await other.send('room:peek', { code: 'NETSUITE' })).toMatchObject({ ok: true, data: { playerCount: 1 } });
  });

  it('reports unknown rooms and full rooms', async () => {
    const visitor = server.connect();
    expect(await visitor.send('room:peek', { code: 'BCDFG' })).toMatchObject({ error: 'ROOM_NOT_FOUND' });
    await server.close();
    server = await startTestServer({ maxPlayersPerRoom: 1, maxRooms: 1 });
    const { code } = await server.lobby('Ana');
    const other = server.connect();
    expect(await other.send('room:join', { code, nickname: 'Ben' })).toMatchObject({ error: 'ROOM_FULL' });
    expect(await other.send('room:create', {})).toMatchObject({ error: 'SERVER_FULL' });
  });

  it('needs a connected player to start', async () => {
    const { host } = await server.lobby();
    expect(await host.control('start')).toMatchObject({ error: 'NO_PLAYERS' });
    const { hostToken } = host;
    expect((await host.send('host:play', { hostToken, plays: true, nickname: 'Hana' })).ok).toBe(true);
    expect((await host.control('start')).ok).toBe(true);
    const snapshot = await host.phase('question');
    expect(snapshot.you).toMatchObject({ isHost: true, isPlayer: true });
    expect((await host.answer(rightAnswer(snapshot))).ok).toBe(true);
  });
});

describe('custom packs', () => {
  const question = { question: 'Our office floor?', answers: ['nine'], explanation: 'Since 2010.' };

  it('explains errors, then plays a valid pack in this room only', async () => {
    const { host, players } = await server.lobby('Ana');
    const upload = (content: string) =>
      host.send('host:pack', { hostToken: host.hostToken, format: 'json', name: 'Office', content });

    expect(await upload(JSON.stringify([question]))).toMatchObject({
      error: 'PACK_INVALID',
      packErrors: [{ message: expect.stringMatching(/needs 5 to 200/) }],
    });
    expect(await upload(JSON.stringify(Array(5).fill(question)))).toEqual({
      ok: true,
      data: { id: 'custom', name: 'Office', description: 'Uploaded for this room only.', questionCount: 5 },
    });
    const lobby = await players[0]!.until((state) => state.settings.packId === 'custom');
    expect(lobby.settings.questionCount).toBe(5);

    await host.control('start');
    const playing = await players[0]!.phase('question');
    expect(playing.round?.question?.text).toBe('Our office floor?');
    expect(await upload('[]')).toMatchObject({ error: 'LOBBY_ONLY' });

    const elsewhere = await server.lobby();
    expect(elsewhere.host.state?.packs.map(({ id }) => id)).toEqual(['test']);
  });
});
