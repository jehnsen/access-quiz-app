import type { RevealView } from '@/types/events';
import { AnswerList } from './answer-list';
import type { ScreenProps } from './room';

function verdict(reveal: RevealView, youId: string): { text: string; good: boolean } {
  const mine = reveal.answers.find(({ playerId }) => playerId === youId);
  if (reveal.skipped) return { text: 'The host skipped this one. No points for anyone.', good: false };
  if (!mine) return { text: 'You did not answer this one.', good: false };
  if (!mine.correct) return { text: 'Not this time.', good: false };
  return { text: `Correct! You get ${mine.points.toLocaleString('en-US')} points.`, good: true };
}

export function RevealScreen({ connection, snapshot }: ScreenProps) {
  const { reveal, you } = snapshot;
  if (!reveal) return null;
  const mine = you.isPlayer && !you.waiting ? verdict(reveal, you.id) : null;

  return (
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-3 pb-6 sm:px-6">
      <section className="stage rounded-xl p-5 sm:p-8">
        <p className="text-lg text-stage-muted sm:text-xl">{reveal.question}</p>
        <h1 className="mt-3 font-display text-[clamp(2rem,7vw,5rem)] leading-[1.05] text-marigold">
          <span className="sr-only">Answer: </span>
          {reveal.correctAnswer}
        </h1>
        <p className="mt-4 max-w-[60ch] text-lg sm:text-2xl">{reveal.explanation}</p>
      </section>
      {mine && (
        <p className={`rounded-xl px-4 py-3 text-xl font-extrabold ${mine.good ? 'bg-good-bg' : 'bg-surface'}`}>{mine.text}</p>
      )}
      {!mine && reveal.skipped && <p className="text-xl font-extrabold">Skipped. No points for anyone.</p>}
      <section aria-labelledby="answers-title">
        <h2 id="answers-title" className="mb-3 text-2xl font-extrabold">
          {reveal.answers.length === 0 ? 'Nobody answered' : 'What everyone said'}
        </h2>
        <AnswerList reveal={reveal} youId={you.id} hostConnection={you.isHost ? connection : undefined} />
      </section>
    </main>
  );
}
