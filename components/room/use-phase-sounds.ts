import { useEffect, useEffectEvent } from 'react';
import { playSound } from '@/components/client/sound';
import type { RoomSnapshot } from '@/types/events';

/** One short sound per phase change. Does nothing while sound is muted. */
export function usePhaseSounds(snapshot: RoomSnapshot): void {
  const { phase } = snapshot;

  const play = useEffectEvent(() => {
    if (phase === 'countdown') playSound('tick');
    if (phase === 'question') playSound('go');
    if (phase === 'finished') playSound('fanfare');
    // The reveal plays its own sounds as the answers come in.
  });

  useEffect(() => play(), [phase]);
}
