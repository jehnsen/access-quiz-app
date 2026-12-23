'use client';

import { useEffect, useEffectEvent, useMemo, useRef } from 'react';
import { useReachedMark } from '@/components/client/clock';
import { playSound } from '@/components/client/sound';
import { Icon } from '@/components/ui/icon';
import type { RevealView } from '@/types/events';
import { AnswerList } from './answer-list';
import { INTRO_MS, planShow, type RevealShow } from './reveal-show';
import type { ScreenProps } from './room';

function verdict(reveal: RevealView, youId: string): { text: string; good: boolean } {
  const mine = reveal.answers.find(({ playerId }) => playerId === youId);
  if (reveal.skipped) return { text: 'The host skipped this one. No points for anyone.', good: false };
  if (!mine) return { text: 'You did not answer this one.', good: false };
  if (!mine.correct) return { text: mine.close ? 'So close! Not quite right.' : 'Not this time.', good: false };
  return { text: `Correct! You get ${mine.points.toLocaleString('en-US')} points.`, good: true };
}

/** A pop per answer, a chord when the answer lands, and your own verdict when your answer comes in. */
function useShowSounds(show: RevealShow, reached: number, youId: string, skipped: boolean): void {
  const previous = useRef<number | null>(null);
  const play = useEffectEvent(() => {
    const before = previous.current;
    previous.current = reached;
    // Arriving mid-show, after a refresh, plays nothing for what already happened.
    if (before === null || reached <= before || skipped) return;
    const arrived = show.answers.filter(({ at }) => at > before && at <= reached);
    const mine = arrived.find(({ answer }) => answer.playerId === youId);
    if (mine) playSound(mine.answer.correct ? 'correct' : 'wrong');
    else if (show.answerAt > before && show.answerAt <= reached) playSound('land');
    else if (arrived.length > 0) playSound('pop');
  });
  useEffect(() => play(), [reached]);
}

/** Three lights chasing each other while the answer is on its way. */
function Drumroll() {
  return (
    <span aria-hidden className="flex gap-1.5">
      {[0, 1, 2].map((i) => (
        <span key={i} className="h-3 w-5 -skew-x-20 animate-chase" style={{ animationDelay: `${i * 400}ms` }} />
      ))}
    </span>
  );
}

export function RevealScreen({ connection, snapshot, receivedAt }: ScreenProps) {
  const { reveal, you, timer, paused } = snapshot;
  const show = useMemo(() => planShow(reveal?.answers ?? [], reveal?.skipped ?? true), [reveal]);
  const reached = useReachedMark(timer, receivedAt, paused, show.marks);
  useShowSounds(show, reached, you.id, reveal?.skipped ?? true);
  if (!reveal) return null;

  const shown = show.answers.filter(({ at }) => at <= reached).map(({ answer }) => answer);
  const landed = reached >= show.answerAt;
  // Your verdict waits for your answer to come in, or for the answer if you gave none.
  const yourTurn = show.answers.find(({ answer }) => answer.playerId === you.id)?.at ?? show.answerAt;
  const mine = you.isPlayer && !you.waiting && reached >= yourTurn ? verdict(reveal, you.id) : null;
  const display = 'mt-2 font-display text-[clamp(2.25rem,7vw,5.5rem)] leading-[1.05]';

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
        {landed ? (
          <>
            <h1 key="answer" className={`animate-pop text-marigold ${display}`}>
              <span className="sr-only">Answer: </span>
              {reveal.correctAnswer}
            </h1>
            <div className="mt-5 flex animate-pop gap-3.5 border-t border-stage-line pt-5 sm:gap-5">
              <Icon name="book" className="mt-0.5 size-6 text-stage-muted sm:mt-1 sm:size-7" />
              <p className="max-w-[60ch] text-lg sm:text-2xl">{reveal.explanation}</p>
            </div>
          </>
        ) : (
          <h1 key="waiting" className={`flex flex-wrap items-center gap-x-5 text-stage-muted ${display}`}>
            The answer is
            <Drumroll />
          </h1>
        )}
      </section>
      {!mine && reveal.skipped && <p className="text-xl font-extrabold">Skipped. No points for anyone.</p>}
      <section aria-labelledby="answers-title">
        <h2 id="answers-title" className="mb-3 font-display text-2xl">
          {reveal.answers.length === 0 ? 'Nobody answered' : 'What everyone said'}
        </h2>
        <AnswerList
          reveal={reveal}
          youId={you.id}
          hostConnection={you.isHost ? connection : undefined}
          shown={shown}
          showBlanks={reveal.skipped || reached >= INTRO_MS}
        />
      </section>
    </main>
  );
}
