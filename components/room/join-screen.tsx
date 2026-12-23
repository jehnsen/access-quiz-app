'use client';

import { useState, type FormEvent, type ReactNode } from 'react';
import type { RoomConnection } from '@/components/client/room-connection';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';
import { StatusScreen } from '@/components/ui/status-screen';
import { NICKNAME_MAX } from '@/lib/game/nickname';

interface JoinScreenProps {
  connection: RoomConnection;
  title: string;
  text: string;
  children?: ReactNode;
}

export function JoinScreen({ connection, title, text, children }: JoinScreenProps) {
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nickname = String(new FormData(event.currentTarget).get('nickname'));
    setJoining(true);
    const reply = await connection.join(nickname);
    setJoining(false);
    if (!reply.ok) setError(reply.message);
  };

  return (
    <StatusScreen title={title} text={text}>
      <form onSubmit={(event) => void submit(event)} className="space-y-4" noValidate>
        <Field
          label="Your nickname"
          name="nickname"
          hint="2 to 20 characters. Everyone in the room sees it."
          error={error}
          maxLength={NICKNAME_MAX}
          autoComplete="nickname"
          autoFocus
          onChange={() => setError(null)}
        />
        <Button type="submit" className="w-full text-lg" disabled={joining}>
          {joining ? 'Joining…' : 'Join game'}
        </Button>
      </form>
      {children}
    </StatusScreen>
  );
}
