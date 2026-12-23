import type { Difficulty as Level } from '@/lib/game/types';

const LEVELS = ['easy', 'medium', 'hard'] as const satisfies readonly Level[];

/** One, two or three bars, and the word. */
export function Difficulty({ level }: { level: Level }) {
  const bars = LEVELS.indexOf(level) + 1;
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden className="flex gap-0.5">
        {LEVELS.map((each, i) => (
          <span key={each} className={`h-3 w-1.5 -skew-x-12 bg-current ${i < bars ? '' : 'opacity-30'}`} />
        ))}
      </span>
      <span className="capitalize">{level}</span>
    </span>
  );
}
