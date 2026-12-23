import type { Standing } from './scoring';

export interface ResultsSummary {
  packName: string;
  questionCount: number;
  standings: Standing[];
  fastest: { nickname: string; responseMs: number; text: string } | null;
}

export function formatSeconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)}s`;
}

/** Plain text that survives being pasted into a Teams message. */
export function formatResults({ packName, questionCount, standings, fastest }: ResultsSummary): string {
  const questions = `${questionCount} ${questionCount === 1 ? 'question' : 'questions'}`;
  const lines = [`QuizGC results: ${packName} (${questions})`, ''];
  for (const { rank, nickname, score, correctCount } of standings) {
    lines.push(`${rank}. ${nickname} - ${score.toLocaleString('en-US')} pts (${correctCount}/${questionCount} correct)`);
  }
  if (standings.length === 0) lines.push('Nobody played this one.');
  if (fastest) {
    lines.push('', `Fastest correct answer: ${fastest.nickname}, ${formatSeconds(fastest.responseMs)} ("${fastest.text}")`);
  }
  return lines.join('\n');
}
