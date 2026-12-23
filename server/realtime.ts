import type { Server as HttpServer } from 'node:http';
import { Server, type Socket } from 'socket.io';
import type { QuestionPack } from '../lib/game/types';
import type { ClientToServerEvents, ReplyFor, ServerToClientEvents } from '../types/events';
import { payloadSchemas, type ClientEvent, type ParsedPayload } from '../types/payloads';
import { fail, GameService, type GameServiceOptions, type Notifier } from './game-service';
import { deleteProfile, leaderboardView, profileView, recoverProfile } from './profile-views';
import { RateLimiter } from './rate-limit';
import { InMemoryRoomStore, type RoomStore } from './room-store';

interface SocketData {
  room?: { code: string; participantId: string };
}

type RealtimeServer = Server<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;
type RealtimeSocket = Socket<ClientToServerEvents, ServerToClientEvents, Record<string, never>, SocketData>;

export interface RealtimeOptions extends Omit<GameServiceOptions, 'store' | 'notifier'> {
  packs: readonly QuestionPack[];
  store?: RoomStore;
  sweepIntervalMs?: number;
  /** Other sites whose pages may use this server, when it does not serve them itself. */
  allowedOrigins?: string[];
}

export interface Realtime {
  io: RealtimeServer;
  service: GameService;
  close(): Promise<void>;
}

type Limit = 'enter' | 'submit' | 'host' | 'upload' | 'read';

const LIMIT_FOR_EVENT: Record<ClientEvent, Limit> = {
  'room:create': 'enter',
  'room:peek': 'enter',
  'room:join': 'enter',
  'room:leave': 'enter',
  'session:resume': 'enter',
  'host:settings': 'host',
  'host:play': 'host',
  'host:control': 'host',
  'host:overrule': 'host',
  'host:pack': 'upload',
  'profile:get': 'read',
  'profile:recover': 'enter',
  'profile:delete': 'enter',
  'leaderboard:get': 'read',
  'answer:submit': 'submit',
};

const roomChannel = (code: string) => `room:${code}`;
const personChannel = (code: string, participantId: string) => `person:${code}:${participantId}`;

export function attachRealtime(httpServer: HttpServer, options: RealtimeOptions): Realtime {
  const { store = new InMemoryRoomStore(), sweepIntervalMs = 60_000, allowedOrigins = [], ...serviceOptions } = options;
  const io: RealtimeServer = new Server(httpServer, {
    serveClient: false,
    // Browsers check this for polling only; they open WebSockets to any site.
    cors: { origin: allowedOrigins },
    // Notice a dropped connection within about 20 seconds.
    pingInterval: 10_000,
    pingTimeout: 10_000,
  });

  const notifier: Notifier = {
    bind(connectionId, code, participantId) {
      const socket = io.sockets.sockets.get(connectionId);
      if (!socket) {
        // It dropped while its request was queued; without this the player
        // would look connected forever.
        void service.disconnect(code, participantId, connectionId);
        return;
      }
      socket.data.room = { code, participantId };
      void socket.join([roomChannel(code), personChannel(code, participantId)]);
    },
    state: (code, participantId, snapshot) => io.to(personChannel(code, participantId)).emit('room:state', snapshot),
    progress: (code, progress) => io.to(roomChannel(code)).emit('round:progress', progress),
    hostGranted: (code, participantId, hostToken) =>
      io.to(personChannel(code, participantId)).emit('host:granted', { hostToken }),
    closed(code) {
      io.to(roomChannel(code)).emit('room:closed');
      io.in(roomChannel(code)).socketsLeave(roomChannel(code));
    },
  };
  const service = new GameService({ ...serviceOptions, store, notifier });

  /** Stops a socket from hearing about its room, and says which room that was. */
  async function detach(socket: RealtimeSocket): Promise<SocketData['room']> {
    const current = socket.data.room;
    if (!current) return undefined;
    delete socket.data.room;
    await socket.leave(roomChannel(current.code));
    await socket.leave(personChannel(current.code, current.participantId));
    return current;
  }

  /** A socket is in one room at a time; entering another leaves the first. */
  async function leaveOtherRoom(socket: RealtimeSocket, nextCode: string | null): Promise<void> {
    if (socket.data.room?.code === nextCode) return;
    const left = await detach(socket);
    if (left) await service.disconnect(left.code, left.participantId, socket.id);
  }

  io.on('connection', (socket) => {
    const openedAt = Date.now();
    const limits: Record<Limit, RateLimiter> = {
      enter: new RateLimiter(10, 0.5, openedAt),
      submit: new RateLimiter(5, 2, openedAt),
      host: new RateLimiter(20, 5, openedAt),
      upload: new RateLimiter(5, 0.2, openedAt),
      read: new RateLimiter(10, 1, openedAt),
    };

    /** Rate limit, validate, run, reply. No handler sees an unparsed payload. */
    function handle<E extends ClientEvent>(
      event: E,
      run: (payload: ParsedPayload<E>, receivedAt: number) => Promise<ReplyFor<E>>,
    ): void {
      const listener = async (raw: unknown, acknowledge: unknown): Promise<void> => {
        const receivedAt = Date.now();
        const reply = (result: ReplyFor<E>) => {
          if (typeof acknowledge === 'function') acknowledge(result);
        };
        if (!limits[LIMIT_FOR_EVENT[event]].allow(receivedAt)) return reply(fail('RATE_LIMITED'));
        const parsed = payloadSchemas[event].safeParse(raw);
        if (!parsed.success) return reply(fail('BAD_REQUEST', parsed.error.issues[0]?.message));
        try {
          reply(await run(parsed.data as ParsedPayload<E>, receivedAt));
        } catch (error) {
          console.error(`Unexpected error in ${event}:`, error);
          reply(fail('INTERNAL'));
        }
      };
      // The payload is untrusted, so it is `unknown` here rather than the client's type.
      (socket as unknown as { on(event: string, listener: (raw: unknown, ack: unknown) => void): void }).on(
        event,
        (raw, ack) => void listener(raw, ack),
      );
    }

    /** Runs an intent for the room this socket is in. */
    function inRoom<T>(run: (code: string, participantId: string) => Promise<T>) {
      const room = socket.data.room;
      return room ? run(room.code, room.participantId) : Promise.resolve(fail('NOT_IN_ROOM'));
    }

    handle('room:create', async ({ code }) => {
      await leaveOtherRoom(socket, null);
      return service.createRoom(socket.id, code);
    });
    handle('room:peek', ({ code }) => service.peek(code));
    handle('room:join', async ({ code, nickname, profileKey }) => {
      await leaveOtherRoom(socket, code);
      return service.join(code, nickname, socket.id, profileKey);
    });
    handle('room:leave', async () => {
      const left = await detach(socket);
      return left ? service.leave(left.code, left.participantId, socket.id) : fail('NOT_IN_ROOM');
    });
    handle('session:resume', async ({ code, sessionToken, takeOver }) => {
      await leaveOtherRoom(socket, code);
      return service.resume(code, sessionToken, takeOver, socket.id);
    });

    handle('host:settings', (payload) => inRoom((code) => service.updateSettings(code, payload)));
    handle('host:play', (payload) => inRoom((code) => service.setHostPlays(code, payload)));
    handle('host:pack', (payload) => inRoom((code) => service.uploadPack(code, payload)));
    handle('host:control', ({ hostToken, action }) => inRoom((code) => service.control(code, hostToken, action)));
    handle('host:overrule', (payload) => inRoom((code) => service.overrule(code, payload)));
    const { profiles } = service;
    handle('profile:get', async ({ key }) => profileView(profiles, key, Date.now()));
    handle('profile:recover', async ({ code }) => recoverProfile(profiles, code));
    handle('profile:delete', async ({ key }) => deleteProfile(profiles, key));
    handle('leaderboard:get', async ({ season, keys }) => ({
      ok: true,
      data: leaderboardView(profiles, season, keys, Date.now()),
    }));

    handle('answer:submit', (payload, receivedAt) =>
      inRoom((code, participantId) => service.submit(code, participantId, payload, receivedAt)),
    );

    socket.on('disconnect', () => {
      const room = socket.data.room;
      if (room) void service.disconnect(room.code, room.participantId, socket.id);
    });
  });

  const sweeper = setInterval(() => void service.sweep(), sweepIntervalMs);
  sweeper.unref();

  return {
    io,
    service,
    async close() {
      clearInterval(sweeper);
      service.stop();
      await io.close();
    },
  };
}
