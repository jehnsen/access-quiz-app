import type { RoomSnapshot } from '@/types/events';

function announcement({ phase, paused, round, reveal, standings, you, timer, settings }: RoomSnapshot): string {
  if (paused) return 'The game is paused.';
  const me = standings.find(({ playerId }) => playerId === you.id);
  const leader = standings[0];
  const place = me ? ` You are in place ${me.rank} with ${me.score} points.` : '';

  switch (phase) {
    case 'lobby':
      return 'You are in the lobby.';
    case 'countdown':
      return round && timer ? `Question ${round.index + 1} of ${round.total} is coming up.` : '';
    case 'question':
      return round?.question ? `${round.question.text} You have ${settings.secondsPerQuestion} seconds.` : '';
    case 'locked':
      return 'Answers are locked.';
    case 'reveal': {
      if (!reveal) return '';
      const mine = reveal.answers.find(({ playerId }) => playerId === you.id);
      const verdict = mine ? (mine.correct ? ` You were correct, plus ${mine.points} points.` : ' You were wrong.') : '';
      return `The answer is ${reveal.correctAnswer}.${verdict}`;
    }
    case 'leaderboard':
      return `Leaderboard.${leader ? ` ${leader.nickname} leads with ${leader.score} points.` : ''}${place}`;
    case 'finished':
      return `The game is over.${leader ? ` ${leader.nickname} finished first with ${leader.score} points.` : ''}${place}`;
  }
}

/** Tells screen-reader users about round changes they cannot see. */
export function Announcer({ snapshot }: { snapshot: RoomSnapshot }) {
  return (
    <p role="status" className="sr-only" data-testid="announcer">
      {announcement(snapshot)}
    </p>
  );
}
