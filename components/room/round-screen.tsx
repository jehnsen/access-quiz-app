'use client';

import { useRemainingMs } from '@/components/client/clock';
import { AnswerForm } from './answer-form';
import { BulbTimer } from './bulb-timer';
import { PlayerChips } from './player-chips';
import type { ScreenProps } from './room';

function CountdownNumber({ snapshot, receivedAt }: Pick<ScreenProps, 'snapshot' | 'receivedAt'>) {
  const remainingMs = useRemainingMs(snapshot.timer, receivedAt, snapshot.paused);
  const count = Math.max(1, Math.ceil(remainingMs / 1000));
  return (
    <p key={count} aria-hidden className="animate-pop font-display text-[clamp(6rem,26vw,15rem)] leading-none text-marigold">
      {count}
    </p>
  );
}

/** Countdown, question and lock share one screen so the answer box keeps focus. */
export function RoundScreen(props: ScreenProps) {
  const { connection, snapshot, receivedAt, online } = props;
  const { phase, paused, round, players, you, settings } = snapshot;
  if (!round) return null;

  const playing = players.filter(({ waiting }) => !waiting);
  // The host's screen is the shared one, so its question is set larger.
  const presenting = you.isHost && !you.isPlayer;
  const questionSize = presenting ? 'text-[clamp(1.75rem,5.6vw,6rem)]' : 'text-[clamp(1.5rem,4.2vw,3.5rem)]';

  return (
    <main className="mx-auto flex w-full max-w-7xl flex-1 flex-col gap-4 px-3 pb-4 sm:gap-6 sm:px-6">
      <section className={`stage flex flex-col rounded-xl p-4 sm:p-8 ${presenting ? 'flex-1' : 'sm:min-h-[22rem]'}`}>
        <div className="mb-3 flex flex-wrap justify-between gap-x-4 text-lg text-stage-muted">
          <p className="font-bold">
            Question {round.index + 1} of {round.total}
          </p>
          {round.question && (
            <p>
              {round.question.category}, {round.question.difficulty}
            </p>
          )}
        </div>

        {phase === 'countdown' ? (
          <div className="grid flex-1 place-items-center py-4 text-center">
            <h1 className="text-2xl font-extrabold">{paused ? 'Paused' : 'Get ready'}</h1>
            <CountdownNumber snapshot={snapshot} receivedAt={receivedAt} />
          </div>
        ) : (
          <>
            <BulbTimer
              timer={snapshot.timer}
              receivedAt={receivedAt}
              paused={paused}
              seconds={settings.secondsPerQuestion}
              running={phase === 'question'}
            />
            <div className="flex flex-1 flex-col justify-center py-5 sm:py-8">
              <h1 className={`text-pretty font-extrabold leading-[1.12] ${questionSize}`}>
                {round.question?.text ?? 'Paused. The question is hidden until the host resumes.'}
              </h1>
              {round.question?.type === 'number' && <p className="mt-3 text-lg text-stage-muted">Answer with a number.</p>}
            </div>
          </>
        )}

        {phase === 'locked' && (
          <p className="font-display text-2xl text-marigold sm:text-3xl">Answers locked</p>
        )}
      </section>

      {you.isPlayer &&
        (you.waiting ? (
          <p className="rounded-xl bg-surface p-4 text-lg">
            <strong>You are in.</strong> This question is already running, so you play from the next one.
          </p>
        ) : (
          <AnswerForm key={round.index} connection={connection} snapshot={snapshot} online={online} />
        ))}

      {phase !== 'countdown' && (
        <section aria-labelledby="answered-title">
          <h2 id="answered-title" className="mb-2 font-bold">
            {round.answeredIds.length} of {playing.length} answered
          </h2>
          <PlayerChips players={players} youId={you.id} answeredIds={round.answeredIds} />
        </section>
      )}
    </main>
  );
}
