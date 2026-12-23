import { randomInt } from 'node:crypto';
import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Page } from '@playwright/test';
import { chooseSettings, createRoom, joinRoom, nameFor, typeAnswer, waitForQuestion } from './helpers';

async function check(page: Page, screen: string): Promise<void> {
  const { violations } = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
    .analyze();
  const problems = violations.map(({ id, nodes }) => `${id}: ${nodes.map((node) => node.html).join(' | ')}`);
  expect(problems, screen).toEqual([]);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  expect(overflow, `${screen} scrolls sideways`).toBeLessThanOrEqual(0);
}

for (const theme of ['light', 'dark'] as const) {
  test(`every screen passes WCAG AA checks in ${theme} mode, host wide and player at 360px`, async ({ browser }) => {
    const options = { reducedMotion: 'reduce' as const };
    const wide = await browser.newContext({ ...options, viewport: { width: 1440, height: 810 } });
    const phone = await browser.newContext({ ...options, viewport: { width: 360, height: 640 } });
    for (const context of [wide, phone]) {
      await context.addInitScript((saved) => localStorage.setItem('quizgc:theme', saved), theme);
    }
    const host = await wide.newPage();
    const ana = await phone.newPage();
    const both = (screen: string) => Promise.all([check(host, `host ${screen}`), check(ana, `phone ${screen}`)]);

    await Promise.all([host.goto('/'), ana.goto('/')]);
    await both('home');
    await expect(ana.locator('html')).toHaveCSS('color-scheme', theme);
    await ana.goto('/room/BCDFG');
    await expect(ana.getByRole('heading', { name: 'No such room' })).toBeVisible();
    await check(ana, 'phone not found');

    // The longest name allowed, in the widest letters.
    const url = await createRoom(host, 'W'.repeat(14) + randomInt(1e5, 1e6));
    await check(host, 'host empty lobby');
    await ana.goto(url);
    await expect(ana.getByLabel('Your nickname')).toBeVisible();
    await check(ana, 'phone join');
    // The longest name allowed, in the widest letters, and its own for each theme.
    await joinRoom(ana, url, 'W'.repeat(18) + (theme === 'light' ? 'MM' : 'MW'));
    await chooseSettings(host, 'Science & Math', 5, 30);
    await both('lobby');
    await host.getByRole('button', { name: 'Use your own questions' }).click();
    await expect(host.getByRole('dialog')).toBeVisible();
    await check(host, 'host pack dialog');
    await host.getByRole('button', { name: 'Cancel' }).click();

    await host.getByRole('button', { name: 'Start game' }).click();
    await waitForQuestion(ana, 1);
    await both('question');
    // The timer, question and answer box must fit a small phone together.
    const box = await ana.getByRole('button', { name: 'Lock in' }).boundingBox();
    expect(box!.y + box!.height).toBeLessThan(640);
    await ana.getByRole('button', { name: 'Leave room' }).click();
    await check(ana, 'phone leave dialog');
    await ana.getByRole('button', { name: 'Stay' }).click();
    await expect(ana.getByRole('dialog')).toBeHidden();
    await ana.getByLabel('Your answer').focus();
    await typeAnswer(ana, 'w'.repeat(100));

    await expect(ana.getByRole('heading', { name: 'What everyone said' })).toBeVisible();
    await both('reveal');
    await host.getByRole('button', { name: 'Mark correct' }).click();
    await expect(ana.getByText('Changed by the host')).toBeVisible();
    await both('overruled reveal');
    await host.getByRole('button', { name: 'Show leaderboard' }).click();
    await expect(ana.getByRole('heading', { name: 'Leaderboard' })).toBeVisible();
    await both('leaderboard');
    await host.getByRole('button', { name: 'End game' }).click();
    await check(host, 'host end dialog');
    await host.getByRole('dialog').getByRole('button', { name: 'End game' }).click();
    await expect(ana.getByRole('heading', { name: /wins!$/ })).toBeVisible();
    await expect(ana.getByRole('heading', { name: /^You earned \d+ XP/ })).toBeVisible();
    await both('final');
    // The host only presented, so theirs is the empty version.
    await Promise.all([host.goto('/progress'), ana.goto('/progress')]);
    await expect(ana.getByRole('heading', { name: 'Latest games' })).toBeVisible();
    await expect(host.getByRole('link', { name: 'Play a game' })).toBeVisible();
    await both('progress');
    await Promise.all([host.goto('/leaderboard'), ana.goto('/leaderboard')]);
    await expect(ana.getByRole('heading', { name: /^Top 3 of / })).toBeVisible();
    await expect(ana.getByText(/ is \d+(st|nd|rd|th) with \d+ XP\./)).toBeVisible();
    await both('season leaderboard');
    await Promise.all([wide.close(), phone.close()]);
  });
}

test('round changes are announced, and the game can be played with the keyboard alone', async ({ context, page: host }) => {
  const url = await createRoom(host);
  const ana = await context.newPage();
  const ANA = nameFor('Ana');
  await joinRoom(ana, url, ANA);
  const announcer = ana.getByTestId('announcer');

  const start = host.getByRole('button', { name: 'Start game' });
  await expect(start).toBeEnabled();
  await host.getByLabel('Want to play too?').focus();
  await host.keyboard.press('Tab');
  await host.keyboard.press('Tab');
  await expect(start).toBeFocused();
  const outline = await start.evaluate((element) => getComputedStyle(element).outlineStyle);
  expect(outline).toBe('solid');
  await host.keyboard.press('Enter');

  await expect(announcer).toHaveText('Question 1 of 10 is coming up.');
  const answer = await waitForQuestion(ana, 1, 10);
  await expect(announcer).toContainText('You have 15 seconds.');
  await typeAnswer(ana, answer);
  await expect(announcer).toHaveText(/^The answer is .+\. You were correct, plus \d+ points\.$/);

  await host.getByRole('button', { name: 'End game' }).focus();
  await host.keyboard.press('Enter');
  await expect(host.getByRole('dialog')).toBeVisible();
  await host.keyboard.press('Escape');
  await expect(host.getByRole('dialog')).toBeHidden();
  await host.getByRole('button', { name: 'Show leaderboard' }).focus();
  await host.keyboard.press('Enter');
  await expect(announcer).toHaveText(new RegExp(`^Leaderboard\\. ${ANA} leads with \\d+ points\\. You are in place 1`));
});
