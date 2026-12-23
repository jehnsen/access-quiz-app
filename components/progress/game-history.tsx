import { correctCount, isWin, xpOf, type SavedGame } from '@/lib/game/progress';

const LAST_SHOWN = 10;
const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
const CELL = 'py-2.5 pr-4 last:pr-0';

export function GameHistory({ games }: { games: readonly SavedGame[] }) {
  const latest = games.slice(-LAST_SHOWN).reverse();
  return (
    // Focusable, so that the keyboard can scroll it on narrow screens.
    <div tabIndex={0} role="region" aria-labelledby="history-title" className="overflow-x-auto">
      <table className="w-full text-left whitespace-nowrap tabular-nums">
        <thead className="text-sm text-muted">
          <tr className="border-b border-hairline">
            {['Pack', 'Place', 'Score', 'Right', 'XP', 'Played'].map((heading) => (
              <th key={heading} scope="col" className={`font-semibold ${CELL}`}>
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {latest.map((game) => (
            <tr key={game.id} className="border-b border-hairline last:border-0">
              <th scope="row" className={`max-w-56 truncate font-semibold ${CELL}`}>
                {game.packName}
              </th>
              <td className={CELL}>
                {game.players > 1 ? `${game.rank} of ${game.players}` : 'Solo'}
                {isWin(game) && <strong className="ml-2 text-good">Won</strong>}
              </td>
              <td className={CELL}>{game.score.toLocaleString('en-US')}</td>
              <td className={CELL}>
                {correctCount(game)} of {game.questions}
              </td>
              <td className={CELL}>+{xpOf(game)}</td>
              <td className={`text-muted ${CELL}`}>{DAY.format(game.playedAt)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
