import { Avatar } from '@/components/ui/avatar';
import { Icon } from '@/components/ui/icon';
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

/** How far you are from the player above, or ahead of the one below. */
export function gapText(standings: readonly StandingView[], youId: string): string | null {
  const place = standings.findIndex(({ playerId }) => playerId === youId);
  const me = standings[place];
  const rival = standings[place === 0 ? 1 : place - 1];
  if (!me || !rival || me.score === rival.score) return null;
  const points = Math.abs(me.score - rival.score).toLocaleString('en-US');
  return place === 0 ? `${points} points ahead of ${rival.nickname}` : `${points} points behind ${rival.nickname}`;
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
        const first = rank === 1 && score > 0;
        const you = playerId === youId;
        return (
          <li
            key={playerId}
            style={{ animationDelay: `${Math.min(i, 12) * 60}ms` }}
            className={`animate-pop overflow-hidden panel ${you ? 'border-marigold-line bg-fill' : ''}`}
          >
            <div className="flex items-center gap-3 py-2.5 pr-3 sm:gap-4 sm:py-3 sm:pr-5">
              <span
                className={`w-12 shrink-0 text-center font-display text-2xl sm:w-16 sm:text-4xl ${first ? 'text-marigold-line' : you ? '' : 'text-muted'}`}
              >
                {rank}
              </span>
              <Avatar name={nickname} className="size-9 text-lg max-sm:hidden sm:size-11 sm:text-xl" />
              <span className="min-w-0 flex-1">
                <span className="text-lg font-extrabold sm:text-xl">
                  {nickname}
                  {you && ' (you)'}
                </span>{' '}
                {live && <Movement {...standing} />}
                <span className="flex flex-wrap items-center gap-x-3 text-sm text-muted sm:text-base">
                  <span>{correctCount} correct</span>
                  {live && streak >= 3 && (
                    <span className="flex items-center gap-1 font-bold text-ink">
                      <Icon name="flame" className="size-4" />
                      {streak} in a row
                    </span>
                  )}
                </span>
              </span>
              <span className="text-right tabular-nums">
                <span className="block font-display text-2xl sm:text-3xl">{score.toLocaleString('en-US')}</span>
                {live && gained > 0 && (
                  <span className="text-sm font-bold text-good sm:text-base">+{gained.toLocaleString('en-US')}</span>
                )}
              </span>
            </div>
            <span aria-hidden className="block h-1 bg-sunken">
              <span
                className={`block h-full origin-left animate-charge ${first || you ? 'bg-marigold' : 'bg-line'}`}
                style={{ width: `${(score / best) * 100}%` }}
              />
            </span>
          </li>
        );
      })}
    </ol>
  );
}
