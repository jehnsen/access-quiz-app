'use client';

import { useEffect, type CSSProperties } from 'react';
import { useRemainingMs } from '@/components/client/clock';
import { playSound } from '@/components/client/sound';
import type { TimerView } from '@/types/events';

const LAST_SECONDS = 5;

interface BulbTimerProps {
  timer: TimerView | null;
  receivedAt: number;
  paused: boolean;
  /** Bulbs to draw, one per second of the question. */
  seconds: number;
  running: boolean;
}

/** The question clock: a row of marquee bulbs that go out one second at a time. */
export function BulbTimer({ timer, receivedAt, paused, seconds, running }: BulbTimerProps) {
  const remainingMs = useRemainingMs(timer, receivedAt, paused);
  const left = running ? Math.ceil(remainingMs / 1000) : 0;
  const urgent = running && left > 0 && left <= LAST_SECONDS;

  useEffect(() => {
    if (urgent && !paused) playSound('tick');
  }, [left, urgent, paused]);

  // Long timers wrap into two rows on phones, or the bulbs would be specks.
  const columns = {
    '--columns': seconds,
    '--phone-columns': seconds > 15 ? Math.ceil(seconds / 2) : seconds,
  } as CSSProperties;

  return (
    <div className="flex items-center gap-3 sm:gap-5">
      <div
        role="timer"
        aria-label={`${left} seconds left`}
        className={`min-w-[2ch] text-right font-display text-[clamp(2.5rem,9vw,6rem)] leading-none tabular-nums ${urgent ? 'text-marigold' : ''}`}
      >
        {left}
      </div>
      <div
        aria-hidden
        style={columns}
        className="grid flex-1 grid-cols-[repeat(var(--phone-columns),minmax(0,1.75rem))] gap-1 sm:grid-cols-[repeat(var(--columns),minmax(0,1.75rem))] sm:gap-1.5"
      >
        {Array.from({ length: seconds }, (_, i) => (
          <span
            key={i}
            className={`aspect-square rounded-full transition-colors duration-200 ${i < left ? 'bg-marigold' : 'bg-stage-deep'}`}
          />
        ))}
      </div>
      <span role="status" className="sr-only">
        {urgent && !paused ? `${LAST_SECONDS} seconds left` : ''}
      </span>
    </div>
  );
}
