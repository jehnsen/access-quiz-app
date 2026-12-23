import { createServer, request } from 'node:http';
import type { AddressInfo } from 'node:net';
import { randomInt } from 'node:crypto';
import { expect, test, type WebSocketRoute } from '@playwright/test';
import { chooseSettings, createRoom, joinRoom, nameFor, typeAnswer, waitForQuestion } from './helpers';

test('an unknown code says so and offers a way on', async ({ page }) => {
  await page.goto('/room/BCDFG');
  await expect(page.getByRole('heading', { name: 'No such room' })).toBeVisible();
  await page.getByLabel('Have a room code?').fill('nope');
  await page.getByRole('button', { name: 'Join room' }).click();
  await expect(page.getByText('Codes are 5 to 20 letters and digits')).toBeVisible();
  await page.getByRole('link', { name: 'Create a new room' }).click();
  await expect(page.getByRole('button', { name: 'Create room' })).toBeVisible();
});

test('a code typed in lower case on the start page finds the room', async ({ context, page }) => {
  const code = (await createRoom(page)).slice(-5);
  const player = await context.newPage();
  await player.goto('/');
  await player.getByLabel('Have a room code?').fill(code.toLowerCase());
  await player.keyboard.press('Enter');
  await expect(player.getByRole('heading', { name: `Join room ${code}` })).toBeVisible();
});

test('a host can name the room, and players join by that name', async ({ context, page: host }) => {
  const name = `netsuite${randomInt(1e6, 1e7)}`;
  await createRoom(host, name);
  const player = await context.newPage();
  await player.goto('/');
  await player.getByLabel('Have a room code?').fill(name);
  await player.keyboard.press('Enter');
  await expect(player.getByRole('heading', { name: `Join room ${name.toUpperCase()}` })).toBeVisible();

  const other = await context.newPage();
  await other.goto('/');
  await other.getByLabel('Room name (optional)').fill('abc');
  await other.keyboard.press('Enter');
  await expect(other.getByText('Use 5 to 20 letters and digits.')).toBeVisible();
  await other.getByLabel('Room name (optional)').fill(name);
  await other.keyboard.press('Enter');
  await expect(other.getByText('Another open room already uses that name.')).toBeVisible();
});

test('an invite link pasted into the code box finds the room', async ({ context, page }) => {
  const url = await createRoom(page);
  const code = url.slice(-5);
  const player = await context.newPage();
  await player.goto('/');
  await player.getByLabel('Have a room code?').fill(url);
  await expect(player.getByLabel('Have a room code?')).toHaveValue(code);
  await player.keyboard.press('Enter');
  await expect(player.getByRole('heading', { name: `Join room ${code}` })).toBeVisible();
});

test('a late joiner is told the game is running and plays the next question', async ({ context, page: host }) => {
  const ANA = nameFor('Ana');
  const LATE = nameFor('Late');
  const url = await createRoom(host);
  const ana = await context.newPage();
  await joinRoom(ana, url, ANA);
  await chooseSettings(host, 'Philippines', 5, 30);
  await host.getByRole('button', { name: 'Start game' }).click();
  const answer = await waitForQuestion(ana, 1);

  const late = await context.newPage();
  await late.goto(url);
  await expect(late.getByRole('heading', { name: 'This game has already started' })).toBeVisible();
  await expect(late.getByText('They are on question 1 of 5.')).toBeVisible();
  await late.getByLabel('Your nickname').fill(LATE);
  await late.getByRole('button', { name: 'Join game' }).click();
  await expect(late.getByText('you play from the next one')).toBeVisible();
  await expect(late.getByLabel('Your answer')).toHaveCount(0);

  await typeAnswer(ana, answer);
  await host.getByRole('button', { name: 'Show leaderboard' }).click();
  await host.getByRole('button', { name: 'Next question' }).click();
  await typeAnswer(late, await waitForQuestion(late, 2));
});

test('a dropped connection shows a notice, keeps the draft and recovers', async ({ context, page: host }) => {
  const ANA = nameFor('Ana');
  const BEN = nameFor('Ben');
  const url = await createRoom(host);
  const ana = await context.newPage();
  const ben = await context.newPage();
  let blocked = false;
  let live: WebSocketRoute | undefined;
  await ana.routeWebSocket(/socket\.io/, (route) => {
    if (blocked) return void route.close();
    live = route;
    route.connectToServer();
  });
  await ana.route(/socket\.io/, (route) => (blocked ? route.abort() : route.continue()));
  await joinRoom(ana, url, ANA);
  await joinRoom(ben, url, BEN);
  await chooseSettings(host, 'Tech & Programming', 5, 30);
  await host.getByRole('button', { name: 'Start game' }).click();
  await waitForQuestion(ana, 1);
  await ana.keyboard.type('half an ans');

  blocked = true;
  await live!.close();
  await expect(ana.getByText('Connection lost. Reconnecting.')).toBeVisible();
  await expect(host.getByText(`${ANA} (offline)`)).toBeVisible();
  await expect(ana.getByRole('button', { name: 'Lock in' })).toBeDisabled();

  blocked = false;
  await expect(ana.getByText('Connection lost. Reconnecting.')).toBeHidden({ timeout: 15_000 });
  await expect(ana.getByLabel('Your answer')).toHaveValue('half an ans');
  await ana.getByLabel('Your answer').press('Enter');
  await expect(ana.getByText('half an ans', { exact: true })).toBeVisible();
  await expect(host.getByText('1 of 2 answered')).toBeVisible();
});

for (const behavior of ['refuses', 'swallows'] as const) {
  test(`the game works through a proxy that ${behavior} WebSockets`, async ({ context, page: host, baseURL }) => {
    const ANA = nameFor('Ana');
    const proxy = createServer((incoming, outgoing) => {
      const { method, headers, url = '/' } = incoming;
      const forward = request(new URL(url, baseURL), { method, headers }, (answer) => {
        outgoing.writeHead(answer.statusCode ?? 502, answer.headers);
        answer.pipe(outgoing);
      });
      forward.on('error', () => outgoing.destroy());
      outgoing.on('close', () => forward.destroy());
      incoming.pipe(forward);
    });
    proxy.on('upgrade', (_, socket) => {
      socket.on('error', () => socket.destroy());
      if (behavior === 'refuses') socket.end('HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n');
    });
    await new Promise<void>((resolve) => proxy.listen(0, resolve));
    const origin = `http://localhost:${(proxy.address() as AddressInfo).port}`;

    try {
      const url = await createRoom(host, '', origin);
      const ana = await context.newPage();
      await joinRoom(ana, url, ANA);
      await host.getByRole('button', { name: 'Start game' }).click();
      await typeAnswer(ana, await waitForQuestion(ana, 1, 10));
      await expect(ana.getByText(/^Correct! You get/)).toBeVisible();
    } finally {
      await context.close();
      proxy.closeAllConnections();
      proxy.close();
    }
  });
}

test('a second window can continue as the same player', async ({ context, page: host }) => {
  const ANA = nameFor('Ana');
  const url = await createRoom(host);
  const ana = await context.newPage();
  await joinRoom(ana, url, ANA);
  const second = await context.newPage();
  await second.goto(url);
  await second.getByRole('button', { name: 'Continue as the player in my other window' }).click();
  await expect(second.getByRole('heading', { name: `You are in, ${ANA}` })).toBeVisible();
  await expect(host.getByRole('heading', { name: 'In the room: 1' })).toBeVisible();
});

test('the host can play, pause, skip and end early', async ({ page: host }) => {
  const HANA = nameFor('Hana');
  await createRoom(host);
  await host.getByLabel('Want to play too?').fill(HANA);
  await host.getByRole('button', { name: 'Play too' }).click();
  await expect(host.getByText(`You are playing as ${HANA}.`)).toBeVisible();
  await host.getByRole('button', { name: 'Start game' }).click();
  await waitForQuestion(host, 1, 10);

  await host.getByRole('button', { name: 'Pause' }).click();
  await expect(host.getByText('Paused. The question is hidden until the host resumes.')).toBeVisible();
  const frozen = await host.getByRole('timer').innerText();
  await host.waitForTimeout(1_500);
  await expect(host.getByRole('timer')).toHaveText(frozen);
  await host.getByRole('button', { name: 'Resume' }).click();
  await waitForQuestion(host, 1, 10);

  await host.getByRole('button', { name: 'Skip question' }).click();
  await expect(host.getByText('The host skipped this one. No points for anyone.')).toBeVisible();
  await host.getByRole('button', { name: 'End game' }).click();
  await host.getByRole('dialog').getByRole('button', { name: 'End game' }).click();
  await expect(host.getByRole('heading', { name: 'Game over' })).toBeVisible();
  await expect(host.getByText('No question was finished, so there are no scores.')).toBeVisible();
});

test('a player can leave the lobby, or leave a running game and come back with the same link', async ({ context, page: host }) => {
  const ANA = nameFor('Ana');
  const BEN = nameFor('Ben');
  const url = await createRoom(host);
  const ana = await context.newPage();
  const ben = await context.newPage();
  await joinRoom(ana, url, ANA);
  await joinRoom(ben, url, BEN);

  // Nothing to lose in the lobby, so there is no question to answer.
  await ben.getByRole('button', { name: 'Leave room' }).click();
  await expect(ben.getByRole('button', { name: 'Create room' })).toBeVisible();
  await expect(host.getByRole('heading', { name: 'In the room: 1' })).toBeVisible();
  await joinRoom(ben, url, BEN);

  await host.getByRole('button', { name: 'Start game' }).click();
  await waitForQuestion(ana, 1, 10);
  await ana.getByRole('button', { name: 'Leave room' }).click();
  await ana.getByRole('dialog').getByRole('button', { name: 'Stay' }).click();
  await expect(ana.getByRole('dialog')).toBeHidden();
  await ana.getByRole('button', { name: 'Leave room' }).click();
  await ana.getByRole('dialog').getByRole('button', { name: 'Leave room' }).click();
  await expect(ana.getByRole('button', { name: 'Create room' })).toBeVisible();
  await expect(host.getByText(`${ANA} (offline)`)).toBeVisible();
  await ana.goto(url);
  await waitForQuestion(ana, 1, 10);
  await expect(host.getByText(`${ANA} (offline)`)).toHaveCount(0);
});

test('a player gets out even if the server never answers', async ({ context, page: host }) => {
  const ANA = nameFor('Ana');
  const url = await createRoom(host);
  const ana = await context.newPage();
  // As with a game server that is older than the page and does not know the event.
  await ana.routeWebSocket(/socket\.io/, (route) => {
    const server = route.connectToServer();
    route.onMessage((message) => {
      if (!message.includes('room:leave')) server.send(message);
    });
  });
  await joinRoom(ana, url, ANA);
  await ana.getByRole('button', { name: 'Leave room' }).click();
  await expect(ana.getByRole('button', { name: 'Create room' })).toBeVisible({ timeout: 5_000 });
  await expect(host.getByText(`${ANA} (offline)`)).toBeVisible();
});

test('a host who leaves hands the room over, and the last one out closes it', async ({ context, page: host }) => {
  const ANA = nameFor('Ana');
  const url = await createRoom(host);
  const ana = await context.newPage();
  await joinRoom(ana, url, ANA);
  await host.getByRole('button', { name: 'Leave room' }).click();
  await expect(host.getByText('Another player becomes the host')).toBeVisible();
  await host.getByRole('dialog').getByRole('button', { name: 'Leave room' }).click();
  await expect(host.getByRole('button', { name: 'Create room' })).toBeVisible();

  await expect(ana.getByText('The host left, so you are the host now.')).toBeVisible();
  await expect(ana.getByRole('button', { name: 'Start game' })).toBeEnabled();
  await ana.getByRole('button', { name: 'Leave room' }).click();
  await expect(ana.getByText('Nobody else is here to take over, so the room closes.')).toBeVisible();
  await ana.getByRole('dialog').getByRole('button', { name: 'Leave room' }).click();
  await expect(ana.getByRole('button', { name: 'Create room' })).toBeVisible();
  await host.goto(url);
  await expect(host.getByRole('heading', { name: 'No such room' })).toBeVisible();
});

test('a pasted CSV pack is checked, previewed and played', async ({ context, page: host }) => {
  const ANA = nameFor('Ana');
  const url = await createRoom(host);
  const ana = await context.newPage();
  await joinRoom(ana, url, ANA);

  await host.getByRole('button', { name: 'Use your own questions' }).click();
  const dialog = host.getByRole('dialog');
  const rows = Array.from({ length: 5 }, (_, i) => `Office question ${i + 1}?,ZZ secret,"Because, well."`);
  await dialog.getByLabel('Or paste it here').fill(['question,answers', ...rows].join('\n'));
  await expect(dialog.getByText('The header row is missing: explanation.')).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Use this pack' })).toBeDisabled();

  await dialog.getByLabel('Pack name').fill('Office trivia');
  await dialog.getByLabel('Or paste it here').fill(['question,answers,explanation', ...rows].join('\n'));
  await expect(dialog.getByText('5 questions ready')).toBeVisible();
  await expect(dialog.getByText('Accepts ZZ secret')).toHaveCount(0);
  await dialog.getByLabel('Show answers').check();
  await expect(dialog.getByText('Accepts ZZ secret')).toHaveCount(5);
  await dialog.getByRole('button', { name: 'Use this pack' }).click();
  await expect(dialog).toBeHidden();

  await expect(host.getByRole('radio', { name: /Office trivia/ })).toBeChecked();
  await expect(host.getByRole('radio', { name: '10', exact: true }).first()).toBeDisabled();
  await expect(ana.getByText('Office trivia')).toBeVisible();
  await host.getByRole('button', { name: 'Start game' }).click();
  await expect(ana.getByRole('heading', { name: /^Office question \d\?$/ })).toBeVisible();
  await typeAnswer(ana, 'zz secret');
  await expect(ana.getByText(/^Correct! You get/)).toBeVisible();
});

test('sound starts muted, dark is the default, and the theme choice survives a reload without a flash', async ({ page }) => {
  await page.goto('/');
  const sound = page.getByRole('button', { name: 'Sound effects' });
  await expect(sound).toHaveAttribute('aria-pressed', 'false');
  await sound.click();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');

  // The test browser prefers light, so this is the app's own choice.
  await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark');
  await page.getByRole('button', { name: 'Switch to light mode' }).click();
  await page.reload({ waitUntil: 'commit' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.getByRole('button', { name: 'Switch to dark mode' })).toBeVisible();
  await expect(sound).toHaveAttribute('aria-pressed', 'true');
});
