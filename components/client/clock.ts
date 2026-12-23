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
