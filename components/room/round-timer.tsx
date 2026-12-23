'use client';

import { useEffect, type CSSProperties } from 'react';
import { useRemainingMs } from '@/components/client/clock';
import { playSound } from '@/components/client/sound';
import type { TimerView } from '@/types/events';

const LAST_SECONDS = 5;

interface RoundTimerProps {
  timer: TimerView | null;
  receivedAt: number;
  paused: boolean;
  /** Segments to draw, one per second of the question. */
  seconds: number;
  running: boolean;
}

/** The question clock: an energy bar that loses one segment a second. */
export function RoundTimer({ timer, receivedAt, paused, seconds, running }: RoundTimerProps) {
  const remainingMs = useRemainingMs(timer, receivedAt, paused);
  const left = running ? Math.ceil(remainingMs / 1000) : 0;
  const urgent = running && left > 0 && left <= LAST_SECONDS;

  useEffect(() => {
    if (urgent && !paused) playSound('tick');
  }, [left, urgent, paused]);

  // Long timers wrap into two rows on phones, or the segments would be specks.
  const columns = {
    '--columns': seconds,
    '--phone-columns': seconds > 15 ? Math.ceil(seconds / 2) : seconds,
  } as CSSProperties;

  return (
    <div className="flex items-center gap-3 sm:gap-5">
      <div
        role="timer"
        aria-label={`${left} seconds left`}
        className={`min-w-[2ch] font-display text-[clamp(2.5rem,9vw,6rem)] leading-none tabular-nums ${urgent ? 'text-hot' : ''}`}
      >
        {left}
      </div>
      <div
        aria-hidden
        style={columns}
        className="mr-1.5 grid flex-1 grid-cols-[repeat(var(--phone-columns),minmax(0,1fr))] gap-1 sm:grid-cols-[repeat(var(--columns),minmax(0,1fr))] sm:gap-1.5"
      >
        {Array.from({ length: seconds }, (_, i) => (
          <span
            key={i}
            className={`h-3 -skew-x-20 transition-colors duration-200 sm:h-6 ${i >= left ? 'bg-stage-deep' : urgent ? 'bg-hot' : 'bg-marigold'}`}
          />
        ))}
      </div>
      <span role="status" className="sr-only">
        {urgent && !paused ? `${LAST_SECONDS} seconds left` : ''}
      </span>
    </div>
  );
}
