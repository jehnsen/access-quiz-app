'use client';

import dynamic from 'next/dynamic';
import { startTransition, useOptimistic, useState, type FormEvent } from 'react';
import type { RoomConnection } from '@/components/client/room-connection';
import { Button } from '@/components/ui/button';
import { ChoiceGroup, Field } from '@/components/ui/field';
import { NICKNAME_MAX } from '@/lib/game/nickname';
import { QUESTION_COUNTS, SECONDS_PER_QUESTION } from '@/lib/game/settings';
import type { Reply, RoomSnapshot, SettingsView } from '@/types/events';

// Loads the pack validator only for hosts who bring their own questions.
const PackDialog = dynamic(() => import('./pack-dialog').then((module) => module.PackDialog));

interface HostSettingsProps {
  connection: RoomConnection;
  snapshot: RoomSnapshot;
}

export function HostSettings({ connection, snapshot }: HostSettingsProps) {
  const { packs, players, you } = snapshot;
  // Show a choice at once. Each request is built on top of the choices still in
  // flight, so two quick clicks cannot undo each other.
  const [settings, showChoice] = useOptimistic(
    snapshot.settings,
    (current: SettingsView, patch: Partial<SettingsView>) => ({ ...current, ...patch }),
  );
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);

  const report = (reply: Reply<unknown>) => setError(reply.ok ? null : reply.message);
  const pack = packs.find(({ id }) => id === settings.packId);

  const change = (patch: Partial<SettingsView>) => {
    startTransition(async () => {
      showChoice(patch);
      const { packId, questionCount, secondsPerQuestion } = { ...settings, ...patch };
      report(await connection.host('host:settings', { packId, questionCount, secondsPerQuestion }));
    });
  };

  const playToo = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const nickname = String(new FormData(event.currentTarget).get('nickname'));
    const reply = await connection.host('host:play', { plays: true, nickname });
    setNameError(reply.ok ? null : reply.message);
  };

  return (
    <section aria-labelledby="settings-title" className="panel space-y-6 self-start p-5 sm:p-6">
      <h2 id="settings-title" className="font-display text-2xl">
        Set up the game
      </h2>

      <div>
        <ChoiceGroup
          legend="Question pack"
          name="pack"
          className="sm:grid-cols-2"
          value={settings.packId}
          options={packs.map(({ id, name, questionCount }) => ({
            value: id,
            label: (
              <span>
                {name}
                <span className="block font-medium text-muted">{questionCount} questions</span>
              </span>
            ),
          }))}
          onChange={(packId) => change({ packId })}
        />
        {pack && <p className="mt-2.5 text-muted">{pack.description}</p>}
        <button
          type="button"
          className="mt-2.5 min-h-11 font-bold underline decoration-2 underline-offset-4"
          onClick={() => setUploading(true)}
        >
          Use your own questions
        </button>
      </div>

      <ChoiceGroup
        legend="Number of questions"
        name="count"
        value={settings.questionCount}
        options={QUESTION_COUNTS.map((count) => ({
          value: count,
          label: count,
          disabled: count > (pack?.questionCount ?? 0),
        }))}
        onChange={(questionCount) => change({ questionCount })}
      />
      <ChoiceGroup
        legend="Seconds per question"
        name="seconds"
        value={settings.secondsPerQuestion}
        options={SECONDS_PER_QUESTION.map((seconds) => ({ value: seconds, label: seconds }))}
        onChange={(secondsPerQuestion) => change({ secondsPerQuestion })}
      />

      {settings.hostPlays ? (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-lg">
            You are playing as <strong>{you.nickname}</strong>.
          </p>
          <Button variant="quiet" onClick={() => void connection.host('host:play', { plays: false }).then(report)}>
            Only host
          </Button>
        </div>
      ) : (
        <form onSubmit={(event) => void playToo(event)} className="flex flex-wrap items-start gap-3" noValidate>
          <Field
            className="min-w-44 flex-1"
            label="Want to play too?"
            name="nickname"
            placeholder="Your nickname"
            hint="You will not see answers before anyone else."
            error={nameError}
            maxLength={NICKNAME_MAX}
            autoComplete="nickname"
            onChange={() => setNameError(null)}
          />
          <Button type="submit" variant="quiet" className="mt-[1.875rem]">
            Play too
          </Button>
        </form>
      )}

      <div>
        <Button
          className="min-h-16 w-full text-xl"
          disabled={!players.some(({ connected }) => connected)}
          onClick={() => void connection.host('host:control', { action: 'start' }).then(report)}
        >
          Start game
        </Button>
        {players.length === 0 && <p className="mt-2 text-muted">You need at least one player.</p>}
        {error && (
          <p role="alert" className="mt-2 font-semibold text-bad">
            {error}
          </p>
        )}
      </div>

      {uploading && <PackDialog connection={connection} onClose={() => setUploading(false)} />}
    </section>
  );
}
