import type { Credentials, Reply, RoomPreview, RoomSnapshot } from '@/types/events';
import type { ClientPayload } from '@/types/payloads';
import { profileKeyFor, rememberProfile } from './profiles';
import { clearSession, loadSession, saveSession } from './session';
import { getSocket, send } from './socket';

export type RoomView =
  | { name: 'loading' }
  | { name: 'notFound' }
  | { name: 'closed' }
  /** `resumable`: another window of this browser is already in the room. */
  | { name: 'join'; preview: RoomPreview; resumable: boolean }
  /** `receivedAt` is on the performance.now() clock, for the countdown. */
  | { name: 'room'; snapshot: RoomSnapshot; receivedAt: number };

export interface RoomConnectionState {
  view: RoomView;
  online: boolean;
  /** The host left and this player has taken over. */
  promoted: boolean;
}

type HostIntent = 'host:settings' | 'host:play' | 'host:pack' | 'host:control' | 'host:overrule';
type WithoutToken<T> = T extends unknown ? Omit<T, 'hostToken'> : never;

const RETRY_MS = 2_500;

/**
 * Keeps one room in sync with the server and exposes it as an external store.
 * It never decides anything about the game: it renders what the server says and
 * sends intents.
 */
export class RoomConnection {
  private state: RoomConnectionState = { view: { name: 'loading' }, online: true, promoted: false };
  private readonly listeners = new Set<() => void>();
  private hostToken: string | null = null;
  private retry: ReturnType<typeof setTimeout> | undefined;
  private active = false;

  constructor(private readonly code: string) {}

  readonly subscribe = (listener: () => void): (() => void) => {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  };

  readonly getState = (): RoomConnectionState => this.state;

  start(): void {
    this.active = true;
    const socket = getSocket();
    socket.on('connect', this.onConnect);
    socket.on('disconnect', this.onDisconnect);
    socket.on('room:state', this.onState);
    socket.on('round:progress', this.onProgress);
    socket.on('host:granted', this.onHostGranted);
    socket.on('room:closed', this.onClosed);
    if (socket.connected) this.onConnect();
    else socket.connect();
  }

  stop(): void {
    this.active = false;
    clearTimeout(this.retry);
    const socket = getSocket();
    socket.off('connect', this.onConnect);
    socket.off('disconnect', this.onDisconnect);
    socket.off('room:state', this.onState);
    socket.off('round:progress', this.onProgress);
    socket.off('host:granted', this.onHostGranted);
    socket.off('room:closed', this.onClosed);
    socket.disconnect();
  }

  // --- Intents -------------------------------------------------------------

  async join(nickname: string): Promise<Reply<Credentials>> {
    const profileKey = profileKeyFor(nickname);
    const reply = await send('room:join', { code: this.code, nickname, ...(profileKey && { profileKey }) });
    if (reply.ok) this.remember(reply.data);
    else if (reply.error === 'ROOM_NOT_FOUND') this.update({ view: { name: 'notFound' } });
    return reply;
  }

  /** Continue as the player that is open in another window. */
  async continueSession(): Promise<Reply<Credentials>> {
    const session = loadSession(this.code);
    const reply = await send('session:resume', {
      code: this.code,
      sessionToken: session?.sessionToken ?? 'none',
      takeOver: true,
    });
    if (reply.ok) this.remember(reply.data);
    return reply;
  }

  /**
   * The saved session stays: after leaving a running game, the same link brings
   * the player back with their score. If the server has let go of them, the next
   * visit finds that out and asks for a nickname.
   */
  leave(): Promise<Reply<null>> {
    return send('room:leave', {});
  }

  answer(roundIndex: number, text: string) {
    return send('answer:submit', { roundIndex, text });
  }

  host<E extends HostIntent>(event: E, payload: WithoutToken<ClientPayload<E>>) {
    return send(event, { ...payload, hostToken: this.hostToken ?? 'none' } as unknown as ClientPayload<E>);
  }

  /** The host joins the game under a name, as their saved player. */
  async hostPlays(nickname: string) {
    const profileKey = profileKeyFor(nickname);
    const reply = await this.host('host:play', { plays: true, nickname, ...(profileKey && { profileKey }) });
    if (reply.ok && reply.data) rememberProfile(reply.data);
    return reply;
  }

  dismissPromotion(): void {
    this.update({ promoted: false });
  }

  // --- Server events -------------------------------------------------------

  private readonly onConnect = (): void => {
    this.update({ online: true });
    void this.enter();
  };

  private readonly onDisconnect = (): void => this.update({ online: false });

  private readonly onState = (snapshot: RoomSnapshot): void => {
    if (snapshot.code !== this.code) return;
    this.update({ view: { name: 'room', snapshot, receivedAt: performance.now() } });
  };

  private readonly onProgress = ({ roundIndex, answeredIds }: { roundIndex: number; answeredIds: string[] }): void => {
    const { view } = this.state;
    if (view.name !== 'room' || view.snapshot.round?.index !== roundIndex) return;
    const round = { ...view.snapshot.round, answeredIds };
    this.update({ view: { ...view, snapshot: { ...view.snapshot, round } } });
  };

  private readonly onHostGranted = ({ hostToken }: { hostToken: string }): void => {
    const session = loadSession(this.code);
    if (session) this.remember({ code: this.code, sessionToken: session.sessionToken, hostToken, profile: null });
    this.update({ promoted: true });
  };

  private readonly onClosed = (): void => {
    clearSession(this.code);
    this.update({ view: { name: 'closed' } });
  };

  // --- Entering ------------------------------------------------------------

  /** Runs on every (re)connect: restore the saved player, or offer to join. */
  private async enter(): Promise<void> {
    const session = loadSession(this.code);
    let resumable = false;
    if (session) {
      const reply = await send('session:resume', {
        code: this.code,
        sessionToken: session.sessionToken,
        takeOver: session.fromThisTab,
      });
      if (!this.active) return;
      if (reply.ok) return this.remember(reply.data);
      if (reply.error === 'SESSION_IN_USE') resumable = true;
      else if (reply.error === 'SESSION_UNKNOWN' || reply.error === 'ROOM_NOT_FOUND') clearSession(this.code);
      else return this.retryLater();
    }

    const preview = await send('room:peek', { code: this.code });
    if (!this.active) return;
    if (preview.ok) this.update({ view: { name: 'join', preview: preview.data, resumable } });
    else if (preview.error === 'ROOM_NOT_FOUND' || preview.error === 'BAD_REQUEST') {
      this.update({ view: { name: 'notFound' } });
    } else this.retryLater();
  }

  private retryLater(): void {
    clearTimeout(this.retry);
    this.retry = setTimeout(() => {
      if (this.active && getSocket().connected) void this.enter();
    }, RETRY_MS);
  }

  private remember(credentials: Credentials): void {
    this.hostToken = credentials.hostToken;
    saveSession(credentials);
    if (credentials.profile) rememberProfile(credentials.profile);
  }

  private update(change: Partial<RoomConnectionState>): void {
    this.state = { ...this.state, ...change };
    for (const listener of this.listeners) listener();
  }
}
