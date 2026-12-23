'use client';

import { useEffect, useState, useSyncExternalStore } from 'react';
import { RoomConnection } from '@/components/client/room-connection';
import { CodeForm } from '@/components/code-form';
import { Button, ButtonLink } from '@/components/ui/button';
import { StatusScreen } from '@/components/ui/status-screen';
import { TopBar } from '@/components/ui/top-bar';
import type { RoomSnapshot } from '@/types/events';
import { Announcer } from './announcer';
import { FinalScreen } from './final-screen';
import { HostBar } from './host-bar';
import { JoinScreen } from './join-screen';
import { LeaderboardScreen } from './leaderboard-screen';
import { LeaveRoom } from './leave-room';
import { Lobby } from './lobby';
import { RevealScreen } from './reveal-screen';
import { RoundScreen } from './round-screen';
import { usePhaseSounds } from './use-phase-sounds';

export interface ScreenProps {
  connection: RoomConnection;
  snapshot: RoomSnapshot;
  receivedAt: number;
  online: boolean;
}

function Screen(props: ScreenProps) {
  switch (props.snapshot.phase) {
    case 'lobby':
      return <Lobby {...props} />;
    case 'countdown':
    case 'question':
    case 'locked':
      return <RoundScreen {...props} />;
    case 'reveal':
      return <RevealScreen {...props} />;
    case 'leaderboard':
      return <LeaderboardScreen {...props} />;
    case 'finished':
      return <FinalScreen {...props} />;
  }
}

function Banner({ children }: { children: React.ReactNode }) {
  return (
    <div role="status" className="border-b border-marigold-line bg-fill px-4 py-2.5 text-center font-bold text-ink">
      {children}
    </div>
  );
}

function InRoom(props: ScreenProps & { promoted: boolean }) {
  const { connection, snapshot, promoted } = props;
  usePhaseSounds(snapshot);
  const { you, hostConnected, hostName, phase } = snapshot;

  if (!you.isPlayer && !you.isHost) {
    return (
      <JoinScreen
        connection={connection}
        title="You are no longer the host"
        text={`You were away for a minute, so ${hostName} took over. You can still join as a player.`}
      />
    );
  }
  return (
    <>
      {promoted && you.isHost && (
        <Banner>
          The host left, so you are the host now.{' '}
          <button type="button" className="underline underline-offset-4" onClick={() => connection.dismissPromotion()}>
            Got it
          </button>
        </Banner>
      )}
      {!hostConnected && !you.isHost && (
        <Banner>The host is offline. If they are not back within a minute, a player takes over.</Banner>
      )}
      <Announcer snapshot={snapshot} />
      <Screen {...props} />
      {you.isHost && phase !== 'lobby' && phase !== 'finished' && <HostBar connection={connection} snapshot={snapshot} />}
    </>
  );
}

export function Room({ code }: { code: string }) {
  const [connection] = useState(() => new RoomConnection(code));
  const { view, online, promoted } = useSyncExternalStore(
    connection.subscribe,
    connection.getState,
    connection.getState,
  );

  useEffect(() => {
    connection.start();
    return () => connection.stop();
  }, [connection]);

  return (
    <div className="flex min-h-dvh flex-col">
      <TopBar nav={view.name !== 'room' && view.name !== 'loading'}>
        {view.name === 'room' && (
          <>
            <span className="mr-2 truncate text-muted">
              Room <strong className="font-display tracking-widest text-ink">{code}</strong>
            </span>
            <LeaveRoom connection={connection} snapshot={view.snapshot} short />
          </>
        )}
      </TopBar>
      {!online && <Banner>Connection lost. Reconnecting. Your score is safe.</Banner>}
      {view.name === 'loading' && <StatusScreen busy title="Finding your room" text={`Connecting to ${code}…`} />}
      {view.name === 'notFound' && (
        <StatusScreen title="No such room" text={`There is no open room with the code ${code}. Check the code, or ask the host for a new link.`}>
          <CodeForm />
          <ButtonLink href="/">Create a new room</ButtonLink>
        </StatusScreen>
      )}
      {view.name === 'closed' && (
        <StatusScreen title="This room has closed" text="Rooms close after 30 minutes without any activity.">
          <ButtonLink href="/">Create a new room</ButtonLink>
        </StatusScreen>
      )}
      {view.name === 'join' && (
        <JoinScreen connection={connection} {...joinCopy(code, view.preview)}>
          {view.resumable && (
            <Button variant="quiet" onClick={() => void connection.continueSession()}>
              Continue as the player in my other window
            </Button>
          )}
        </JoinScreen>
      )}
      {view.name === 'room' && (
        <InRoom
          connection={connection}
          snapshot={view.snapshot}
          receivedAt={view.receivedAt}
          online={online}
          promoted={promoted}
        />
      )}
    </div>
  );
}

function joinCopy(code: string, preview: { questionNumber: number | null; questionCount: number; playerCount: number }) {
  if (preview.questionNumber !== null) {
    return {
      title: 'This game has already started',
      text: `They are on question ${preview.questionNumber} of ${preview.questionCount}. Join now and you play from the next question.`,
    };
  }
  const others = preview.playerCount === 1 ? '1 player is' : `${preview.playerCount} players are`;
  return {
    title: `Join room ${code}`,
    text: preview.playerCount === 0 ? 'You are the first one here.' : `${others} already in.`,
  };
}
