'use client';

import { useState, type ReactNode } from 'react';
import { clearGames, useProgress, useSavedGames } from '@/components/client/progress';
import { Button, ButtonLink } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { TopBar } from '@/components/ui/top-bar';
import type { Progress } from '@/lib/game/progress';
import { formatSeconds } from '@/lib/game/results';
import { AchievementList } from './achievement-list';
import { GameHistory } from './game-history';
import { LevelBar } from './level-bar';
import { TopicList } from './topic-list';

function Section({ id, title, note, children }: { id: string; title: string; note?: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="panel min-w-0 p-5 sm:p-6">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4">
        <h2 id={id} className="font-display text-xl">
          {title}
        </h2>
        {note && <p className="text-sm text-muted">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Stats({ progress }: { progress: Progress }) {
  const { games, wins, questions, correct, bestStreak, fastestMs, xp } = progress;
  const stats = [
    ['Total XP', xp.toLocaleString('en-US')],
    ['Games won', `${wins} of ${games}`],
    ['Right answers', `${Math.round((correct / Math.max(1, questions)) * 100)}%`],
    ['Best streak', bestStreak],
    ['Fastest right answer', fastestMs === null ? 'None yet' : formatSeconds(fastestMs)],
  ] as const;
  return (
    <dl className="grid grid-cols-2 gap-x-6 gap-y-5 sm:grid-cols-3 lg:grid-cols-5">
      {stats.map(([label, value]) => (
        <div key={label} className="flex flex-col">
          <dt className="text-sm text-muted">{label}</dt>
          <dd className="mt-1 font-display text-2xl sm:text-3xl">{value}</dd>
        </div>
      ))}
    </dl>
  );
}

export function ProgressPage() {
  const games = useSavedGames();
  const progress = useProgress();
  const [clearing, setClearing] = useState(false);

  return (
    <>
      <TopBar nav />
      <main className="mx-auto w-full max-w-7xl space-y-4 px-3 py-6 sm:px-6 sm:py-8">
        <h1 className="font-display text-3xl sm:text-4xl">Your progress</h1>
        {games && progress && (
          <>
            <section aria-label="Level" className="panel grid items-center gap-7 p-5 sm:p-7">
              <LevelBar progress={progress} large />
              {games.length > 0 ? (
                <Stats progress={progress} />
              ) : (
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <p className="max-w-prose text-lg text-muted">
                    Play a game to the end to earn XP. Right answers pay more when the question is harder, and beating
                    other players pays extra.
                  </p>
                  <ButtonLink href="/">Play a game</ButtonLink>
                </div>
              )}
            </section>

            <Section
              id="achievements-title"
              title="Achievements"
              note={`${progress.achievements.filter(({ unlocked }) => unlocked).length} of ${progress.achievements.length} unlocked`}
            >
              <AchievementList items={progress.achievements} className="sm:grid-cols-2 xl:grid-cols-4" />
            </Section>

            {games.length > 0 && (
              <div className="grid items-start gap-4 lg:grid-cols-[1fr_1.5fr]">
                <Section id="topics-title" title="Topics">
                  <TopicList topics={progress.topics} />
                </Section>
                <Section id="history-title" title="Latest games">
                  <GameHistory games={games} />
                </Section>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-x-4 gap-y-2 pt-2 text-muted">
              <p>Your progress is saved in this browser only.</p>
              {games.length > 0 && (
                <button
                  type="button"
                  className="min-h-11 font-bold text-ink underline decoration-2 underline-offset-4"
                  onClick={() => setClearing(true)}
                >
                  Delete it
                </button>
              )}
            </div>
          </>
        )}
      </main>
      {clearing && (
        <Dialog title="Delete your progress?" onClose={() => setClearing(false)}>
          <p className="text-lg">Your level, achievements and game history are removed from this browser. You cannot undo this.</p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button variant="quiet" onClick={() => setClearing(false)}>
              Keep it
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                clearGames();
                setClearing(false);
              }}
            >
              Delete progress
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
