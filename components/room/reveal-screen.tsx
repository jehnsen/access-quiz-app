import { Icon } from '@/components/ui/icon';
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
    <main className="mx-auto w-full max-w-7xl flex-1 space-y-5 px-3 py-4 sm:px-6 sm:py-6">
      {mine && (
        <p
          className={`flex animate-pop items-center gap-3 rounded-md border px-4 py-3 text-xl font-extrabold ${mine.good ? 'border-good bg-good-bg' : 'border-hairline bg-surface'}`}
        >
          {mine.good && <Icon name="check" className="size-6 text-good" />}
          {mine.text}
        </p>
      )}
      <section className="stage cut-28 p-5 sm:p-8">
        <p className="text-lg text-stage-muted sm:text-xl">{reveal.question}</p>
        <h1 className="mt-2 font-display text-[clamp(2.25rem,7vw,5.5rem)] leading-[1.05] text-marigold">
          <span className="sr-only">Answer: </span>
          {reveal.correctAnswer}
        </h1>
        <div className="mt-5 flex gap-3.5 border-t border-stage-line pt-5 sm:gap-5">
          <Icon name="book" className="mt-0.5 size-6 text-stage-muted sm:mt-1 sm:size-7" />
          <p className="max-w-[60ch] text-lg sm:text-2xl">{reveal.explanation}</p>
        </div>
      </section>
      {!mine && reveal.skipped && <p className="text-xl font-extrabold">Skipped. No points for anyone.</p>}
      <section aria-labelledby="answers-title">
        <h2 id="answers-title" className="mb-3 font-display text-2xl">
          {reveal.answers.length === 0 ? 'Nobody answered' : 'What everyone said'}
        </h2>
        <AnswerList reveal={reveal} youId={you.id} hostConnection={you.isHost ? connection : undefined} />
      </section>
    </main>
  );
}
