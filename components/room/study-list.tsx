import { Difficulty } from '@/components/ui/difficulty';
import type { RecapEntry } from '@/lib/game/progress';

function Lesson({ entry }: { entry: RecapEntry }) {
  const { category, difficulty, question, correctAnswer, explanation, answer } = entry;
  return (
    <li className="panel p-4 sm:p-5">
      <p className="mb-1.5 flex flex-wrap gap-x-4 text-sm text-muted">
        <span>{category}</span>
        <Difficulty level={difficulty} />
      </p>
      <p className="font-semibold">{question}</p>
      <p className="mt-2 font-display text-2xl leading-tight">{correctAnswer}</p>
      <p className="mt-2">{explanation}</p>
      {!answer?.correct && (
        <p className="mt-2 text-muted">{answer ? `You typed “${answer.text}”.` : 'You did not answer.'}</p>
      )}
    </li>
  );
}

/** The learning part: what you missed first, with the reason. */
export function StudyList({ recap }: { recap: readonly RecapEntry[] }) {
  const missed = recap.filter(({ answer }) => !answer?.correct);
  const known = recap.filter(({ answer }) => answer?.correct);
  if (recap.length === 0) return null;
  return (
    <section aria-labelledby="study-title">
      <h2 id="study-title" className="mb-3 font-display text-2xl">
        {missed.length > 0 ? 'Worth another look' : 'You got every question right'}
      </h2>
      {missed.length > 0 && (
        <ul className="grid items-start gap-3 md:grid-cols-2">
          {missed.map((entry) => (
            <Lesson key={entry.roundIndex} entry={entry} />
          ))}
        </ul>
      )}
      {known.length > 0 && (
        <details className="mt-3">
          <summary className="min-h-11 content-center font-bold">
            {known.length === 1 ? 'The one you got right' : `The ${known.length} you got right`}
          </summary>
          <ul className="mt-2 grid items-start gap-3 md:grid-cols-2">
            {known.map((entry) => (
              <Lesson key={entry.roundIndex} entry={entry} />
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
