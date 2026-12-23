import { ProgressBar } from '@/components/ui/progress-bar';
import type { Level } from '@/lib/game/progress';
import { RankEmblem } from './rank-emblem';

/** Emblem, level, tier and the way to the next level. */
export function LevelBar({ progress, large = false }: { progress: Level; large?: boolean }) {
  const { level, tier, nextTier, into, needed } = progress;
  return (
    <div className="flex items-center gap-4 sm:gap-5">
      <RankEmblem tier={tier} level={level} className={large ? 'size-24 sm:size-32' : 'size-20'} />
      <div className="min-w-0 flex-1">
        <p className={`font-display leading-tight ${large ? 'text-3xl sm:text-5xl' : 'text-2xl'}`}>{tier}</p>
        <p className="mt-0.5 mb-2.5 text-muted">
          Level {level}
          {nextTier && `. ${nextTier.name} starts at level ${nextTier.fromLevel}.`}
        </p>
        <ProgressBar value={into} max={needed} className="h-2.5" />
        <p className="mt-2 text-sm font-semibold tabular-nums">
          {into.toLocaleString('en-US')} of {needed.toLocaleString('en-US')} XP to level {level + 1}
        </p>
      </div>
    </div>
  );
}
