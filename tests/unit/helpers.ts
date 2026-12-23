import type { Question } from '../../lib/game/types';

export function makeQuestion(id: string, overrides: Partial<Question> = {}): Question {
  return {
    id,
    category: 'Test',
    question: `Question ${id}?`,
    type: 'text',
    answers: [`answer ${id}`],
    explanation: `Because ${id}.`,
    difficulty: 'easy',
    ...overrides,
  };
}
