'use client';

import type { RoomConnection } from '@/components/client/room-connection';
import type { RevealedAnswer, RevealView } from '@/types/events';
import { Bubble } from './bubble';

interface AnswerListProps {
  reveal: RevealView;
  youId: string;
  /** Given to hosts only: adds a button to overrule each answer. */
  hostConnection?: RoomConnection | undefined;
  /**
   * During the reveal show: the answers on screen so far, in the order they
   * came in. Without it, every answer shows at once, fastest first.
   */
  shown?: readonly RevealedAnswer[];
  /** Whether to say who gave no answer yet. */
  showBlanks?: boolean;
}

export function AnswerList({ reveal, youId, hostConnection, shown, showBlanks = true }: AnswerListProps) {
  const { blanks, roundIndex, skipped } = reveal;
  const answers = shown ?? reveal.answers;
  return (
    <>
      {answers.length > 0 && (
        <ul className="grid items-start gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {answers.map((answer, i) => (
            // Shown answers arrive one at a time, so only the full list staggers its entrance.
            <Bubble key={answer.playerId} {...answer} you={answer.playerId === youId} order={shown ? 0 : i}>
              {hostConnection && !skipped && (
                <button
                  type="button"
                  aria-label={`${answer.correct ? 'Mark wrong' : 'Mark correct'}: ${answer.nickname}, ${answer.text}`}
                  className="min-h-11 rounded-lg px-2 font-bold underline decoration-2 underline-offset-4"
                  onClick={() =>
                    void hostConnection.host('host:overrule', {
                      roundIndex,
                      playerId: answer.playerId,
                      correct: !answer.correct,
                    })
                  }
                >
                  {answer.correct ? 'Mark wrong' : 'Mark correct'}
                </button>
              )}
            </Bubble>
          ))}
        </ul>
      )}
      {showBlanks && blanks.length > 0 && <p className="mt-4 text-lg text-muted">No answer from {blanks.join(', ')}.</p>}
    </>
  );
}
