'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import type { RoomConnection } from '@/components/client/room-connection';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { Icon } from '@/components/ui/icon';
import type { RoomSnapshot } from '@/types/events';

const MAX_WAIT_MS = 2_000;

/** What leaving costs right now, or null if it costs nothing and needs no question. */
function consequence({ phase, players, you }: RoomSnapshot): string | null {
  if (you.isHost) {
    const successor = players.some(({ id, connected }) => connected && id !== you.id);
    return successor
      ? 'Another player becomes the host, and everyone else stays in the room.'
      : 'Nobody else is here to take over, so the room closes.';
  }
  if (!you.isPlayer || phase === 'lobby' || phase === 'finished') return null;
  return 'The game goes on without you, and you only earn XP if you are here at the end. To come back with your score, open the same link in this browser.';
}

interface LeaveRoomProps {
  connection: RoomConnection;
  snapshot: RoomSnapshot;
  /** For the top bar: a smaller button that says "Leave" on phones. */
  short?: boolean;
}

export function LeaveRoom({ connection, snapshot, short = false }: LeaveRoomProps) {
  const router = useRouter();
  const [asking, setAsking] = useState(false);
  const [leaving, setLeaving] = useState(false);
  const cost = consequence(snapshot);

  const leave = async () => {
    setLeaving(true);
    try {
      await Promise.race([connection.leave(), new Promise((resolve) => setTimeout(resolve, MAX_WAIT_MS))]);
    } finally {
      // Never trap anybody here. Without an answer, the server sees a lost connection instead.
      router.push('/');
    }
  };

  return (
    <>
      <Button
        variant="quiet"
        className={short ? 'mr-1 min-h-10! shrink-0 px-3 max-sm:px-2.5' : ''}
        disabled={leaving}
        onClick={() => (cost ? setAsking(true) : void leave())}
      >
        <Icon name="leave" className="size-5" />
        <span>
          Leave<span className={short ? 'max-sm:sr-only' : ''}> room</span>
        </span>
      </Button>
      {/* Stays open if the game ends meanwhile, so it never closes and reopens by itself. */}
      {asking && (
        <Dialog title="Leave this room?" onClose={() => setAsking(false)}>
          <p className="text-lg">{cost ?? 'You can join again with the same link.'}</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button variant="quiet" onClick={() => setAsking(false)}>
              Stay
            </Button>
            <Button variant="danger" disabled={leaving} onClick={() => void leave()}>
              {leaving ? 'Leaving…' : 'Leave room'}
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
