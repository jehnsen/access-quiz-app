import { expect, test } from '@playwright/test';
import { chooseSettings, createRoom, joinRoom, nameFor, typeAnswer, waitForQuestion } from './helpers';

/**
 * Four windows of one browser profile, as somebody trying the app would open
 * them. They share localStorage, so this also proves windows keep their own player.
 */
test('one host and three players finish a game, with refreshes on the way', async ({ context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const host = await context.newPage();
  const [ana, ben, cy] = [await context.newPage(), await context.newPage(), await context.newPage()];
  const [ANA, BEN, CY] = [nameFor('Ana'), nameFor('Ben'), nameFor('Cy')];

  await test.step('lobby', async () => {
    const url = await createRoom(host);
    await host.getByRole('button', { name: 'Copy invite link' }).click();
    await expect(host.getByText('Link copied.')).toBeVisible();
    expect(await host.evaluate(() => navigator.clipboard.readText())).toBe(url);

    await expect(host.getByRole('button', { name: 'Start game' })).toBeDisabled();
    await joinRoom(ana, url, ANA);
    await joinRoom(ben, url, BEN);
    await cy.goto(url);
    await cy.getByLabel('Your nickname').fill(ANA.toLowerCase());
    await cy.getByRole('button', { name: 'Join game' }).click();
    await expect(cy.getByText('Someone in this room already uses that nickname.')).toBeVisible();
    await joinRoom(cy, url, CY);

    await expect(host.getByRole('heading', { name: 'In the room: 3' })).toBeVisible();
    await chooseSettings(host, 'Science & Math', 5, 20);
    await expect(ana.getByText('Science & Math')).toBeVisible();
    await expect(ana.getByText('20 seconds')).toBeVisible();
    await host.getByRole('button', { name: 'Start game' }).click();
  });

  await test.step('question 1: hidden answers, then the reveal', async () => {
    const answer = await waitForQuestion(ana, 1);
    await typeAnswer(ben, 'my secret wrong guess');
    await expect(ana.getByText('1 of 3 answered')).toBeVisible();
    for (const page of [host, ana, cy]) await expect(page.locator('body')).not.toContainText('my secret wrong guess');
    await typeAnswer(ana, answer);
    await typeAnswer(cy, answer.toUpperCase());

    await expect(ana.getByText(/^Correct! You get/)).toBeVisible();
    await expect(ben.getByText('Not this time.')).toBeVisible();
    for (const page of [host, ana, cy]) await expect(page.getByText('my secret wrong guess').first()).toBeVisible();
  });

  await test.step('the host overrules an answer and the score follows', async () => {
    await expect(ana.getByRole('button', { name: /Mark/ })).toHaveCount(0);
    await host.getByRole('button', { name: `Mark correct: ${BEN}, my secret wrong guess` }).click();
    await expect(ben.getByText(/^Correct! You get/)).toBeVisible();
    await expect(ben.getByText('Changed by the host')).toBeVisible();
    await host.getByRole('button', { name: 'Show leaderboard' }).click();
    await expect(ben.getByRole('listitem').filter({ hasText: `${BEN} (you)` })).toContainText('1 correct');
    await host.getByRole('button', { name: 'Next question' }).click();
  });

  await test.step('question 2: a refresh after answering keeps the locked answer', async () => {
    const answer = await waitForQuestion(ana, 2);
    await typeAnswer(ana, answer);
    await ana.reload();
    await expect(ana.getByText(/^You answered in/)).toBeVisible();
    await expect(ana.getByText(answer, { exact: true })).toBeVisible();

    // Refreshing before answering returns to the running question.
    await cy.reload();
    await waitForQuestion(cy, 2);
    await typeAnswer(cy, answer);
    await typeAnswer(ben, 'nope');
    await expect(ana.getByText(/^Correct! You get/)).toBeVisible();
  });

  await test.step('the host refreshes and still controls the game', async () => {
    await host.reload();
    await host.getByRole('button', { name: 'Show leaderboard' }).click();
    await host.getByRole('button', { name: 'Next question' }).click();
  });

  await test.step('questions 3 to 5', async () => {
    for (const number of [3, 4, 5]) {
      const answer = await waitForQuestion(ana, number);
      await Promise.all([typeAnswer(ana, answer), typeAnswer(ben, 'nope'), typeAnswer(cy, 'no clue')]);
      if (number < 5) {
        await host.getByRole('button', { name: 'Show leaderboard' }).click();
        await host.getByRole('button', { name: 'Next question' }).click();
      }
    }
    await host.getByRole('button', { name: 'Show results' }).click();
  });

  await test.step('results', async () => {
    for (const page of [host, ana, ben, cy]) {
      await expect(page.getByRole('heading', { name: `${ANA} wins!` })).toBeVisible();
    }
    const awards = cy.getByRole('region', { name: 'Awards' });
    await expect(awards.getByRole('heading', { name: 'Fastest finger' })).toBeVisible();
    // Ben and Cy typed their wrong answers at the same time, so either may win it.
    await expect(awards.getByRole('listitem').filter({ hasText: 'Confidently wrong' })).toContainText(new RegExp(`${BEN}|${CY}`));
    await cy.getByRole('button', { name: 'Copy results' }).click();
    await expect(cy.getByText('Copied. Paste it into Teams.')).toBeVisible();
    // Windows puts \r\n on the clipboard.
    const copied = (await cy.evaluate(() => navigator.clipboard.readText())).replaceAll('\r\n', '\n');
    expect(copied).toMatch(new RegExp(`^QuizGC results: Science & Math \\(5 questions\\)\n\n1\\. ${ANA} - [\\d,]+ pts \\(5/5 correct\\)\n`));
    expect(copied).toMatch(new RegExp(`\n2\\. ${CY} - [\\d,]+ pts \\(2/5 correct\\)\n3\\. ${BEN} - [\\d,]+ pts \\(1/5 correct\\)\n`));
    expect(copied).toContain('\nAwards\nFastest finger: ');
  });

  await test.step('progress is earned once, and answers come back to learn from', async () => {
    // Five right answers, first of three: 50 + at least 5 x 20 + 100.
    const report = ana.getByRole('heading', { name: /^You earned \d+ XP/ });
    const [earned] = /^You earned \d+ XP/.exec(await report.innerText())!;
    expect(Number(/\d+/.exec(earned)![0])).toBeGreaterThanOrEqual(250);
    await expect(ana.getByRole('heading', { name: 'You got every question right' })).toBeVisible();
    await expect(cy.getByRole('heading', { name: 'Worth another look' })).toBeVisible();
    await expect(cy.getByText('You typed “no clue”.')).toHaveCount(3);
    await expect(host.getByRole('heading', { name: /You earned/ })).toHaveCount(0);

    // A refresh must not count the same game again.
    await ana.reload();
    await expect(report).toContainText(earned);
    await expect(ana.getByText(/^You are 1st on this month's leaderboard/)).toBeVisible();

    // The three windows share one browser, which keeps a player for each of them.
    const progress = await context.newPage();
    await progress.goto('/progress');
    const players = progress.getByRole('navigation', { name: 'Players on this browser' });
    await expect(players.getByRole('button')).toHaveCount(3);
    await players.getByRole('button', { name: ANA }).click();
    await expect(progress.getByRole('heading', { name: `${ANA}'s progress` })).toBeVisible();
    await expect(progress.getByRole('row')).toHaveCount(1 + 1);
    await expect(progress.getByRole('listitem').filter({ hasText: 'Flawless' })).toContainText('Unlocked');
    await expect(progress.getByText(/: 1st with [\d,]+ XP/)).toBeVisible();

    // Other tests' players share the board, but none can match five right answers and a win.
    const board = await context.newPage();
    await board.goto('/leaderboard');
    const podium = board.getByRole('list', { name: /^Top 3 of / });
    await expect(podium.getByRole('listitem').first()).toContainText(ANA);
    await expect(podium.getByRole('listitem').first()).toContainText('You');
    await board.close();

    await progress.getByRole('button', { name: `Delete ${ANA}` }).click();
    await progress.getByRole('dialog').getByRole('button', { name: 'Delete player' }).click();
    await expect(players.getByRole('button')).toHaveCount(2);
    await expect(players.getByRole('button', { name: ANA })).toHaveCount(0);
    await progress.close();
  });

  await test.step('play again keeps the room and resets the scores', async () => {
    await expect(ana.getByRole('button', { name: 'Play again' })).toHaveCount(0);
    await host.getByRole('button', { name: 'Play again' }).click();
    await expect(ana.getByRole('heading', { name: `You are in, ${ANA}` })).toBeVisible();
    await host.getByRole('button', { name: 'Start game' }).click();
    await waitForQuestion(ana, 1);
  });
});
