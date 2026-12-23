import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { io, type Socket } from 'socket.io-client';
import type { QuestionPack } from '../../lib/game/types';
import { attachRealtime, type RealtimeOptions } from '../../server/realtime';
import type { ClientToServerEvents, Credentials, ReplyFor, RoomSnapshot, ServerToClientEvents } from '../../types/events';
import type { ClientEvent, ClientPayload } from '../../types/payloads';
import { makeQuestion } from '../unit/helpers';

export const testPack: QuestionPack = {
  id: 'test',
  name: 'Test pack',
  description: 'For tests.',
  questions: Array.from({ length: 6 }, (_, i) => makeQuestion(String(i))),
};

/** "Question 3?" is answered by "answer 3". */
export const rightAnswer = (snapshot: RoomSnapshot): string =>
  `answer ${/\d+/.exec(snapshot.round?.question?.text ?? '')?.[0]}`;

export class TestClient {
  readonly socket: Socket<ServerToClientEvents, ClientToServerEvents>;
  /** Every raw packet the server sent, exactly as it crossed the wire. */
  readonly received: string[] = [];
  state: RoomSnapshot | null = null;
  credentials: Credentials | null = null;
  closed = false;
  private readonly watchers = new Set<() => void>();

  constructor(url: string) {
    this.socket = io(url, { transports: ['websocket'], forceNew: true, reconnection: false });
    this.socket.io.on('open', () => {
      this.socket.io.engine.on('packet', (packet: { data?: unknown }) => {
        if (packet.data !== undefined) this.received.push(String(packet.data));
      });
    });
    this.socket.on('room:state', (snapshot) => {
      this.state = snapshot;
      this.changed();
    });
    this.socket.on('round:progress', ({ roundIndex, answeredIds }) => {
      if (this.state?.round?.index === roundIndex) this.state.round.answeredIds = answeredIds;
      this.changed();
    });
    this.socket.on('host:granted', ({ hostToken }) => {
      if (this.credentials) this.credentials.hostToken = hostToken;
      this.changed();
    });
    this.socket.on('room:closed', () => {
      this.closed = true;
      this.changed();
    });
  }

  private changed(): void {
    for (const check of this.watchers) check();
  }

  send<E extends ClientEvent>(event: E, payload: ClientPayload<E>): Promise<ReplyFor<E>> {
    return new Promise((resolve) => {
      (this.socket.emit as (event: string, payload: unknown, reply: (value: ReplyFor<E>) => void) => void).call(
        this.socket,
        event,
        payload,
        resolve,
      );
    });
  }

  async enter(event: 'room:create' | 'room:join' | 'session:resume', payload: object): Promise<Credentials> {
    const reply = (await this.send(event, payload as never)) as ReplyFor<'room:join'>;
    if (!reply.ok) throw new Error(`${event} failed: ${reply.error}`);
    this.credentials = reply.data;
    return reply.data;
  }

  get hostToken(): string {
    return this.credentials?.hostToken ?? 'not-a-host';
  }

  control(action: ClientPayload<'host:control'>['action']) {
    return this.send('host:control', { hostToken: this.hostToken, action });
  }

  answer(text: string) {
    return this.send('answer:submit', { roundIndex: this.state?.round?.index ?? 0, text });
  }

  /** Resolves with the first snapshot that matches, including the current one. */
  until(matches: (snapshot: RoomSnapshot) => boolean, label = matches.toString()): Promise<RoomSnapshot> {
    return new Promise((resolve, reject) => {
      const check = () => {
        if (!this.state || !matches(this.state)) return;
        clearTimeout(timer);
        this.watchers.delete(check);
        resolve(this.state);
      };
      const timer = setTimeout(() => {
        this.watchers.delete(check);
        reject(new Error(`Timed out waiting for ${label}; phase is ${this.state?.phase}`));
      }, 5_000);
      this.watchers.add(check);
      check();
    });
  }

  phase(phase: RoomSnapshot['phase'], roundIndex?: number): Promise<RoomSnapshot> {
    return this.until(
      (snapshot) => snapshot.phase === phase && (roundIndex === undefined || snapshot.round?.index === roundIndex),
      `${phase} of round ${roundIndex ?? 'any'}`,
    );
  }
}

export async function startTestServer(options: Partial<RealtimeOptions> = {}) {
  const httpServer = createServer();
  const realtime = attachRealtime(httpServer, {
    packs: [testPack],
    timings: { countdownMs: 60, lockedMs: 60, revealMs: 10_000, leaderboardMs: 10_000 },
    ...options,
  });
  await new Promise<void>((resolve) => httpServer.listen(0, '127.0.0.1', resolve));
  const url = `http://127.0.0.1:${(httpServer.address() as AddressInfo).port}`;
  const clients: TestClient[] = [];

  const connect = (): TestClient => {
    const client = new TestClient(url);
    clients.push(client);
    return client;
  };

  return {
    realtime,
    url,
    connect,
    /** A lobby with a host and the named players, set to five questions. */
    async lobby(...nicknames: string[]) {
      const host = connect();
      const { code, hostToken } = await host.enter('room:create', {});
      await host.send('host:settings', {
        hostToken: hostToken!,
        packId: 'test',
        questionCount: 5,
        secondsPerQuestion: 10,
      });
      const players: TestClient[] = [];
      for (const nickname of nicknames) {
        const player = connect();
        await player.enter('room:join', { code, nickname });
        players.push(player);
      }
      return { host, players, code };
    },
    async close() {
      for (const client of clients) client.socket.disconnect();
      await realtime.close();
    },
  };
}
