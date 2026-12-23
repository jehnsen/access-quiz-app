'use client';

import { useState, type FormEvent } from 'react';
import { copyText } from '@/components/client/copy';
import { rememberProfile } from '@/components/client/profiles';
import { connect, send } from '@/components/client/socket';
import { Button } from '@/components/ui/button';
import { Field } from '@/components/ui/field';

/** The key, hidden until asked for, because whoever has it can play as this player. */
export function RecoveryCode({ name, code }: { name: string; code: string }) {
  const [shown, setShown] = useState(false);
  const [copied, setCopied] = useState<boolean | null>(null);
  return (
    <div className="space-y-3">
      <p className="max-w-prose text-muted">
        To play as {name} on another device, or after clearing this browser, enter this code on the Progress page there.
        Keep it to yourself: anyone with it can play as {name}.
      </p>
      <div className="flex flex-wrap items-center gap-3">
        {shown ? (
          <code className="rounded-md bg-sunken px-3 py-2 font-mono text-base font-bold tracking-wide break-all sm:text-lg sm:tracking-wider">{code}</code>
        ) : (
          <Button variant="quiet" onClick={() => setShown(true)}>
            Show recovery code
          </Button>
        )}
        <Button variant="quiet" onClick={() => void copyText(code).then(setCopied)}>
          Copy code
        </Button>
        <p role="status" className="text-muted">
          {copied === true && 'Copied.'}
          {copied === false && 'Copying is blocked here. Show the code and write it down.'}
        </p>
      </div>
    </div>
  );
}

/** Brings a player from another device into this browser. */
export function AddPlayer({ onAdded }: { onAdded: (key: string) => void }) {
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = event.currentTarget;
    const code = String(new FormData(form).get('code')).trim();
    if (!code) return setError('Type or paste your recovery code.');
    setBusy(true);
    await connect();
    const reply = await send('profile:recover', { code });
    setBusy(false);
    if (!reply.ok) return setError(reply.message);
    rememberProfile(reply.data);
    form.reset();
    onAdded(reply.data.key);
  };

  return (
    <form onSubmit={(event) => void submit(event)} className="flex flex-wrap items-start gap-3" noValidate>
      <Field
        label="Recovery code"
        name="code"
        hint="It starts with QGC. Dashes and spaces do not matter."
        error={error}
        autoComplete="off"
        autoCapitalize="characters"
        spellCheck={false}
        onChange={() => setError(null)}
        className="min-w-0 flex-1 basis-72 [&_input]:font-mono [&_input]:uppercase"
      />
      <Button type="submit" variant="quiet" disabled={busy} className="sm:mt-[1.875rem]">
        {busy ? 'Checking…' : 'Add player'}
      </Button>
    </form>
  );
}
