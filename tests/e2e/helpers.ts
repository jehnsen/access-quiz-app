import { readdirSync, readFileSync } from 'node:fs';
import { expect, test, type BrowserContext, type Page } from '@playwright/test';
import type { QuestionPack } from '../../lib/game/types';

const packs = readdirSync('data/packs').map(
  (file) => JSON.parse(readFileSync(`data/packs/${file}`, 'utf8')) as QuestionPack,
);
const answers = new Map(packs.flatMap(({ questions }) => questions.map((each) => [each.question, each.answers[0]!])));

let named = 0;

/**
 * A nickname of this test's own. Names belong to the player who first used them,
 * on the whole server, and every test shares one server.
 */
export function nameFor(base: string): string {
  named += 1;
  return `${base}-${test.info().workerIndex}-${named}`;
}

/** `name` must be unique per test, because all tests share one server. */
export async function createRoom(page: Page, name = '', origin = ''): Promise<string> {
  await page.goto(`${origin}/`);
  await page.getByLabel('Room name (optional)').fill(name);
  await page.getByRole('button', { name: 'Create room' }).click();
  await page.waitForURL(name ? `**/room/${name.toUpperCase()}` : /\/room\/[A-Z0-9]{5}$/);
  await expect(page.getByRole('heading', { name: 'Set up the game' })).toBeVisible();
  return page.url();
}

export async function joinRoom(page: Page, url: string, nickname: string): Promise<void> {
  await page.goto(url);
  await page.getByLabel('Your nickname').fill(nickname);
  await page.getByLabel('Your nickname').press('Enter');
  await expect(page.getByRole('heading', { name: `You are in, ${nickname}` })).toBeVisible();
}

export async function chooseSettings(host: Page, pack: string, questions: number, seconds: number): Promise<void> {
  await host.getByRole('radio', { name: pack }).check({ force: true });
  const count = host.getByRole('group', { name: 'Number of questions' });
  await count.getByRole('radio', { name: String(questions), exact: true }).check({ force: true });
  const time = host.getByRole('group', { name: 'Seconds per question' });
  await time.getByRole('radio', { name: String(seconds), exact: true }).check({ force: true });
}

export async function openPlayers(context: BrowserContext, url: string, nicknames: string[]): Promise<Page[]> {
  return Promise.all(
    nicknames.map(async (nickname) => {
      const page = await context.newPage();
      await joinRoom(page, url, nickname);
      return page;
    }),
  );
}

/** Waits for the numbered question and returns its accepted answer. */
export async function waitForQuestion(page: Page, number: number, total = 5): Promise<string> {
  await expect(page.getByText(`Question ${number} of ${total}`, { exact: true })).toBeVisible({ timeout: 15_000 });
  await expect(page.getByRole('timer')).toBeVisible({ timeout: 15_000 });
  // Right after a resume the heading still says "Paused" until the next update arrives.
  const heading = page.getByRole('heading', { level: 1 });
  let question = '';
  await expect
    .poll(async () => answers.has((question = await heading.innerText())), {
      message: 'The heading should be a known question',
      timeout: 15_000,
    })
    .toBe(true);
  return answers.get(question)!;
}

export async function typeAnswer(page: Page, text: string): Promise<void> {
  // Typed without clicking first: the box must already have focus.
  await expect(page.getByLabel('Your answer')).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press('Enter');
  await expect(page.getByText(/^You answered in/)).toBeVisible();
}
