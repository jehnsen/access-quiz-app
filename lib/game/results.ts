import type { Award } from './awards';
import type { Standing } from './scoring';

export type NamedAward = Award & { nickname: string };

export interface ResultsSummary {
  packName: string;
  questionCount: number;
  standings: Standing[];
  awards: NamedAward[];
}

export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** What an award is called, and what earned it. */
export function describeAward(award: Award): { title: string; detail: string } {
  switch (award.kind) {
    case 'fastest':
      return { title: 'Fastest finger', detail: `“${award.text}” in ${formatSeconds(award.responseMs)}` };
    case 'streak':
      return { title: 'Hot streak', detail: `${award.streak} right in a row` };
    case 'buzzer':
      return { title: 'Just in time', detail: `“${award.text}” with ${formatSeconds(award.spareMs)} to spare` };
    case 'close':
      return { title: 'So close', detail: `“${award.text}”, not ${award.correctAnswer}` };
    case 'confident':
      return {
        title: 'Confidently wrong',
        detail: `“${award.text}” in ${formatSeconds(award.responseMs)}, not ${award.correctAnswer}`,
      };
  }
}

/** Plain text that survives being pasted into a Teams message. */
export function formatResults({ packName, questionCount, standings, awards }: ResultsSummary): string {
  const questions = `${questionCount} ${questionCount === 1 ? 'question' : 'questions'}`;
  const lines = [`QuizGC results: ${packName} (${questions})`, ''];
  for (const { rank, nickname, score, correctCount } of standings) {
    lines.push(`${rank}. ${nickname} - ${score.toLocaleString('en-US')} pts (${correctCount}/${questionCount} correct)`);
  }
  if (standings.length === 0) lines.push('Nobody played this one.');
  if (awards.length > 0) {
    lines.push('', 'Awards');
    for (const award of awards) {
      const { title, detail } = describeAward(award);
      lines.push(`${title}: ${award.nickname}, ${detail}`);
    }
  }
  return lines.join('\n');
}
