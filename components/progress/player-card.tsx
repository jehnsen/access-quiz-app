'use client';

import { useSavedProfiles } from '@/components/client/profiles';
import { useServerData } from '@/components/client/server-data';
import { ButtonLink } from '@/components/ui/button';
import { summarize } from '@/lib/game/progress';
import { ordinal } from '@/lib/game/seasons';
import { AchievementList } from './achievement-list';
import { LevelBar } from './level-bar';

const NEW_PLAYER = summarize([]);

/** The start page's view of the player this browser used last. It fades in once the server has answered. */
export function PlayerCard() {
  const profiles = useSavedProfiles();
  const active = profiles?.[0] ?? null;
  const reply = useServerData('profile:get', active ? { key: active.key } : null);
  const view = reply?.ok ? reply.data : null;
  const progress = view ? summarize(view.games) : NEW_PLAYER;
  // Nothing to wait for without a player, or when the server could not answer.
  const ready = profiles !== null && (!active || reply !== null);
  const next = progress.achievements
    .filter(({ unlocked }) => !unlocked)
    .sort((a, b) => b.count / b.target - a.count / a.target)
    .slice(0, 3);

  return (
    <div className={`grid gap-4 transition-opacity duration-200 lg:grid-cols-[1fr_1.4fr] ${ready ? '' : 'opacity-0'}`}>
      <section aria-labelledby="level-title" className="panel flex flex-col gap-5 p-5 sm:p-6">
        <h2 id="level-title" className="font-display text-xl">
          {view ? `${view.name}'s level` : 'Your level'}
        </h2>
        <LevelBar progress={progress} />
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted">
            {progress.games === 0
              ? 'Finish a game to earn your first XP.'
              : `${progress.games} ${progress.games === 1 ? 'game' : 'games'}, ${progress.wins} won`}
            {view?.season.rank != null && `. ${ordinal(view.season.rank)} this month`}
          </p>
          <ButtonLink href="/progress" variant="quiet">
            See progress
          </ButtonLink>
        </div>
      </section>
      <section aria-labelledby="next-title" className="panel p-5 sm:p-6">
        <h2 id="next-title" className="mb-5 font-display text-xl">
          {next.length > 0 ? 'Next achievements' : 'Every achievement unlocked'}
        </h2>
        <AchievementList items={next.length > 0 ? next : progress.achievements.slice(0, 3)} />
      </section>
    </div>
  );
}
