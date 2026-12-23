import { useSyncExternalStore } from 'react';
import type { TimerView } from '@/types/events';

const TICK_MS = 100;
const listeners = new Set<() => void>();
let now = 0;
let interval: ReturnType<typeof setInterval> | undefined;

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  now = performance.now();
  interval ??= setInterval(() => {
    now = performance.now();
    for (const notify of listeners) notify();
  }, TICK_MS);
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0) {
      clearInterval(interval);
      interval = undefined;
    }
  };
}

/**
 * Milliseconds left on the server's timer. The server sends time remaining, not
 * a clock time, so a wrong clock on this device does not matter. Display only:
 * the server alone decides when time is up.
 */
export function useRemainingMs(timer: TimerView | null, receivedAt: number, paused: boolean): number {
  const current = useSyncExternalStore(
    subscribe,
    () => now,
    () => 0,
  );
  if (!timer) return 0;
  if (paused) return timer.remainingMs;
  const elapsed = Math.max(0, current - receivedAt);
  return Math.max(0, timer.remainingMs - elapsed);
}

/**
 * The latest of `marks` (milliseconds into the phase) that has passed, or -1
 * before the first. Re-renders only when a new mark is reached, not on every
 * tick. Stands still while paused. Without a timer, every mark has passed.
 */
export function useReachedMark(
  timer: TimerView | null,
  receivedAt: number,
  paused: boolean,
  marks: readonly number[],
): number {
  const reached = (current: number): number => {
    if (!timer) return Infinity;
    const elapsed = paused ? 0 : Math.max(0, current - receivedAt);
    const intoPhase = timer.durationMs - Math.max(0, timer.remainingMs - elapsed);
    let latest = -1;
    for (const mark of marks) if (mark <= intoPhase) latest = Math.max(latest, mark);
    return latest;
  };
  return useSyncExternalStore(
    subscribe,
    () => reached(now),
    () => Infinity,
  );
}
