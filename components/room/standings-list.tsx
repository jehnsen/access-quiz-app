import type { StandingView } from '@/types/events';

function Movement({ rank, previousRank }: Pick<StandingView, 'rank' | 'previousRank'>) {
  const moved = previousRank === null ? 0 : previousRank - rank;
  if (moved === 0) return null;
  return (
    <span className={`text-sm font-bold ${moved > 0 ? 'text-good' : 'text-bad'}`}>
      <span aria-hidden>{moved > 0 ? '▲' : '▼'}</span>
      <span className="sr-only">{moved > 0 ? 'up' : 'down'} </span>
      {Math.abs(moved)}
    </span>
  );
}

interface StandingsListProps {
  standings: StandingView[];
  youId: string;
  /** Between rounds: show who moved and what the last question paid. */
  live?: boolean;
}

export function StandingsList({ standings, youId, live = false }: StandingsListProps) {
  const best = Math.max(1, ...standings.map(({ score }) => score));
  return (
    <ol className="space-y-2">
      {standings.map((standing, i) => {
        const { playerId, nickname, rank, score, streak, gained, correctCount } = standing;
        return (
          <li
            key={playerId}
            style={{ animationDelay: `${Math.min(i, 12) * 60}ms` }}
            className={`relative animate-pop overflow-hidden rounded-lg bg-surface ${playerId === youId ? 'ring-3 ring-marigold-deep ring-inset' : ''}`}
          >
            <span aria-hidden className="absolute inset-y-0 left-0 bg-fill" style={{ width: `${(score / best) * 100}%` }} />
            <div className="relative flex items-center gap-3 px-3 py-2.5 sm:gap-5 sm:px-5 sm:py-3">
              <span className="w-8 shrink-0 font-display text-xl sm:w-12 sm:text-3xl">{rank}</span>
              <span className="min-w-0 flex-1">
                <span className="text-lg font-extrabold sm:text-2xl">
                  {nickname}
                  {playerId === youId && ' (you)'}
                </span>{' '}
                {live && <Movement {...standing} />}
                <span className="block text-sm sm:text-base">
                  {correctCount} correct
                  {live && streak >= 3 && `, ${streak} in a row`}
                </span>
              </span>
              <span className="text-right tabular-nums">
                <span className="block text-xl font-extrabold sm:text-3xl">{score.toLocaleString('en-US')}</span>
                {live && gained > 0 && <span className="text-sm font-bold sm:text-base">+{gained.toLocaleString('en-US')}</span>}
              </span>
            </div>
          </li>
        );
      })}
    </ol>
  );
}
