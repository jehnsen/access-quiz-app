'use client';

import { useState } from 'react';
import { copyText } from '@/components/client/copy';
import { Button } from '@/components/ui/button';
import { HostSettings } from './host-settings';
import { PlayerChips } from './player-chips';
import type { ScreenProps } from './room';

function Invite({ code, empty }: { code: string; empty: boolean }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  // Long names take two rows, so every character stays readable.
  const columns = code.length > 10 ? Math.ceil(code.length / 2) : code.length;
  const copyLink = async () => setCopied(await copyText(`${window.location.origin}/room/${code}`));

  return (
    <div className="stage cut-28 p-5 sm:p-8">
      <p className="text-lg text-stage-muted">Join with this code</p>
      <p className="@container mt-3">
        <span className="sr-only">{[...code].join(' ')}</span>
        <span
          aria-hidden
          className="grid gap-1.5 sm:gap-3"
          style={{ gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))`, fontSize: `${60 / columns}cqw` }}
        >
          {[...code].map((character, i) => (
            <span
              key={i}
              className="grid aspect-[4/5] place-items-center cut-12 border border-stage-line bg-stage-deep font-display text-marigold"
            >
              {character}
            </span>
          ))}
        </span>
      </p>
      <div className="mt-5 flex flex-wrap items-center gap-3">
        {/* Inviting is the next step until somebody is here; then it is starting. */}
        <Button variant={empty ? 'primary' : 'quiet'} onClick={() => void copyLink()}>
          Copy invite link
        </Button>
        <p role="status" className="text-stage-muted">
          {copied === true && 'Link copied. Paste it in your chat.'}
          {copied === false && 'Copying is blocked here. Share the address of this page instead.'}
        </p>
      </div>
    </div>
  );
}

export function Lobby({ connection, snapshot }: ScreenProps) {
  const { code, players, you, settings, packs, hostName } = snapshot;
  const pack = packs.find(({ id }) => id === settings.packId);

  return (
    <main className="mx-auto grid w-full max-w-7xl gap-5 px-3 py-4 sm:px-6 sm:py-6 lg:grid-cols-[1.15fr_1fr]">
      <div className="space-y-6">
        <Invite code={code} empty={players.length === 0} />
        <section aria-labelledby="players-title">
          <h1 id="players-title" className="mb-3 font-display text-2xl">
            {players.length === 0 ? 'Nobody here yet' : `In the room: ${players.length}`}
          </h1>
          {players.length === 0 ? (
            <p className="text-lg text-muted">Share the link. Names appear here as people join.</p>
          ) : (
            <PlayerChips players={players} youId={you.id} />
          )}
        </section>
      </div>

      {you.isHost ? (
        <HostSettings connection={connection} snapshot={snapshot} />
      ) : (
        <section aria-labelledby="waiting-title" className="panel self-start p-5 sm:p-6">
          <h2 id="waiting-title" className="font-display text-2xl">
            You are in, {you.nickname}
          </h2>
          <p className="mt-1 text-lg text-muted">Waiting for {hostName === 'Host' ? 'the host' : hostName} to start.</p>
          <dl className="mt-5 divide-y divide-hairline border-t border-hairline text-lg">
            {[
              ['Pack', pack?.name],
              ['Questions', settings.questionCount],
              ['Time per question', `${settings.secondsPerQuestion} seconds`],
              ['Correct answer', '500 points, plus up to 500 for speed'],
              ['Three in a row', '100 extra for each one'],
            ].map(([term, value]) => (
              <div key={term} className="flex flex-wrap justify-between gap-x-6 py-2.5">
                <dt className="text-muted">{term}</dt>
                <dd className="font-bold">{value}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}
    </main>
  );
}
