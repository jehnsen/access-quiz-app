'use client';

import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { saveSession } from './client/session';
import { connect, send } from './client/socket';
import { CodeForm } from './code-form';
import { Bubble } from './room/bubble';
import { Button } from './ui/button';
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

  const createRoom = async () => {
    setCreating(true);
    setError(null);
    await connect();
    const reply = await send('room:create', {});
    if (reply.ok) {
      saveSession(reply.data);
      router.push(`/room/${reply.data.code}`);
      return;
    }
    setError(reply.message);
    setCreating(false);
  };

  return (
    <>
      <TopBar />
      <main className="mx-auto grid max-w-6xl items-center gap-10 px-4 py-8 sm:px-6 lg:grid-cols-[1.1fr_1fr] lg:py-14">
        <div>
          <h1 className="font-display text-[clamp(2.25rem,7vw,4.25rem)] leading-[1.05]">Type fast. Spell it close enough.</h1>
          <p className="mt-5 max-w-prose text-xl text-muted">
            A live quiz for your team. Everyone types an answer, and nobody sees yours until time is up.
          </p>
          <div className="mt-8 max-w-md space-y-6">
            <div>
              <Button className="min-h-16 w-full text-xl" disabled={creating} onClick={() => void createRoom()}>
                {creating ? 'Creating room…' : 'Create room'}
              </Button>
              {error && (
                <p role="alert" className="mt-2 font-semibold text-bad">
                  {error}
                </p>
              )}
            </div>
            <CodeForm />
          </div>
        </div>

        <figure className="stage rounded-xl p-5 sm:p-7" aria-label="Example of a finished question">
          <p className="text-stage-muted">Science &amp; Math</p>
          <p className="mt-1 text-2xl font-extrabold leading-snug">
            What do we call splitting a heavy atomic nucleus into smaller nuclei?
          </p>
          <ul className="mt-5 space-y-3">
            <Bubble nickname="Mika" text="fusion" responseMs={2100} correct={false} points={0} />
            <Bubble nickname="Joel" text="gone fishin" responseMs={3400} correct={false} points={0} />
            <Bubble nickname="Tess" text="fision" responseMs={4000} correct points={867} />
          </ul>
        </figure>

        <ul className="grid gap-x-8 gap-y-4 border-t-2 border-hairline pt-7 sm:grid-cols-3 lg:col-span-2">
          {RULES.map(([title, text]) => (
            <li key={title}>
              <h2 className="text-lg font-extrabold">{title}</h2>
              <p className="text-muted">{text}</p>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
