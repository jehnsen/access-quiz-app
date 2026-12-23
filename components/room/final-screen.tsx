'use client';

import { useState } from 'react';
import { copyText } from '@/components/client/copy';
import { Button } from '@/components/ui/button';
import { formatResults, formatSeconds } from '@/lib/game/results';
import type { StandingView } from '@/types/events';
import { ReviewAnswers } from './review-answers';
import type { ScreenProps } from './room';
import { StandingsList } from './standings-list';

/** Second place stands left of first, third stands right, as on a real podium. */
const STEPS = [
  { order: 'order-2', height: 'h-36 sm:h-56', color: 'bg-marigold text-on-marigold', delay: 500 },
  { order: 'order-1', height: 'h-24 sm:h-40', color: 'bg-stage-ink text-on-marigold', delay: 250 },
  { order: 'order-3', height: 'h-16 sm:h-28', color: 'bg-stage-muted text-on-marigold', delay: 0 },
] as const;

function Podium({ standings }: { standings: StandingView[] }) {
  return (
    <ol className="mx-auto mt-8 flex max-w-3xl items-end gap-2 sm:gap-4" aria-label="Podium">
      {standings.slice(0, 3).map(({ playerId, nickname, rank, score }, i) => {
        const step = STEPS[i]!;
        return (
          <li key={playerId} className={`min-w-0 flex-1 text-center ${step.order}`}>
            <p className="font-extrabold sm:text-2xl">{nickname}</p>
            <p className="mb-2 tabular-nums text-stage-muted sm:text-xl">{score.toLocaleString('en-US')}</p>
            <div
              className={`grid origin-bottom animate-rise place-items-center rounded-t-lg font-display text-4xl sm:text-6xl ${step.height} ${step.color}`}
              style={{ animationDelay: `${step.delay}ms` }}
            >
              <span className="sr-only">Place </span>
              {rank}
            </div>
          </li>
        );
      })}
    </ol>
  );
}

export function FinalScreen({ connection, snapshot }: ScreenProps) {
  const { standings, fastest, you, review, countedRounds, settings, packs, hostName } = snapshot;
  const [copied, setCopied] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);

  const results = formatResults({
    packName: packs.find(({ id }) => id === settings.packId)?.name ?? 'Quiz',
    questionCount: countedRounds,
    standings,
    fastest,
  });
  const winners = standings.filter(({ rank, score }) => rank === 1 && score > 0).map(({ nickname }) => nickname);
  const title =
    winners.length === 0 ? 'Game over' : winners.length === 1 ? `${winners[0]} wins!` : `${winners.join(' and ')} tie!`;

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-8 px-3 pb-10 sm:px-6">
      <section className="stage overflow-hidden rounded-xl px-4 pt-7 sm:px-8 sm:pt-10">
        <h1 className="text-center font-display text-[clamp(2rem,7vw,4.5rem)] leading-tight text-marigold">{title}</h1>
        {winners.length > 0 ? (
          <Podium standings={standings} />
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
            className="w-full rounded-lg border-2 border-line bg-surface p-3"
          />
        </div>
      )}

      {fastest && (
        <p className="border-y-2 border-hairline py-4 text-lg sm:text-xl">
          <strong>Fastest correct answer:</strong> {fastest.nickname} typed “{fastest.text}” in{' '}
          {formatSeconds(fastest.responseMs)}.
        </p>
      )}

      {standings.length > 0 && (
        <section aria-labelledby="ranking-title">
          <h2 id="ranking-title" className="mb-3 text-2xl font-extrabold">
            Full ranking
          </h2>
          <StandingsList standings={standings} youId={you.id} />
        </section>
      )}
      {review && <ReviewAnswers review={review} youId={you.id} connection={connection} />}
    </main>
  );
}
