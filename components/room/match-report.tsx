'use client';

import Link from 'next/link';
import { useMemo } from 'react';
import { useSavedProfiles } from '@/components/client/profiles';
import { useServerData } from '@/components/client/server-data';
import { AchievementList } from '@/components/progress/achievement-list';
import { LevelBar } from '@/components/progress/level-bar';
import { nicknameKey } from '@/lib/game/nickname';
import { summarize, xpOf, xpSources } from '@/lib/game/progress';
import { ordinal } from '@/lib/game/seasons';
import type { RoomSnapshot } from '@/types/events';

/**
 * What the finished game was worth to you. The server saved it before the game
 * ended; this asks for your games again whenever the result could have changed,
 * such as after an overrule.
 */
export function MatchReport({ snapshot }: { snapshot: RoomSnapshot }) {
  const { gameId, you, standings, recap } = snapshot;
  const profiles = useSavedProfiles();
  const name = you.nickname;
  const key = name ? profiles?.find((profile) => nicknameKey(profile.name) === nicknameKey(name))?.key : undefined;
  const version = useMemo(() => JSON.stringify([recap, standings]), [recap, standings]);
  const reply = useServerData('profile:get', key && recap ? { key } : null, version);

  if (!reply?.ok) return null;
  const { games, season } = reply.data;
  const thisGame = `${gameId}:`;
  const result = games.find(({ id }) => id.startsWith(thisGame));
  if (!result) return null;

  const before = summarize(games.filter(({ id }) => !id.startsWith(thisGame)));
  const after = summarize(games);
  const unlocked = after.achievements.filter(({ unlocked: now }, i) => now && !before.achievements[i]!.unlocked);

  return (
    <section aria-labelledby="report-title" className="panel p-5 sm:p-7">
      <h2 id="report-title" className="mb-5 font-display text-2xl sm:text-3xl">
        You earned {xpOf(result)} XP
        {after.level > before.level && <span className="text-ion"> and reached level {after.level}</span>}
      </h2>
      <div className="grid items-center gap-x-10 gap-y-6 md:grid-cols-2">
        <LevelBar progress={after} />
        <dl className="divide-y divide-hairline">
          {xpSources(result).map(({ reason, xp }) => (
            <div key={reason} className="flex justify-between gap-4 py-2">
              <dt className="text-muted">{reason}</dt>
              <dd className="font-bold tabular-nums">+{xp}</dd>
            </div>
          ))}
        </dl>
      </div>
      {season.rank !== null && (
        <p className="mt-6 border-t border-hairline pt-5 text-lg">
          You are <strong>{ordinal(season.rank)}</strong> on this month&apos;s leaderboard with{' '}
          {season.xp.toLocaleString('en-US')} XP.{' '}
          <Link href="/leaderboard" className="font-bold underline decoration-2 underline-offset-4">
            See the leaderboard
          </Link>
        </p>
      )}
      {unlocked.length > 0 && (
        <div className="mt-6 border-t border-hairline pt-5">
          <h3 className="mb-4 font-bold">{unlocked.length === 1 ? 'New achievement' : 'New achievements'}</h3>
          <AchievementList items={unlocked} className="sm:grid-cols-2" />
        </div>
      )}
    </section>
  );
}
