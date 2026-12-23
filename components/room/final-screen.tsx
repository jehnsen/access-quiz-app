'use client';

import { useState } from 'react';
import { copyText } from '@/components/client/copy';
import { Button } from '@/components/ui/button';
import { Podium } from '@/components/ui/podium';
import { formatResults } from '@/lib/game/results';
import { Awards } from './awards';
import { LeaveRoom } from './leave-room';
import { MatchReport } from './match-report';
import { ReviewAnswers } from './review-answers';
import type { ScreenProps } from './room';
import { StandingsList } from './standings-list';
import { StudyList } from './study-list';

export function FinalScreen({ connection, snapshot }: ScreenProps) {
  const { standings, awards, you, review, recap, countedRounds, settings, packs, hostName } = snapshot;
  const [copied, setCopied] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const results = formatResults({
    packName: packs.find(({ id }) => id === settings.packId)?.name ?? 'Quiz',
    questionCount: countedRounds,
    standings,
    awards,
  });
  const winners = standings.filter(({ rank, score }) => rank === 1 && score > 0).map(({ nickname }) => nickname);
  const title =
    winners.length === 0 ? 'Game over' : winners.length === 1 ? `${winners[0]} wins!` : `${winners.join(' and ')} tie!`;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-6 px-3 py-4 sm:space-y-8 sm:px-6 sm:py-6">
      <section className="stage overflow-hidden cut-12 px-4 pt-7 sm:cut-28 sm:px-8 sm:pt-10">
        <h1 className="text-center font-display text-[clamp(2.25rem,8vw,5.5rem)] leading-tight text-marigold">{title}</h1>
        {winners.length > 0 ? (
          <Podium
            places={standings.map(({ playerId, nickname, rank, score }) => ({
              id: playerId,
              name: nickname,
              rank,
              detail: score.toLocaleString('en-US'),
            }))}
          />
        ) : (
          <p className="pt-3 pb-8 text-center text-xl text-stage-muted">
            {countedRounds === 0 ? 'No question was finished, so there are no scores.' : 'Nobody scored this time.'}
          </p>
        )}
      </section>

      <div className="flex flex-wrap items-center gap-3">
        {you.isHost && (
          <Button
            onClick={() =>
              void connection
                .host('host:control', { action: 'playAgain' })
                .then((reply) => setError(reply.ok ? null : reply.message))
            }
          >
            Play again
          </Button>
        )}
        <Button variant="quiet" onClick={() => void copyText(results).then(setCopied)}>
          Copy results
        </Button>
        <LeaveRoom connection={connection} snapshot={snapshot} />
        <p role="status" className="text-muted">
          {copied === true && 'Copied. Paste it into Teams.'}
          {copied === null && !you.isHost && `Waiting for ${hostName === 'Host' ? 'the host' : hostName} to start another game.`}
        </p>
        {error && (
          <p role="alert" className="font-semibold text-bad">
            {error}
          </p>
        )}
      </div>
      {copied === false && (
        <div>
          <label htmlFor="results-text" className="mb-1.5 block font-bold">
            Copying is blocked here. Select this text instead.
          </label>
          <textarea
            id="results-text"
            readOnly
            rows={8}
            value={results}
            onFocus={(event) => event.target.select()}
            className="w-full rounded-md border border-line bg-field p-3"
          />
        </div>
      )}

      <Awards awards={awards} youId={you.id} />
      <MatchReport snapshot={snapshot} />
      {recap && <StudyList recap={recap} />}

      {standings.length > 0 && (
        <section aria-labelledby="ranking-title">
          <h2 id="ranking-title" className="mb-3 font-display text-2xl">
            Full ranking
          </h2>
          <StandingsList standings={standings} youId={you.id} />
        </section>
      )}
      {review && <ReviewAnswers review={review} youId={you.id} connection={connection} />}
    </main>
  );
}
