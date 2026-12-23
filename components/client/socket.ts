import { io, type Socket } from 'socket.io-client';
import type { ClientToServerEvents, Failure, ReplyFor, ServerToClientEvents } from '@/types/events';
import type { ClientEvent, ClientPayload } from '@/types/payloads';

type ClientSocket = Socket<ServerToClientEvents, ClientToServerEvents>;

const REPLY_TIMEOUT_MS = 8_000;
const CONNECT_TIMEOUT_MS = 4_000;
const offline: Failure = {
  ok: false,
  error: 'INTERNAL',
  message: 'No connection to the server. Check your network and try again.',
};

let socket: ClientSocket | null = null;

/** One socket per tab. It survives the move from the home page into a room. */
export function getSocket(): ClientSocket {
  if (socket) return socket;
  // Empty means the server that sent this page. A host that only serves pages,
  // such as Vercel, needs the game server's address here when it builds.
  const created: ClientSocket = io(process.env.NEXT_PUBLIC_SOCKET_URL || undefined, {
    autoConnect: false,
    transports: ['websocket', 'polling'],
    timeout: CONNECT_TIMEOUT_MS,
    reconnectionDelayMax: 3_000,
  });
  // Some office proxies refuse WebSockets and others swallow them silently. After
  // any failed attempt, start with plain requests; Socket.IO still moves up to a
  // WebSocket by itself if one turns out to work.
  created.on('connect_error', () => {
    created.io.opts.transports = ['polling', 'websocket'];
  });
  socket = created;
  return created;
}

/** Sends an intent and waits for the server's reply. Never rejects. */
export async function send<E extends ClientEvent>(event: E, payload: ClientPayload<E>): Promise<ReplyFor<E>> {
  const active = getSocket();
  // Socket.IO would queue this and replay it after reconnecting, before the
  // session is restored. Failing now is clearer than failing then.
  if (!active.connected) return offline;
  try {
    const request = active.timeout(REPLY_TIMEOUT_MS) as unknown as {
      emitWithAck(event: string, payload: unknown): Promise<ReplyFor<E>>;
    };
    return await request.emitWithAck(event, payload);
  } catch {
    return offline;
  }
}

/** Resolves once connected, or false if the server cannot be reached in time. */
export function connect(): Promise<boolean> {
  const active = getSocket();
  if (active.connected) return Promise.resolve(true);
  return new Promise((resolve) => {
    const finish = (connected: boolean) => {
      clearTimeout(timer);
      active.off('connect', onConnect);
      resolve(connected);
    };
    const onConnect = () => finish(true);
    const timer = setTimeout(() => finish(false), REPLY_TIMEOUT_MS);
    active.on('connect', onConnect);
    active.connect();
  });
}
