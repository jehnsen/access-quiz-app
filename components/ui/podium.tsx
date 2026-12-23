import type { ReactNode } from 'react';
import { Avatar } from './avatar';

export interface PodiumPlace {
  id: string;
  name: string;
  rank: number;
  /** Under the name: a score, XP, a level. */
  detail: ReactNode;
  you?: boolean;
}

/** Second place stands left of first, third stands right, as on a real podium. */
const STEPS = [
  { order: 'order-2', height: 'h-36 sm:h-56', color: 'gold', delay: 500 },
  { order: 'order-1', height: 'h-24 sm:h-40', color: 'bg-silver text-on-marigold', delay: 250 },
  { order: 'order-3', height: 'h-16 sm:h-28', color: 'bg-bronze text-on-marigold', delay: 0 },
] as const;

/** The best three, rising from the floor. Sits on a stage surface. */
export function Podium({ places, label = 'Podium' }: { places: readonly PodiumPlace[]; label?: string }) {
  return (
    <ol className="mx-auto mt-8 flex max-w-3xl items-end gap-2 sm:gap-4" aria-label={label}>
      {places.slice(0, 3).map(({ id, name, rank, detail, you }, i) => {
        const step = STEPS[i]!;
        return (
          <li key={id} className={`min-w-0 flex-1 text-center ${step.order}`}>
            <Avatar name={name} className="mx-auto mb-2 size-11 text-2xl sm:size-16 sm:text-4xl" />
            <p className="font-extrabold sm:text-2xl">
              {name}
              {you && <span className="block text-sm font-bold text-marigold sm:text-base">You</span>}
            </p>
            <div className="mb-2 tabular-nums text-stage-muted sm:text-xl">{detail}</div>
            <div
              className={`grid origin-bottom animate-rise place-items-center font-display text-4xl sm:text-6xl ${step.height} ${step.color}`}
              style={{ animationDelay: `${step.delay}ms` }}
            >
              <span className="sr-only">Place </span>
              {rank}
            </div>
          </li>
        );
      })}
    </ol>
  );
}
