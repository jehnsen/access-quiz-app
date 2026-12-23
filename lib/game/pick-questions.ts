import type { Question } from './types';

/** Picks questions at random, using ones the room has not seen before first. */
export function pickQuestions(
  pool: readonly Question[],
  count: number,
  usedIds: ReadonlySet<string>,
  random: () => number,
): Question[] {
  const shuffle = (questions: Question[]): Question[] => {
    for (let i = questions.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [questions[i], questions[j]] = [questions[j]!, questions[i]!];
    }
    return questions;
  };
  const fresh = shuffle(pool.filter((question) => !usedIds.has(question.id)));
  const seen = shuffle(pool.filter((question) => usedIds.has(question.id)));
  return shuffle([...fresh, ...seen].slice(0, count));
}
