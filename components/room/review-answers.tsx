import type { RoomConnection } from '@/components/client/room-connection';
import type { RevealView } from '@/types/events';
import { AnswerList } from './answer-list';

interface ReviewAnswersProps {
  review: RevealView[];
  youId: string;
  connection: RoomConnection;
}

/** Host only: settle arguments about any earlier question. */
export function ReviewAnswers({ review, youId, connection }: ReviewAnswersProps) {
  if (review.length === 0) return null;
  return (
    <section aria-labelledby="review-title" className="panel p-5 sm:p-6">
      <h2 id="review-title" className="font-display text-xl">
        Review answers
      </h2>
      <p className="text-muted">Only you see this. Overrule an answer and every score updates.</p>
      <div className="mt-3 divide-y divide-hairline border-t border-hairline">
        {review.map((reveal) => (
          <details key={reveal.roundIndex}>
            <summary className="min-h-12 content-center py-2 font-bold">
              {reveal.roundIndex + 1}. {reveal.question} <span className="text-muted">({reveal.correctAnswer})</span>
            </summary>
            <div className="pt-2 pb-5">
              <AnswerList reveal={reveal} youId={youId} hostConnection={connection} />
            </div>
          </details>
        ))}
      </div>
    </section>
  );
}
