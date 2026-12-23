import { Avatar } from '@/components/ui/avatar';
import { Icon } from '@/components/ui/icon';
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
            className={`flex animate-pop items-center gap-2.5 rounded-md border py-1.5 pr-3.5 pl-1.5 font-bold ${answered ? 'border-ion bg-ion-bg' : 'border-hairline bg-surface'}`}
          >
            {answered ? (
              <span className="grid size-8 shrink-0 place-items-center text-ion">
                <Icon name="lock" className="size-5" />
              </span>
            ) : (
              <Avatar name={nickname} />
            )}
            <span>
              {nickname}
              {notes.length > 0 && <span className="font-medium text-muted"> ({notes.join(', ')})</span>}
              {answered && <span className="sr-only"> has answered</span>}
            </span>
          </li>
        );
      })}
    </ul>
  );
}
