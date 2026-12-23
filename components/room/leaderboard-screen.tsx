import type { ScreenProps } from './room';
import { ReviewAnswers } from './review-answers';
import { gapText, StandingsList } from './standings-list';

export function LeaderboardScreen({ connection, snapshot }: ScreenProps) {
  const { standings, round, you, review } = snapshot;
  const left = round ? round.total - round.index - 1 : 0;
  const gap = gapText(standings, you.id);
  return (
    <main className="mx-auto w-full max-w-5xl flex-1 space-y-5 px-3 py-6 sm:px-6 sm:py-8">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4">
        <h1 className="font-display text-4xl sm:text-6xl">Leaderboard</h1>
        <div className="flex flex-wrap gap-x-5 text-lg text-muted">
          {gap && <p>You are {gap}</p>}
          {round && <p>{left === 1 ? '1 question left' : `${left} questions left`}</p>}
        </div>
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
