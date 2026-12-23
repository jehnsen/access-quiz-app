'use client';

import { useProgress } from '@/components/client/progress';
import { ButtonLink } from '@/components/ui/button';
import { summarize } from '@/lib/game/progress';
import { AchievementList } from './achievement-list';
import { LevelBar } from './level-bar';

const NEW_PLAYER = summarize([]);

/** The start page's view of your progress. Saved games are only known in the browser, so it fades in. */
export function PlayerCard() {
  const saved = useProgress();
  const progress = saved ?? NEW_PLAYER;
  const next = progress.achievements
    .filter(({ unlocked }) => !unlocked)
    .sort((a, b) => b.count / b.target - a.count / a.target)
    .slice(0, 3);

  return (
    <div className={`grid gap-4 transition-opacity duration-200 lg:grid-cols-[1fr_1.4fr] ${saved ? '' : 'opacity-0'}`}>
      <section aria-labelledby="level-title" className="panel flex flex-col gap-5 p-5 sm:p-6">
        <h2 id="level-title" className="font-display text-xl">
          Your level
        </h2>
        <LevelBar progress={progress} />
        <div className="mt-auto flex flex-wrap items-center justify-between gap-3">
          <p className="text-muted">
            {progress.games === 0
              ? 'Finish a game to earn your first XP.'
              : `${progress.games} ${progress.games === 1 ? 'game' : 'games'}, ${progress.wins} won`}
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
