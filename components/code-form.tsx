'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import {
  isRoomCode,
  normalizeRoomCode,
  ROOM_CODE_MAX_LENGTH,
  ROOM_CODE_MIN_LENGTH,
  roomCodeFromLink,
} from '@/lib/game/room-code';
import { Button } from './ui/button';
import { Field } from './ui/field';

export function CodeForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  const submit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const code = normalizeRoomCode(String(new FormData(event.currentTarget).get('code')));
    if (isRoomCode(code)) router.push(`/room/${code}`);
    else setError(`Codes are ${ROOM_CODE_MIN_LENGTH} to ${ROOM_CODE_MAX_LENGTH} letters and digits, like H7KPX.`);
  };

  return (
    <form onSubmit={submit} className="flex flex-wrap items-start gap-3" noValidate>
      <Field
        label="Have a room code?"
        name="code"
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        placeholder="H7KPX"
        error={error}
        onChange={({ currentTarget }) => {
          setError(null);
          // People also paste the whole invite link. No maxLength, or it would be cut off.
          const linked = roomCodeFromLink(currentTarget.value);
          if (linked) currentTarget.value = linked;
        }}
        className="min-w-44 flex-1 [&_input]:uppercase [&_input]:tracking-widest"
      />
      <Button type="submit" variant="quiet" className="mt-[1.875rem]">
        Join room
      </Button>
    </form>
  );
}
