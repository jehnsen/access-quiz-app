import { describe, expect, it } from 'vitest';
import { parseCsv } from '../../lib/game/csv';
import { MAX_PACK_CHARACTERS, parseCustomPack } from '../../lib/game/packs';
import { makeQuestion } from './helpers';

const questions = (count = 5) => Array.from({ length: count }, (_, i) => makeQuestion(String(i)));
const json = (value: unknown) => parseCustomPack({ format: 'json', name: '', content: JSON.stringify(value) });
const csv = (content: string) => parseCustomPack({ format: 'csv', name: '', content });

function errorsOf(result: ReturnType<typeof parseCustomPack>): string[] {
  return result.ok ? [] : result.errors.map((error) => `${error.where}: ${error.message}`);
}

describe('parseCsv', () => {
  it('handles quotes, commas, escaped quotes and line breaks inside cells', () => {
    expect(parseCsv('a,b\r\n"x, y","say ""hi""\nthere"\n')).toEqual([
      ['a', 'b'],
      ['x, y', 'say "hi"\nthere'],
    ]);
  });

  it('reads tab-separated cells pasted from a spreadsheet', () => {
    expect(parseCsv('a\tb\nx, y\tz')).toEqual([
      ['a', 'b'],
      ['x, y', 'z'],
    ]);
  });

  it('reports an unclosed quote', () => {
    expect(() => parseCsv('a\n"oops')).toThrow(/never closed/);
  });
});

describe('custom JSON packs', () => {
  it('accepts a plain list or an object with a name', () => {
    expect(json(questions())).toMatchObject({ ok: true, pack: { id: 'custom', name: 'Custom pack' } });
    expect(json({ name: 'Finance night', questions: questions() })).toMatchObject({ pack: { name: 'Finance night' } });
  });

  it('fills optional fields and accepts bare numbers as answers', () => {
    const minimal = { question: 'Degrees in a circle?', answers: [360], type: 'number', explanation: 'A full turn.' };
    const result = json(Array.from({ length: 5 }, () => minimal));
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.pack.questions[0]).toMatchObject({
      id: 'custom-1',
      answers: ['360'],
      category: 'Custom',
      difficulty: 'medium',
    });
  });

  it('explains what is wrong and where', () => {
    const list: unknown[] = questions();
    list[1] = { ...makeQuestion('1'), answers: [] };
    list[2] = { ...makeQuestion('2'), type: 'choice' };
    list[3] = { ...makeQuestion('3'), explanation: undefined };
    list[4] = 'not a question';
    expect(errorsOf(json(list))).toEqual([
      'Question 2: answers needs at least one accepted answer',
      'Question 3: type must be "text" or "number"',
      'Question 4: explanation is missing',
      'Question 5: Expected an object with question, answers and explanation.',
    ]);
  });

  it('refuses questions that could never be judged properly', () => {
    const list = questions(5);
    list[0] = makeQuestion('0', { answers: ['???'] });
    list[1] = makeQuestion('1', { type: 'number', answers: ['many'] });
    list[2] = makeQuestion('2', { answers: ['The Moon'], reject: ['moon'] });
    list[3] = makeQuestion('4');
    expect(errorsOf(json(list))).toEqual([
      'Question 1: "???" has no letters or digits, so nobody could match it',
      'Question 2: type is "number" but none of the answers is a number',
      'Question 3: "moon" is listed in both answers and reject',
      'Question 5: id "4" is already used by Question 4',
    ]);
  });

  it('refuses broken JSON, wrong shapes and wrong sizes', () => {
    expect(errorsOf(parseCustomPack({ format: 'json', name: '', content: '{oops' }))[0]).toMatch(/not valid JSON/);
    expect(errorsOf(json({ hello: 1 }))[0]).toMatch(/Expected a list/);
    expect(errorsOf(json(questions(4)))[0]).toMatch(/this one has 4/);
    expect(errorsOf(json(questions(201)))[0]).toMatch(/this one has 201/);
    const huge = parseCustomPack({ format: 'json', name: '', content: ' '.repeat(MAX_PACK_CHARACTERS + 1) });
    expect(errorsOf(huge)[0]).toMatch(/too large/);
  });
});

describe('custom CSV packs', () => {
  const header = 'question,answers,explanation,type,category,difficulty,reject,units';
  const row = 'Degrees in a circle?,360,A full turn.,Number,Maths,Easy,180,degrees|°';

  it('reads lists separated by | and ignores blank lines', () => {
    const result = csv([header, row, row, '', row, row, row, ''].join('\n'));
    expect(result).toMatchObject({ ok: true });
    expect(result.ok && result.pack.questions).toHaveLength(5);
    expect(result.ok && result.pack.questions[0]).toMatchObject({
      type: 'number',
      difficulty: 'easy',
      units: ['degrees', '°'],
      reject: ['180'],
    });
  });

  it('points at the spreadsheet row', () => {
    const errors = errorsOf(csv([header, row, 'No answer?,,Because.', row, row, row].join('\n')));
    expect(errors).toEqual(['Row 3: answers is missing']);
  });

  it('names missing columns', () => {
    expect(errorsOf(csv('question,type\nHi?,text'))).toEqual(['Row 1: The header row is missing: answers, explanation.']);
  });
});
