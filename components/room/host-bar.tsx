'use client';

import { useState } from 'react';
import type { RoomConnection } from '@/components/client/room-connection';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import type { RoomSnapshot } from '@/types/events';
import type { HostAction } from '@/types/payloads';

function nextLabel({ phase, round }: RoomSnapshot): string {
  if (phase === 'leaderboard') return 'Next question';
  return round && round.index + 1 >= round.total ? 'Show results' : 'Show leaderboard';
}

export function HostBar({ connection, snapshot }: { connection: RoomConnection; snapshot: RoomSnapshot }) {
  const { phase, paused } = snapshot;
  const [error, setError] = useState<string | null>(null);
  const [ending, setEnding] = useState(false);

  const run = async (action: HostAction) => {
    const reply = await connection.host('host:control', { action });
    setError(reply.ok ? null : reply.message);
  };
  const betweenQuestions = phase === 'reveal' || phase === 'leaderboard';

  return (
    // Not sticky on phones: there it would cover the answer box.
    <aside aria-label="Host controls" className="border-t border-hairline bg-surface sm:sticky sm:bottom-0">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-2 px-3 py-3 sm:gap-3 sm:px-6">
        <Button variant="quiet" onClick={() => void run(paused ? 'resume' : 'pause')}>
          {paused ? 'Resume' : 'Pause'}
        </Button>
        {!betweenQuestions && (
          <Button variant="quiet" disabled={phase !== 'question'} onClick={() => void run('skip')}>
            Skip question
          </Button>
        )}
        <Button variant="quiet" onClick={() => setEnding(true)}>
          End game
        </Button>
        {error && (
          <p role="alert" className="font-semibold text-bad">
            {error}
          </p>
        )}
        {betweenQuestions && (
          <Button className="ml-auto max-sm:w-full" onClick={() => void run('next')}>
            {nextLabel(snapshot)}
          </Button>
        )}
      </div>
      {ending && (
        <Dialog title="End the game now?" onClose={() => setEnding(false)}>
          <p className="text-lg">Everyone goes to the final results. A question that is still open will not count.</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button variant="quiet" onClick={() => setEnding(false)}>
              Keep playing
            </Button>
            <Button variant="danger" onClick={() => void run('end')}>
              End game
            </Button>
          </div>
        </Dialog>
      )}
    </aside>
  );
}
