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
    if (phase === 'reveal') {
      const mine = snapshot.reveal?.answers.find(({ playerId }) => playerId === snapshot.you.id);
      if (mine) playSound(mine.correct ? 'correct' : 'wrong');
    }
  });

  useEffect(() => play(), [phase]);
}
