'use client';

import { useState } from 'react';
import { useSavedProfiles } from '@/components/client/profiles';
import { useServerData } from '@/components/client/server-data';
import { RankEmblem } from '@/components/progress/rank-emblem';
import { Avatar } from '@/components/ui/avatar';
import { ButtonLink } from '@/components/ui/button';
import { Podium } from '@/components/ui/podium';
import { TopBar } from '@/components/ui/top-bar';
import { ordinal, seasonLabel, timeLeftText } from '@/lib/game/seasons';
import type { LeaderboardEntry, LeaderboardView } from '@/types/events';

const xpText = (xp: number) => `${xp.toLocaleString('en-US')} XP`;

function Row({ entry }: { entry: LeaderboardEntry }) {
  const { rank, name, xp, games, wins, level, tier, you } = entry;
  return (
    <li className={`flex items-center gap-3 panel py-2.5 pr-4 sm:gap-4 sm:pr-5 ${you ? 'border-marigold-line bg-fill' : ''}`}>
      <span className="w-12 shrink-0 text-center font-display text-2xl text-muted sm:w-16 sm:text-3xl">{rank}</span>
      <Avatar name={name} className="size-9 text-lg max-sm:hidden" />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-lg font-extrabold">
          {name}
          {you && ' (you)'}
        </span>
        <span className="text-sm text-muted">
          Level {level} {tier} · {games} {games === 1 ? 'game' : 'games'}, {wins} won
        </span>
      </span>
      <span className="font-display text-xl tabular-nums sm:text-2xl">{xpText(xp)}</span>
    </li>
  );
}

/** Where the players of this browser stand, or how to get on the board. */
function YourPlace({ board, hasPlayers }: { board: LeaderboardView; hasPlayers: boolean }) {
  const yours = [...board.entries, ...board.yours].filter(({ you }) => you);
  if (yours.length > 0) {
    return (
      <ul className="space-y-1 text-lg">
        {yours.map(({ name, rank, xp }) => (
          <li key={name}>
            <strong>{name}</strong> {board.current ? 'is' : 'finished'} {ordinal(rank)} with {xpText(xp)}.
          </li>
        ))}
      </ul>
    );
  }
  if (!board.current) return null;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <p className="text-lg text-muted">
        {hasPlayers ? 'Finish a game this month to get on the board.' : 'Play a game to the end to get on the board.'}
      </p>
      <ButtonLink href="/" variant="quiet">
        Play a game
      </ButtonLink>
    </div>
  );
}

function SeasonPicker({ board, onPick }: { board: LeaderboardView; onPick: (season: string) => void }) {
  if (board.seasons.length < 2) return null;
  return (
    <nav aria-label="Seasons" className="flex flex-wrap gap-2">
      {board.seasons.map((season) => (
        <button
          key={season}
          type="button"
          aria-pressed={season === board.season}
          onClick={() => onPick(season)}
          className="min-h-11 rounded-md border border-line px-3 font-semibold text-muted hover:text-ink aria-pressed:border-marigold-line aria-pressed:bg-fill aria-pressed:text-ink"
        >
          {seasonLabel(season)}
        </button>
      ))}
    </nav>
  );
}

function Board({ board, hasPlayers, onPick }: { board: LeaderboardView; hasPlayers: boolean; onPick: (season: string) => void }) {
  const top = board.entries.slice(0, 3);
  const rest = [...board.entries.slice(3), ...board.yours];
  const label = seasonLabel(board.season);
  return (
    <>
      <section aria-labelledby="podium-title" className="stage overflow-hidden cut-12 px-4 pt-6 sm:cut-28 sm:px-8 sm:pt-8">
        <div className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
          <h2 id="podium-title" className="font-display text-3xl sm:text-4xl">
            {board.current ? `Top 3 of ${label}` : `${label} champions`}
          </h2>
          <p className="text-lg text-stage-muted">{board.current ? timeLeftText(board.endsInMs) : 'Final standings'}</p>
        </div>
        {top.length > 0 ? (
          <Podium
            label={`Top 3 of ${label}`}
            places={top.map(({ name, rank, xp, level, tier, you }) => ({
              id: name,
              name,
              rank,
              you,
              detail: (
                <>
                  <span className="block">{xpText(xp)}</span>
                  <span className="flex items-center justify-center gap-1 text-sm sm:text-base">
                    <RankEmblem tier={tier} level={level} className="size-6 max-sm:hidden" />
                    {tier}
                  </span>
                </>
              ),
            }))}
          />
        ) : (
          <p className="max-w-prose pt-4 pb-10 text-xl text-stage-muted">
            {board.current
              ? 'Nobody has finished a game this month yet. The first to finish one takes the top spot.'
              : 'Nobody played that month.'}
          </p>
        )}
      </section>

      <section aria-label="Your place" className="panel p-4 sm:p-5">
        <YourPlace board={board} hasPlayers={hasPlayers} />
      </section>

      {rest.length > 0 && (
        <section aria-labelledby="ranking-title">
          <h2 id="ranking-title" className="mb-3 font-display text-2xl">
            Everyone else
          </h2>
          <ol className="space-y-2">
            {rest.map((entry) => (
              <Row key={entry.name} entry={entry} />
            ))}
          </ol>
        </section>
      )}

      <SeasonPicker board={board} onPick={onPick} />
      <p className="text-muted">
        The board counts XP from games finished this month, and starts again on the 1st. Levels and achievements keep
        counting every game.
      </p>
    </>
  );
}

export function LeaderboardPage() {
  const profiles = useSavedProfiles();
  const [season, setSeason] = useState<string | undefined>(undefined);
  const keys = profiles?.map(({ key }) => key) ?? [];
  const reply = useServerData('leaderboard:get', profiles === null ? null : { keys, ...(season && { season }) });

  return (
    <>
      <TopBar nav />
      <main className="mx-auto w-full max-w-5xl space-y-5 px-3 py-6 sm:px-6 sm:py-8">
        <h1 className="font-display text-3xl sm:text-4xl">Leaderboard</h1>
        {reply === null && (
          <p role="status" className="text-lg text-muted">
            Loading the leaderboard…
          </p>
        )}
        {reply && !reply.ok && (
          <p role="alert" className="text-lg font-semibold text-bad">
            {reply.message}
          </p>
        )}
        {reply?.ok && <Board board={reply.data} hasPlayers={keys.length > 0} onPick={setSeason} />}
      </main>
    </>
  );
}
