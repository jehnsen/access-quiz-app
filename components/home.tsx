'use client';

import { useRouter } from 'next/navigation';
import { useState, type FormEvent } from 'react';
import { isRoomCode, normalizeRoomCode, ROOM_CODE_MAX_LENGTH, ROOM_CODE_MIN_LENGTH } from '@/lib/game/room-code';
import { saveSession } from './client/session';
import { connect, send } from './client/socket';
import { CodeForm } from './code-form';
import { PlayerCard } from './progress/player-card';
import { Bubble } from './room/bubble';
import { Button } from './ui/button';
import { Field } from './ui/field';
import { TopBar } from './ui/top-bar';

const RULES = [
  ['Type it', 'No multiple choice. Small typos are forgiven.'],
  ['Lock it', 'One answer each, hidden from everyone until time is up.'],
  ['Laugh at it', 'Then every answer is shown, with who was fastest.'],
] as const;

export function Home() {
  const router = useRouter();
  const [creating, setCreating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  const createRoom = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const name = normalizeRoomCode(String(new FormData(event.currentTarget).get('roomName')));
    setError(null);
    if (name && !isRoomCode(name)) {
      setNameError(`Use ${ROOM_CODE_MIN_LENGTH} to ${ROOM_CODE_MAX_LENGTH} letters and digits.`);
      return;
    }
    setCreating(true);
    await connect();
    const reply = await send('room:create', name ? { code: name } : {});
    if (reply.ok) {
      saveSession(reply.data);
      router.push(`/room/${reply.data.code}`);
      return;
    }
    if (reply.error === 'ROOM_NAME_TAKEN') setNameError(reply.message);
    else setError(reply.message);
    setCreating(false);
  };

  return (
    <>
      <TopBar nav />
      <main className="mx-auto w-full max-w-7xl space-y-4 px-3 py-4 sm:px-6 sm:py-6">
        <section className="stage grid gap-8 cut-28 p-5 sm:p-8 lg:grid-cols-[1.25fr_1fr] lg:gap-12 lg:p-10">
          <div>
            <h1 className="font-display text-[clamp(2.25rem,4.7vw,4.25rem)] leading-none">
              <span className="block">Type fast. </span>
              <span className="block">Spell it close enough.</span>
            </h1>
            <p className="mt-4 max-w-prose text-lg text-stage-muted sm:text-xl">
              A live quiz for your team. Everyone types an answer, and nobody sees yours until time is up.
            </p>
            <div className="mt-7 grid gap-4 sm:grid-cols-2 lg:gap-5">
              <form onSubmit={(event) => void createRoom(event)} className="panel p-4 text-ink sm:p-5" noValidate>
                <Field
                  label="Room name (optional)"
                  name="roomName"
                  hint="Leave it empty for a random code."
                  error={nameError}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  maxLength={ROOM_CODE_MAX_LENGTH}
                  onChange={() => setNameError(null)}
                  className="mb-4 [&_input]:uppercase [&_input]:tracking-widest"
                />
                <Button type="submit" className="w-full text-lg" disabled={creating}>
                  {creating ? 'Creating room…' : 'Create room'}
                </Button>
                {error && (
                  <p role="alert" className="mt-2 font-semibold text-bad">
                    {error}
                  </p>
                )}
              </form>
              <div className="panel p-4 text-ink sm:p-5">
                <CodeForm hint="Or paste the invite link." />
              </div>
            </div>
          </div>

          <figure className="self-center" aria-label="Example of a finished question">
            <p className="text-stage-muted">Astronomy</p>
            <p className="mt-1 text-2xl font-extrabold leading-snug">Which planet has a storm called the Great Red Spot?</p>
            <ul className="mt-5 space-y-2.5">
              <Bubble nickname="Lester" text="mars" responseMs={2100} correct={false} points={0} />
              <Bubble nickname="Chris" text="my forehead" responseMs={3400} correct={false} points={0} />
              <Bubble nickname="Jeorgee" text="jupitar" responseMs={4000} correct points={867} />
            </ul>
          </figure>
        </section>

        <PlayerCard />

        <ul className="grid gap-x-8 gap-y-4 px-1 py-4 sm:grid-cols-3">
          {RULES.map(([title, text]) => (
            <li key={title}>
              <h2 className="font-display text-lg">{title}</h2>
              <p className="text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
