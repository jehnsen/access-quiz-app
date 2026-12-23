'use client';

import { useState } from 'react';
import { ProgressBar } from '@/components/ui/progress-bar';
import type { Topic } from '@/lib/game/progress';

const FIRST_SHOWN = 8;

/** How often each topic was answered right, most-asked topics first. */
export function TopicList({ topics }: { topics: readonly Topic[] }) {
  const [all, setAll] = useState(false);
  const shown = all ? topics : topics.slice(0, FIRST_SHOWN);
  return (
    <>
      <ul className="space-y-4">
        {shown.map(({ name, correct, total }) => (
          <li key={name}>
            <p className="mb-1.5 flex items-baseline justify-between gap-3">
              <span className="font-semibold">{name}</span>
              <span className="text-sm text-muted tabular-nums">
                {correct} of {total} right
              </span>
            </p>
            <ProgressBar value={correct} max={total} />
          </li>
        ))}
      </ul>
      {topics.length > FIRST_SHOWN && (
        <button
          type="button"
          className="mt-3 min-h-11 font-bold underline decoration-2 underline-offset-4"
          onClick={() => setAll(!all)}
        >
          {all ? 'Show fewer topics' : `Show all ${topics.length} topics`}
        </button>
      )}
    </>
  );
}
