import { z } from 'zod';
import { parseCsv } from './csv';
import { canonicalNumber, normalizeText } from './normalize';
import { MAX_ANSWER_LENGTH } from './settings';
import type { Question, QuestionPack } from './types';

export const MIN_PACK_QUESTIONS = 5;
export const MAX_PACK_QUESTIONS = 200;
/** Upper bound for an uploaded or pasted pack, in characters. */
export const MAX_PACK_CHARACTERS = 200_000;
export const CUSTOM_PACK_ID = 'custom';
export const CSV_COLUMNS = [
  'question',
  'answers',
  'explanation',
  'type',
  'category',
  'difficulty',
  'reject',
  'units',
] as const;

export type PackFormat = 'json' | 'csv';

export interface PackError {
  /** "Question 3" or "Row 4"; empty when the problem is the file itself. */
  where: string;
  message: string;
}

export type PackParseResult = { ok: true; pack: QuestionPack } | { ok: false; errors: PackError[] };

const requiredText = (label: string, max: number) =>
  z
    .string({ error: `${label} is missing` })
    .trim()
    .min(1, `${label} is empty`)
    .max(max, `${label} is longer than ${max} characters`);

// People naturally write 360 rather than "360" in JSON.
const listItem = (label: string) =>
  z
    .union([z.string(), z.number()], { error: `${label} must contain only text or numbers` })
    .transform(String)
    .pipe(requiredText(`An entry in ${label}`, MAX_ANSWER_LENGTH));

const list = (label: string) =>
  z
    .array(listItem(label), {
      error: (issue) => (issue.input === undefined ? `${label} is missing` : `${label} must be a list`),
    })
    .max(30, `${label} has more than 30 entries`);

export const questionSchema = z
  .object({
    id: requiredText('id', 64),
    category: requiredText('category', 60),
    question: requiredText('question', 300),
    type: z.enum(['text', 'number'], { error: 'type must be "text" or "number"' }),
    answers: list('answers').min(1, 'answers needs at least one accepted answer'),
    reject: list('reject').optional(),
    units: list('units').optional(),
    explanation: requiredText('explanation', 400),
    difficulty: z.enum(['easy', 'medium', 'hard'], { error: 'difficulty must be "easy", "medium" or "hard"' }),
  })
  .superRefine((question, context) => {
    const { type, answers, reject = [], units } = question;
    const report = (message: string) => context.addIssue({ code: 'custom', message });

    if (type === 'number') {
      if (!answers.some((answer) => canonicalNumber(answer, units) !== null)) {
        report('type is "number" but none of the answers is a number');
      }
      return;
    }
    const accepted = new Set(answers.map(normalizeText));
    for (const entry of [...answers, ...reject]) {
      if (!normalizeText(entry)) report(`"${entry}" has no letters or digits, so nobody could match it`);
    }
    for (const entry of reject) {
      if (accepted.has(normalizeText(entry))) report(`"${entry}" is listed in both answers and reject`);
    }
  }) satisfies z.ZodType<Question, unknown>;

export const packSchema = z.object({
  id: z.string().regex(/^[a-z0-9-]+$/, 'Pack id may only use a-z, 0-9 and dashes'),
  name: requiredText('name', 60),
  description: requiredText('description', 200),
  questions: z.array(questionSchema).min(MIN_PACK_QUESTIONS).max(MAX_PACK_QUESTIONS),
}) satisfies z.ZodType<QuestionPack, unknown>;

interface RawPack {
  name: string | undefined;
  rows: { where: string; value: unknown }[];
}

function readJson(content: string): RawPack | PackError {
  let data: unknown;
  try {
    data = JSON.parse(content.replace(/^\uFEFF/, ''));
  } catch (error) {
    return { where: '', message: `This is not valid JSON. ${error instanceof Error ? error.message : ''}`.trim() };
  }
  const wrapper = typeof data === 'object' && data !== null && 'questions' in data ? data : null;
  const questions = wrapper ? wrapper.questions : data;
  if (!Array.isArray(questions)) {
    return { where: '', message: 'Expected a list of questions, or an object with a "questions" list.' };
  }
  return {
    name: wrapper && 'name' in wrapper && typeof wrapper.name === 'string' ? wrapper.name : undefined,
    rows: questions.map((value: unknown, i) => ({ where: `Question ${i + 1}`, value })),
  };
}

const LIST_COLUMNS: ReadonlySet<string> = new Set(['answers', 'reject', 'units']);

function readCsv(content: string): RawPack | PackError {
  let table: string[][];
  try {
    table = parseCsv(content);
  } catch (error) {
    return { where: '', message: error instanceof Error ? error.message : 'This CSV could not be read.' };
  }
  const header = (table[0] ?? []).map((name) => name.toLowerCase());
  const missing = ['question', 'answers', 'explanation'].filter((name) => !header.includes(name));
  if (missing.length > 0) {
    return { where: 'Row 1', message: `The header row is missing: ${missing.join(', ')}.` };
  }
  const rows = table.slice(1).flatMap((cells, i) => {
    if (cells.every((cell) => cell === '')) return [];
    const value: Record<string, unknown> = {};
    header.forEach((name, column) => {
      const cell = cells[column] ?? '';
      if (cell === '') return;
      value[name] = LIST_COLUMNS.has(name) ? cell.split('|').map((part) => part.trim()).filter(Boolean) : cell;
      if (name === 'type' || name === 'difficulty') value[name] = cell.toLowerCase();
    });
    return [{ where: `Row ${i + 2}`, value }];
  });
  return { name: undefined, rows };
}

/** Validates a pack pasted or uploaded by a host. Never throws. */
export function parseCustomPack(input: { format: PackFormat; name: string; content: string }): PackParseResult {
  if (input.content.length > MAX_PACK_CHARACTERS) {
    return { ok: false, errors: [{ where: '', message: `The pack is too large (limit ${MAX_PACK_CHARACTERS.toLocaleString('en-US')} characters).` }] };
  }
  const raw = input.format === 'json' ? readJson(input.content) : readCsv(input.content);
  if ('message' in raw) return { ok: false, errors: [raw] };

  const errors: PackError[] = [];
  const questions: Question[] = [];
  if (raw.rows.length < MIN_PACK_QUESTIONS || raw.rows.length > MAX_PACK_QUESTIONS) {
    errors.push({
      where: '',
      message: `A pack needs ${MIN_PACK_QUESTIONS} to ${MAX_PACK_QUESTIONS} questions; this one has ${raw.rows.length}.`,
    });
  }
  const seenIds = new Map<string, string>();
  for (const [i, { where, value }] of raw.rows.slice(0, MAX_PACK_QUESTIONS).entries()) {
    if (typeof value !== 'object' || value === null || Array.isArray(value)) {
      errors.push({ where, message: 'Expected an object with question, answers and explanation.' });
      continue;
    }
    const defaults = { id: `custom-${i + 1}`, category: 'Custom', type: 'text', difficulty: 'medium' };
    const parsed = questionSchema.safeParse({ ...defaults, ...value });
    if (!parsed.success) {
      errors.push(...parsed.error.issues.map((issue) => ({ where, message: issue.message })));
      continue;
    }
    const duplicateOf = seenIds.get(parsed.data.id);
    if (duplicateOf) errors.push({ where, message: `id "${parsed.data.id}" is already used by ${duplicateOf}` });
    seenIds.set(parsed.data.id, where);
    questions.push(parsed.data);
  }
  if (errors.length > 0) return { ok: false, errors };

  const name = (input.name.trim() || raw.name?.trim() || 'Custom pack').slice(0, 60);
  return {
    ok: true,
    pack: { id: CUSTOM_PACK_ID, name, description: 'Uploaded for this room only.', questions },
  };
}
