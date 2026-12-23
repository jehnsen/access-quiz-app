'use client';

import { useDeferredValue, useMemo, useState, type ChangeEvent } from 'react';
import type { RoomConnection } from '@/components/client/room-connection';
import { Button } from '@/components/ui/button';
import { Dialog } from '@/components/ui/dialog';
import { ChoiceGroup, Field } from '@/components/ui/field';
import { CSV_COLUMNS, MAX_PACK_CHARACTERS, parseCustomPack, type PackError, type PackFormat } from '@/lib/game/packs';
import type { Question } from '@/lib/game/types';

const EXAMPLES: Record<PackFormat, string> = {
  csv: `${CSV_COLUMNS.join(',')}
What splits a heavy nucleus?,fission|nuclear fission,Fusion joins nuclei; fission splits them.,text,Science,medium,fusion,
Degrees in a full circle?,360,A half turn is 180.,number,Math,easy,180,degrees|°`,
  json: `[
  {
    "category": "Science",
    "question": "What splits a heavy nucleus?",
    "type": "text",
    "answers": ["fission", "nuclear fission"],
    "reject": ["fusion"],
    "explanation": "Fusion joins nuclei; fission splits them.",
    "difficulty": "medium"
  }
]`,
};

const MAX_SHOWN_ERRORS = 20;

function Errors({ errors }: { errors: PackError[] }) {
  return (
    <div role="alert" className="rounded-md border border-bad bg-bad-bg p-4">
      <p className="font-bold">
        {errors.length === 1 ? '1 thing to fix' : `${errors.length} things to fix`}
      </p>
      <ul className="mt-2 space-y-1">
        {errors.slice(0, MAX_SHOWN_ERRORS).map(({ where, message }, i) => (
          <li key={i}>
            {where && <strong>{where}: </strong>}
            {message}
          </li>
        ))}
      </ul>
      {errors.length > MAX_SHOWN_ERRORS && <p className="mt-2">Fix these first to see the rest.</p>}
    </div>
  );
}

function Preview({ questions }: { questions: Question[] }) {
  const [showAnswers, setShowAnswers] = useState(false);
  return (
    <section aria-labelledby="preview-title">
      <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
        <h3 id="preview-title" className="font-bold text-good">
          <span aria-hidden>✓ </span>
          {questions.length} questions ready
        </h3>
        <label className="flex min-h-11 items-center gap-2 font-semibold">
          <input
            type="checkbox"
            className="size-5 accent-marigold"
            checked={showAnswers}
            onChange={(event) => setShowAnswers(event.target.checked)}
          />
          Show answers
        </label>
      </div>
      <ol
        tabIndex={0}
        aria-label="Question preview"
        className="max-h-64 list-decimal divide-y divide-hairline overflow-y-auto rounded-md border border-hairline bg-surface py-1 pr-4 pl-11"
      >
        {questions.map(({ id, question, answers, reject = [], category, difficulty, type }) => (
          <li key={id} className="py-2">
            <p className="font-semibold">{question}</p>
            <p className="text-sm text-muted">
              {category}, {difficulty}, {type} answer
            </p>
            {showAnswers && (
              <p className="text-sm">
                Accepts {answers.join(' / ')}
                {reject.length > 0 && `. Refuses ${reject.join(' / ')}`}
              </p>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

interface PackDialogProps {
  connection: RoomConnection;
  onClose: () => void;
}

export function PackDialog({ connection, onClose }: PackDialogProps) {
  const [format, setFormat] = useState<PackFormat>('csv');
  const [name, setName] = useState('');
  const [content, setContent] = useState('');
  const [failure, setFailure] = useState<PackError[] | null>(null);
  const [sending, setSending] = useState(false);

  // The same check runs again on the server; this one is for quick feedback.
  const deferred = useDeferredValue(content);
  const result = useMemo(
    () => (deferred.trim() ? parseCustomPack({ format, name: '', content: deferred }) : null),
    [format, deferred],
  );

  const edit = (text: string) => {
    setContent(text);
    setFailure(null);
  };

  const openFile = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;
    if (file.size > MAX_PACK_CHARACTERS * 4) {
      edit('');
      setFailure([{ where: file.name, message: 'This file is too large to be a question pack.' }]);
      return;
    }
    setFormat(file.name.toLowerCase().endsWith('.json') ? 'json' : 'csv');
    if (!name) setName(file.name.replace(/\.[^.]+$/, ''));
    edit(await file.text());
  };

  const submit = async () => {
    setSending(true);
    const reply = await connection.host('host:pack', { format, name, content });
    setSending(false);
    if (reply.ok) onClose();
    else setFailure(reply.packErrors ?? [{ where: '', message: reply.message }]);
  };

  const errors = failure ?? (result && !result.ok ? result.errors : null);

  return (
    <Dialog title="Use your own questions" onClose={onClose} wide>
      <div className="space-y-5">
        <p className="text-muted">
          The pack stays in this room and disappears with it. You need at least 5 questions.
        </p>
        <Field label="Pack name" value={name} maxLength={60} placeholder="Custom pack" onChange={(event) => setName(event.target.value)} />
        <div className="grid gap-5 sm:grid-cols-2">
          <ChoiceGroup
            legend="Format"
            name="format"
            className="grid-cols-2"
            value={format}
            options={[
              { value: 'csv', label: 'CSV' },
              { value: 'json', label: 'JSON' },
            ]}
            onChange={setFormat}
          />
          <div>
            <label htmlFor="pack-file" className="mb-1.5 block font-bold">
              Open a file
            </label>
            <input
              id="pack-file"
              type="file"
              accept=".json,.csv,.tsv,.txt"
              onChange={(event) => void openFile(event)}
              className="w-full file:mr-3 file:min-h-12 file:rounded-md file:border-0 file:bg-raised file:px-4 file:font-bold file:text-ink"
            />
          </div>
        </div>
        <div>
          <label htmlFor="pack-content" className="mb-1.5 block font-bold">
            Or paste it here
          </label>
          <textarea
            id="pack-content"
            rows={7}
            spellCheck={false}
            value={content}
            onChange={(event) => edit(event.target.value)}
            className="w-full rounded-md border border-line bg-field p-3 font-mono text-sm"
          />
          <details className="mt-1">
            <summary className="min-h-11 content-center font-semibold">What should it look like?</summary>
            <p className="mt-1 text-muted">
              {format === 'csv'
                ? 'The first row names the columns. Only question, answers and explanation are required. Separate several answers with |. Cells copied from Excel work too.'
                : 'A list of questions. Only question, answers and explanation are required.'}
            </p>
            <pre tabIndex={0} aria-label="Example" className="mt-2 overflow-x-auto rounded-md bg-sunken p-3 text-sm">
              {EXAMPLES[format]}
            </pre>
          </details>
        </div>

        {errors ? <Errors errors={errors} /> : result?.ok && <Preview questions={result.pack.questions} />}

        <div className="flex flex-wrap justify-end gap-3">
          <Button variant="quiet" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={!result?.ok || sending} onClick={() => void submit()}>
            {sending ? 'Adding…' : 'Use this pack'}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
