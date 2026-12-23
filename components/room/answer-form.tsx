'use client';

import { useState, type FormEvent } from 'react';
import type { RoomConnection } from '@/components/client/room-connection';
import { playSound } from '@/components/client/sound';
import { Button } from '@/components/ui/button';
import { Icon } from '@/components/ui/icon';
import { formatSeconds } from '@/lib/game/results';
import { MAX_ANSWER_LENGTH } from '@/lib/game/settings';
import type { RoomSnapshot } from '@/types/events';

interface AnswerFormProps {
  connection: RoomConnection;
  snapshot: RoomSnapshot;
  online: boolean;
}

export function AnswerForm({ connection, snapshot, online }: AnswerFormProps) {
  const { phase, paused, round, you } = snapshot;
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (you.answer) {
    return (
      <div className="flex animate-pop items-center gap-4 panel p-4 sm:p-5">
        <span className="grid size-12 shrink-0 place-items-center cut-12 bg-ion-bg text-ion">
          <Icon name="lock" />
        </span>
        <div className="min-w-0">
          <p className="text-muted">You answered in {formatSeconds(you.answer.responseMs)}</p>
          <p className="text-2xl font-extrabold sm:text-3xl">{you.answer.text}</p>
        </div>
      </div>
    );
  }
  if (phase === 'locked') {
    return <p className="panel p-4 text-xl font-bold sm:p-6">Time is up. You did not answer.</p>;
  }

  const open = phase === 'question' && !paused && online;
  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!open || !round || sending || text.trim() === '') return;
    setSending(true);
    setError(null);
    const reply = await connection.answer(round.index, text);
    setSending(false);
    if (reply.ok) playSound('lock');
    else setError(reply.message);
  };

  return (
    <form onSubmit={(event) => void submit(event)} noValidate>
      <div className="flex gap-2 sm:gap-3">
        {/* Read-only rather than disabled, so the box keeps focus (and phones
            keep the keyboard open) from the countdown into the question. */}
        <input
          autoFocus
          aria-label="Your answer"
          aria-describedby={error ? 'answer-error' : undefined}
          value={text}
          readOnly={!open}
          maxLength={MAX_ANSWER_LENGTH}
          onChange={(event) => setText(event.target.value)}
          placeholder={phase === 'countdown' ? 'Get ready to type' : 'Type your answer'}
          autoComplete="off"
          autoCorrect="off"
          autoCapitalize="none"
          spellCheck={false}
          enterKeyHint="send"
          className="h-16 min-w-0 flex-1 rounded-md border-2 border-marigold-line bg-field px-4 text-xl font-bold placeholder:font-medium placeholder:text-muted sm:h-20 sm:text-3xl"
        />
        <Button type="submit" className="h-16 sm:h-20 sm:px-8 sm:text-xl" disabled={!open || sending || text.trim() === ''}>
          Lock in
        </Button>
      </div>
      {error && (
        <p id="answer-error" role="alert" className="mt-2 font-semibold text-bad">
          {error}
        </p>
      )}
    </form>
  );
}
