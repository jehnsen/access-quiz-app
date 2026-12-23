'use client';

import { useEffect, useMemo } from 'react';
import { saveGame, useSavedGames } from '@/components/client/progress';
import { AchievementList } from '@/components/progress/achievement-list';
import { LevelBar } from '@/components/progress/level-bar';
import { resultFromRecap, summarize, xpOf, xpSources, type GameResult } from '@/lib/game/progress';
import type { RoomSnapshot } from '@/types/events';

function resultOf({ gameId, you, standings, recap, settings, packs }: RoomSnapshot): GameResult | null {
  const mine = standings.find(({ playerId }) => playerId === you.id);
  if (!mine || !recap) return null;
  const facts = {
    id: `${gameId}:${you.id}`,
    packName: packs.find(({ id }) => id === settings.packId)?.name ?? 'Quiz',
    players: standings.length,
    rank: mine.rank,
    score: mine.score,
  };
  return resultFromRecap(facts, recap);
}

/** Saves a finished game to this browser and shows what it was worth. */
export function MatchReport({ snapshot }: { snapshot: RoomSnapshot }) {
  const result = useMemo(() => resultOf(snapshot), [snapshot]);
  const saved = useSavedGames();

  useEffect(() => {
    if (result) saveGame(result);
  }, [result]);

  if (!result || !saved) return null;

  // Worked out against every other game, so a refresh shows the same report.
  const others = saved.filter(({ id }) => id !== result.id);
  const before = summarize(others);
  const after = summarize([...others, result]);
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
      {unlocked.length > 0 && (
        <div className="mt-6 border-t border-hairline pt-5">
          <h3 className="mb-4 font-bold">{unlocked.length === 1 ? 'New achievement' : 'New achievements'}</h3>
          <AchievementList items={unlocked} className="sm:grid-cols-2" />
        </div>
      )}
    </section>
  );
}
