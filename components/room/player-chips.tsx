import type { PlayerView } from '@/types/events';

interface PlayerChipsProps {
  players: PlayerView[];
  youId: string;
  /** During a round: who has locked in an answer. */
  answeredIds?: string[];
}

export function PlayerChips({ players, youId, answeredIds }: PlayerChipsProps) {
  return (
    <ul className="flex flex-wrap gap-2">
      {players.map(({ id, nickname, connected, isHost, waiting }) => {
        const answered = answeredIds?.includes(id) ?? false;
        const notes = [
          id === youId && 'you',
          isHost && 'host',
          !connected && 'offline',
          answeredIds && waiting && 'next question',
        ].filter(Boolean);
        return (
          <li
            key={id}
            className={`animate-pop rounded-full px-3.5 py-1.5 font-bold sm:text-lg ${answered ? 'bg-marigold text-on-marigold' : 'bg-surface text-ink'}`}
          >
            {answered && <span aria-hidden>✓ </span>}
            {nickname}
            {notes.length > 0 && <span className="font-medium"> ({notes.join(', ')})</span>}
            {answered && <span className="sr-only"> has answered</span>}
          </li>
        );
      })}
    </ul>
  );
}
