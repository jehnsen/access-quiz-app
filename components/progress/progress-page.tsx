'use client';

import Link from 'next/link';
import { useState, type ReactNode } from 'react';
import { forgetProfile, useSavedProfiles, type SavedProfile } from '@/components/client/profiles';
import { useServerData } from '@/components/client/server-data';
import { connect, send } from '@/components/client/socket';
import { Button, ButtonLink } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { TopBar } from '@/components/ui/top-bar';
import { summarize, type Progress } from '@/lib/game/progress';
import { formatSeconds } from '@/lib/game/results';
import { ordinal, seasonLabel } from '@/lib/game/seasons';
import type { ProfileView } from '@/types/events';
import { AchievementList } from './achievement-list';
import { GameHistory } from './game-history';
import { LevelBar } from './level-bar';
import { AddPlayer, RecoveryCode } from './player-keys';
import { TopicList } from './topic-list';

function Section({ id, title, note, children }: { id: string; title: string; note?: ReactNode; children: ReactNode }) {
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

/** Shown only when this browser holds more than one player. */
function PlayerPicker({ profiles, active, onPick }: { profiles: SavedProfile[]; active: string; onPick: (key: string) => void }) {
  if (profiles.length < 2) return null;
  return (
    <nav aria-label="Players on this browser" className="flex flex-wrap gap-2">
      {profiles.map(({ name, key }) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === active}
          onClick={() => onPick(key)}
          className="min-h-11 rounded-md border border-line px-3 font-semibold text-muted hover:text-ink aria-pressed:border-marigold-line aria-pressed:bg-fill aria-pressed:text-ink"
        >
          {name}
        </button>
      ))}
    </nav>
  );
}

function SeasonStanding({ season }: { season: ProfileView['season'] }) {
  return (
    <p className="flex flex-wrap items-center gap-x-4 gap-y-2 text-lg">
      <span>
        {seasonLabel(season.season)}:{' '}
        {season.rank === null ? (
          <span className="text-muted">not on the board yet</span>
        ) : (
          <>
            <strong>{ordinal(season.rank)}</strong> with {season.xp.toLocaleString('en-US')} XP
          </>
        )}
      </span>
      <Link href="/leaderboard" className="font-bold underline decoration-2 underline-offset-4">
        See the leaderboard
      </Link>
    </p>
  );
}

function PlayerProgress({ profile, view, onDelete }: { profile: SavedProfile; view: ProfileView; onDelete: () => void }) {
  const { games } = view;
  const progress = summarize(games);
  return (
    <>
      <section aria-label="Level" className="panel grid items-center gap-7 p-5 sm:p-7">
        <LevelBar progress={progress} large />
        {games.length > 0 ? (
          <Stats progress={progress} />
        ) : (
          <div className="flex flex-wrap items-center justify-between gap-4">
            <p className="max-w-prose text-lg text-muted">
              Play a game to the end to earn XP. Right answers pay more when the question is harder, and beating other
              players pays extra.
            </p>
            <ButtonLink href="/">Play a game</ButtonLink>
          </div>
        )}
        <SeasonStanding season={view.season} />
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

      <Section id="device-title" title="Play on another device">
        <RecoveryCode name={view.name} code={profile.key} />
        <div className="mt-5 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-hairline pt-4 text-muted">
          <p>Your progress is saved on the game server.</p>
          <button
            type="button"
            className="min-h-11 font-bold text-ink underline decoration-2 underline-offset-4"
            onClick={onDelete}
          >
            Delete {view.name}
          </button>
        </div>
      </Section>
    </>
  );
}

export function ProgressPage() {
  const profiles = useSavedProfiles();
  const [chosen, setChosen] = useState<string | null>(null);
  const [deleting, setDeleting] = useState<SavedProfile | null>(null);
  const active = profiles?.find(({ key }) => key === chosen) ?? profiles?.[0] ?? null;
  const reply = useServerData('profile:get', active ? { key: active.key } : null);

  const remove = async (profile: SavedProfile) => {
    await connect();
    const result = await send('profile:delete', { key: profile.key });
    // A player the server no longer knows is only forgotten here.
    if (result.ok || result.error === 'PROFILE_UNKNOWN') forgetProfile(profile.key);
    setDeleting(null);
  };

  return (
    <>
      <TopBar nav />
      <main className="mx-auto w-full max-w-7xl space-y-4 px-3 py-6 sm:px-6 sm:py-8">
        <h1 className="font-display text-3xl sm:text-4xl">
          {active ? `${active.name}'s progress` : 'Your progress'}
        </h1>
        {profiles && active && <PlayerPicker profiles={profiles} active={active.key} onPick={setChosen} />}

        {profiles && !active && (
          <section aria-label="No player yet" className="panel flex flex-wrap items-center justify-between gap-4 p-5 sm:p-7">
            <p className="max-w-prose text-lg text-muted">
              Join a game under a name to start. Your level, achievements and place on the leaderboard are saved on the
              game server.
            </p>
            <ButtonLink href="/">Play a game</ButtonLink>
          </section>
        )}
        {active && reply === null && (
          <p role="status" className="text-lg text-muted">
            Loading {active.name}…
          </p>
        )}
        {active && reply && !reply.ok && (
          <div role="alert" className="panel flex flex-wrap items-center justify-between gap-4 p-5">
            <p className="text-lg">
              {reply.error === 'PROFILE_UNKNOWN'
                ? `The server no longer knows ${active.name}. Players who never finish a game are removed after a week.`
                : reply.message}
            </p>
            {reply.error === 'PROFILE_UNKNOWN' && (
              <Button variant="quiet" onClick={() => forgetProfile(active.key)}>
                Remove from this browser
              </Button>
            )}
          </div>
        )}
        {active && reply?.ok && <PlayerProgress profile={active} view={reply.data} onDelete={() => setDeleting(active)} />}

        {profiles && (
          <Section id="add-title" title="Have a recovery code?">
            <AddPlayer onAdded={setChosen} />
          </Section>
        )}
      </main>
      {deleting && (
        <Dialog title={`Delete ${deleting.name}?`} onClose={() => setDeleting(null)}>
          <p className="text-lg">
            {deleting.name}&apos;s level, achievements, game history and place on the leaderboard are removed from the
            server, for every device. The name becomes free for anyone. You cannot undo this.
          </p>
          <div className="mt-6 flex flex-wrap justify-end gap-3">
            <Button variant="quiet" onClick={() => setDeleting(null)}>
              Keep {deleting.name}
            </Button>
            <Button variant="danger" onClick={() => void remove(deleting)}>
              Delete player
            </Button>
          </div>
        </Dialog>
      )}
    </>
  );
}
