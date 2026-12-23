import type { StandingView } from '@/types/events';
import { gapText } from './standings-list';

/** Where you stood after the last question. Absent until one has been scored. */
export function PlayerHud({ standings, youId }: { standings: readonly StandingView[]; youId: string }) {
  const me = standings.find(({ playerId }) => playerId === youId);
  if (!me) return null;
  const gap = gapText(standings, youId);
  return (
    <section aria-label="Your standing" className="panel p-4">
      <dl className="flex gap-8">
        {[
          ['Place', `${me.rank} of ${standings.length}`],
          ['Score', me.score.toLocaleString('en-US')],
          ['Streak', me.streak],
        ].map(([label, value]) => (
          <div key={label}>
            <dt className="text-sm text-muted">{label}</dt>
            <dd className="font-display text-2xl">{value}</dd>
          </div>
        ))}
      </dl>
      {gap && <p className="mt-2 text-sm text-muted">{gap}</p>}
    </section>
  );
}
