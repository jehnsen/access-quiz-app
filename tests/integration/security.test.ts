import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { makeQuestion } from '../unit/helpers';
import { startTestServer, type TestClient } from './harness';

const SECRETS = ['ZZANSWERZZ', 'ZZVARIANTZZ', 'ZZREJECTZZ', 'ZZUNITZZ', 'ZZEXPLAINZZ', 'secret-question-id'];
const VERDICT_KEYS = /"(correct|overruled|points|streakBonus|answers|reject|units|explanation|correctAnswer)":/;

const secretPack = {
  id: 'secret',
  name: 'Secret pack',
  description: 'Every hidden field is easy to search for.',
  questions: Array.from({ length: 5 }, (_, i) =>
    makeQuestion(`secret-question-id-${i}`, {
      question: `Prompt ${i}?`,
      answers: ['ZZANSWERZZ', 'ZZVARIANTZZ'],
      reject: ['ZZREJECTZZ'],
      units: ['ZZUNITZZ'],
      explanation: 'ZZEXPLAINZZ',
    }),
  ),
};

let server: Awaited<ReturnType<typeof startTestServer>>;
beforeEach(async () => {
  server = await startTestServer({
    packs: [secretPack],
    timings: { countdownMs: 60, lockedMs: 200, revealMs: 10_000, leaderboardMs: 10_000 },
  });
});
afterEach(() => server.close());

async function secretLobby(...nicknames: string[]) {
  const lobby = await server.lobby(...nicknames);
  const settings = { packId: 'secret', questionCount: 5, secondsPerQuestion: 10 } as const;
  await lobby.host.send('host:settings', { hostToken: lobby.host.hostToken, ...settings });
  return lobby;
}

describe('nothing leaks before the reveal', () => {
  it.each([
    ['a host who only presents', false],
    ['a host who also plays', true],
  ])('checks every raw packet, with %s', async (_, hostPlays) => {
    const { host, players } = await secretLobby('Ana', 'Ben');
    const [ana, ben] = players as [TestClient, TestClient];
    const everyone = [host, ana, ben];
    if (hostPlays) {
      const reply = await host.send('host:play', { hostToken: host.hostToken, plays: true, nickname: 'Hana' });
      expect(reply.ok).toBe(true);
    }
    await host.control('start');

    for (let round = 0; round < 2; round++) {
      for (const client of everyone) {
        await client.phase('question', round);
        client.received.length = 0;
      }
      // One correct and one rejected answer: neither verdict may show.
      expect((await ana.answer('zzanswerzz')).ok).toBe(true);
      expect((await ben.answer('zzrejectzz')).ok).toBe(true);
      if (hostPlays) await host.answer('something');
      for (const client of everyone) await client.phase('locked', round);

      for (const client of everyone) {
        const wire = client.received.join('\n');
        expect(client.received.length).toBeGreaterThan(0);
        for (const secret of SECRETS) expect(wire).not.toContain(secret);
        expect(wire).not.toMatch(VERDICT_KEYS);
        // Ana's typed text goes back to Ana only, and Ben's to Ben only.
        expect(wire.includes('zzanswerzz')).toBe(client === ana);
        expect(wire.includes('zzrejectzz')).toBe(client === ben);
        client.received.length = 0;
      }

      for (const client of everyone) {
        await client.phase('reveal', round);
        const wire = client.received.join('\n');
        expect(wire).toContain('ZZANSWERZZ');
        expect(wire).toContain('ZZEXPLAINZZ');
        expect(wire).toContain('zzrejectzz');
        // Accepted variants, rejects and ids are never sent at all.
        for (const secret of ['ZZVARIANTZZ', 'ZZREJECTZZ', 'ZZUNITZZ', 'secret-question-id']) {
          expect(wire).not.toContain(secret);
        }
      }
      await host.control('next');
      await host.control('next');
    }
  });

  it('also covers the countdown, where even the question is withheld', async () => {
    const { host, players } = await secretLobby('Ana');
    const ana = players[0]!;
    ana.received.length = 0;
    await host.control('start');
    const snapshot = await ana.phase('countdown');
    expect(snapshot.round?.question).toBeNull();
    const countdownPackets = ana.received.filter((packet) => packet.includes('"countdown"')).join('\n');
    expect(countdownPackets).not.toContain('Prompt');
    for (const secret of SECRETS) expect(countdownPackets).not.toContain(secret);
  });

  it('does not leak through a mid-question refresh', async () => {
    const { host, players, code } = await secretLobby('Ana', 'Ben');
    await host.control('start');
    await players[0]!.phase('question');
    await players[0]!.answer('zzanswerzz');
    const { sessionToken } = players[0]!.credentials!;
    players[0]!.socket.disconnect();
    const refreshed = server.connect();
    await refreshed.enter('session:resume', { code, sessionToken, takeOver: true });
    await refreshed.phase('question');
    const wire = refreshed.received.join('\n');
    for (const secret of SECRETS) expect(wire).not.toContain(secret);
    expect(wire).not.toMatch(VERDICT_KEYS);
  });
});

describe('host permissions', () => {
  it('refuses every host intent without the right token', async () => {
    const { players } = await secretLobby('Ana');
    const ana = players[0]!;
    const hostToken = ana.credentials!.sessionToken;
    const settings = { packId: 'secret', questionCount: 5, secondsPerQuestion: 10 } as const;
    const replies = await Promise.all([
      ana.send('host:control', { hostToken, action: 'start' }),
      ana.send('host:settings', { hostToken, ...settings }),
      ana.send('host:play', { hostToken, plays: false }),
      ana.send('host:pack', { hostToken, format: 'json', name: '', content: '[]' }),
      ana.send('host:overrule', { hostToken, roundIndex: 0, playerId: 'x', correct: true }),
    ]);
    for (const reply of replies) expect(reply).toMatchObject({ ok: false, error: 'NOT_HOST' });
    expect(ana.credentials!.hostToken).toBeNull();
    expect(ana.received.join('\n')).not.toContain('"hostToken":"');
  });

  it('refuses intents from sockets that are in no room, or in another room', async () => {
    const { host } = await secretLobby('Ana');
    const outsider = server.connect();
    const intent = { hostToken: host.hostToken, action: 'start' } as const;
    expect(await outsider.send('host:control', intent)).toMatchObject({ error: 'NOT_IN_ROOM' });
    await outsider.enter('room:create', {});
    expect(await outsider.send('host:control', intent)).toMatchObject({ error: 'NOT_HOST' });
  });
});

describe('bad input', () => {
  it('answers malformed payloads with an error and keeps working', async () => {
    const { host, players } = await secretLobby('Ana');
    const ana = players[0]!;
    const garbage: unknown[] = [null, 42, 'text', [], {}, { roundIndex: '0', text: 'x' }, { roundIndex: 0, text: {} }];
    for (const payload of garbage.slice(0, 4)) {
      expect(await ana.send('answer:submit', payload as never)).toMatchObject({ ok: false, error: 'BAD_REQUEST' });
    }
    for (const payload of garbage) {
      expect(await host.send('host:control', payload as never)).toMatchObject({ ok: false, error: 'BAD_REQUEST' });
    }
    expect(
      await host.send('host:settings', {
        hostToken: host.hostToken,
        packId: 'secret',
        questionCount: 7,
        secondsPerQuestion: 10,
      } as never),
    ).toMatchObject({ error: 'BAD_REQUEST' });
    // No acknowledgement callback at all must not crash the server either.
    host.socket.emit('host:control', { hostToken: 'x', action: 'start' } as never, undefined as never);
    expect((await host.control('start')).ok).toBe(true);
  });

  it('rate-limits joins and answers per socket', async () => {
    const { host, players, code } = await secretLobby('Ana');
    const attacker = server.connect();
    const joins = await Promise.all(
      Array.from({ length: 15 }, () => attacker.send('room:join', { code, nickname: 'x' })),
    );
    expect(joins.filter((reply) => !reply.ok && reply.error === 'RATE_LIMITED').length).toBeGreaterThanOrEqual(4);

    await host.control('start');
    await players[0]!.phase('question');
    const answers = await Promise.all(Array.from({ length: 10 }, (_, i) => players[0]!.answer(`guess ${i}`)));
    expect(answers.filter((reply) => reply.ok)).toHaveLength(1);
    expect(answers.filter((reply) => !reply.ok && reply.error === 'RATE_LIMITED').length).toBeGreaterThanOrEqual(4);
  });

  it('passes markup through as plain text for the client to escape', async () => {
    const { host } = await secretLobby('<img src=x>');
    expect(host.state?.players[0]?.nickname).toBe('<img src=x>');
  });
});

describe('pages hosted on another site', () => {
  it('lets only the allowed origins poll', async () => {
    const other = await startTestServer({ allowedOrigins: ['https://quiz.example.com'] });
    const allowedFor = async (url: string, origin: string) => {
      const response = await fetch(`${url}/socket.io/?EIO=4&transport=polling`, { headers: { origin } });
      return response.headers.get('access-control-allow-origin');
    };
    try {
      expect(await allowedFor(other.url, 'https://quiz.example.com')).toBe('https://quiz.example.com');
      expect(await allowedFor(other.url, 'https://evil.example.com')).toBeNull();
      expect(await allowedFor(server.url, 'https://quiz.example.com')).toBeNull();
    } finally {
      await other.close();
    }
  });
});
