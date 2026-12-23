import type { ScreenProps } from './room';
import { ReviewAnswers } from './review-answers';
import { StandingsList } from './standings-list';

export function LeaderboardScreen({ connection, snapshot }: ScreenProps) {
  const { standings, round, you, review } = snapshot;
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-3 pt-3 pb-6 sm:px-6">
      <div className="mb-5 flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="font-display text-3xl sm:text-5xl">Leaderboard</h1>
        {round && (
          <p className="text-lg text-muted">
            {round.total - round.index - 1 === 1 ? '1 question left' : `${round.total - round.index - 1} questions left`}
          </p>
        )}
      </div>
      {standings.length > 0 ? (
        <StandingsList standings={standings} youId={you.id} live />
      ) : (
        <p className="text-lg text-muted">No scores yet.</p>
      )}
      {review && <ReviewAnswers review={review} youId={you.id} connection={connection} />}
    </main>
  );
}
