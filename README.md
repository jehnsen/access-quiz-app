# QuizGC

A live quiz for office teams. The host shares a link, everyone types their
answer, and nobody sees anyone else's until time is up. Small typos are
forgiven, fast answers score more, and there are no accounts. Players earn XP,
levels and achievements, race for the top of a monthly leaderboard, and get the
questions they missed back to learn from.

> **Run exactly one instance.** Rooms live in the memory of a single Node
> process. Two instances would split players of the same room, and a restart
> ends every game in progress. Before scaling out you need both a Redis-backed
> `RoomStore` and the Socket.IO Redis adapter. See
> [Scaling beyond one instance](#scaling-beyond-one-instance).

## Run it locally

You need Node.js 22.13 or newer.

```bash
npm install
npm run dev
```

Open <http://localhost:3000>, create a room, and open the invite link in a few
more windows. Windows of the same browser each become a separate player.

To change the port or limits, copy `.env.example` to `.env`.

| Command | What it does |
| --- | --- |
| `npm run dev` | Development server with hot reload |
| `npm run build` then `npm start` | Production build and server |
| `npm test` | Unit and integration tests |
| `npm run test:e2e` | Builds, then plays full games in a real browser |
| `npm run lint`, `npm run typecheck` | Static checks |

The end-to-end tests need a browser once: `npx playwright install chromium`.
They use port 3217; set `E2E_PORT` to change it.

## How it fits together

```
app/, components/   Next.js pages and React UI. Renders state, sends intents.
types/              Typed socket events and the Zod schema for every payload.
server/             HTTP + Socket.IO server, room store, timers, permissions.
lib/game/           Rules as pure functions: state machine, scoring, answers.
data/packs/         Question packs, validated when the server starts.
```

- **The server decides everything.** It owns the clock, the score and the phase.
  Answer times are measured when a message reaches the server.
- **Answers cannot leak.** `server/snapshot.ts` is the only code that turns room
  state into something a client receives. `tests/integration/security.test.ts`
  reads every raw packet and fails if an answer, explanation or verdict appears
  before the reveal.
- **Scores are never stored.** They are recalculated from the answers, so when
  the host overrules one, every later streak bonus is corrected too.

## Progress, levels and achievements

`lib/game/progress.ts` holds all the rules: what a game pays in XP, what each
level costs, the tiers, and the achievements. To add an achievement, add a rule
to `RULES` there and an icon in `components/progress/achievement-list.tsx`.

### Players and the leaderboard

There are no accounts. The first time someone joins under a name, the server
makes a player with a key, and the browser keeps it. The name then belongs to
that player on the whole server: anyone else typing it is refused. The key is
also the recovery code shown on `/progress`; typing it on another device brings
the player there. Players who never finish a game are removed after a week,
which frees their name.

When a game ends, the server saves each player's result in a SQLite file
(`server/profile-store.ts`, Node's built-in `node:sqlite`). An overrule on the
results screen corrects the saved game. `/leaderboard` ranks the XP earned in
games finished this month (`lib/game/seasons.ts`), with the top 3 on a podium.
The board starts again on the 1st, at midnight in the server's `TZ`; levels and
achievements keep counting every game.

The database is at `DATABASE_PATH` (`storage/quizgc.db` by default). Keep it on
a disk that survives deploys, and back it up: it is the only copy. Progress
saved in browsers by earlier versions is not imported, because it could be
edited.

## Question packs

Add a file to `data/packs` and restart. The server refuses to start if a pack is
invalid, and says which question is wrong.

```json
{
  "id": "office-trivia",
  "name": "Office Trivia",
  "description": "Things only our office knows.",
  "questions": [
    {
      "id": "ot-fission",
      "category": "Physics",
      "question": "What do we call splitting a heavy atomic nucleus?",
      "type": "text",
      "answers": ["Fission", "Nuclear fission", "Fision"],
      "reject": ["Fusion"],
      "explanation": "Fission splits nuclei; fusion joins them.",
      "difficulty": "medium"
    }
  ]
}
```

- `answers`: accepted variants. The first is the one shown at the reveal.
- `reject`: wrong answers that look like typos of the right one. A guess that is
  as close to a `reject` entry as to an answer is wrong, so list common
  misspellings such as "Fision" under `answers`.
- `type`: `text` or `number`. Numbers must match exactly by value.
- `units`: words or symbols allowed next to a number, such as `degrees` or `°`.
- A pack needs 5 to 200 questions.

Hosts can also paste or upload a pack in the lobby, as JSON or CSV. It belongs to
that room only. In CSV, separate several answers with `|`.

## Deploy to a VPS behind Nginx

### 1. Start the app

With Docker, from a copy of this repository on the server:

```bash
docker build -t quizgc .
docker run -d --name quizgc --restart unless-stopped \
  -p 127.0.0.1:3000:3000 -v quizgc-data:/app/storage -e TZ=Asia/Manila quizgc
curl http://127.0.0.1:3000/health
```

Binding to `127.0.0.1` keeps the app reachable only through Nginx. The
`quizgc-data` volume holds the players and their results, so they survive
updates. `TZ` sets when monthly seasons change; use your players' time zone. To
change a limit, add for example `-e MAX_ROOMS=100`.

On Render, `render.yaml` adds a 1 GB disk at `/app/storage` and sets `TZ`.

Without Docker, run `npm ci && npm run build`, then keep `npm start` alive with
systemd or a similar process manager. Set `HOST=127.0.0.1`.

### 2. Put Nginx in front

Save this as `/etc/nginx/conf.d/quizgc.conf` with your own domain. The `Upgrade`
and `Connection` headers are what let WebSockets through.

```nginx
map $http_upgrade $connection_upgrade {
    default upgrade;
    ''      close;
}

server {
    listen 80;
    server_name quiz.example.com;

    location / {
        proxy_pass http://127.0.0.1:3000;
        proxy_http_version 1.1;

        proxy_set_header Upgrade $http_upgrade;
        proxy_set_header Connection $connection_upgrade;

        proxy_set_header Host $host;
        proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
        proxy_set_header X-Forwarded-Proto $scheme;

        # The server pings every 10 seconds, so a healthy socket is never idle.
        proxy_read_timeout 60s;
    }
}
```

```bash
sudo nginx -t && sudo systemctl reload nginx
sudo certbot --nginx -d quiz.example.com
```

HTTPS is worth having for more than privacy: browsers only allow the normal
clipboard on secure pages. On plain HTTP the copy buttons use an older method.

### 3. Check it

- `https://quiz.example.com/health` returns `{"status":"ok",...}` with the number
  of open rooms and connections.
- In the browser's network tab, the `socket.io` request has status `101`. If you
  see repeated polling requests instead, the two upgrade headers are missing. The
  game still works that way, but less efficiently.

### Updating

```bash
docker build -t quizgc . && docker rm -f quizgc
docker run -d --name quizgc --restart unless-stopped \
  -p 127.0.0.1:3000:3000 -v quizgc-data:/app/storage -e TZ=Asia/Manila quizgc
```

Use the same volume every time, or the players are gone. This ends games in progress. Check `rooms` and `connections` in `/health` first.

## Pages on Vercel, game server elsewhere

Vercel builds the pages but never starts `server/index.ts`, so on its own every
`/socket.io/` request there is a 404. Run the Docker image on a host that keeps
one process alive (Render, Railway, Fly.io, a VPS), then connect the two:

| Where | Variable | Value |
| --- | --- | --- |
| Game server | `ALLOWED_ORIGINS` | `https://your-app.vercel.app` |
| Vercel | `NEXT_PUBLIC_SOCKET_URL` | `https://your-game-server.example.com` |

Redeploy on Vercel after setting the variable, because it is built into the
pages. Deploy both from the same commit: they share the event types. The game
server also serves the whole app at its own address.

## Scaling beyond one instance

Until all of this is done, keep to one instance:

1. Implement `RoomStore` (`server/room-store.ts`) with Redis. Rooms are plain
   JSON. `withLock` needs a real distributed lock.
2. Add `@socket.io/redis-adapter` in `server/realtime.ts`, so messages reach
   sockets connected to other instances.
3. Turn on sticky sessions in Nginx, which Socket.IO polling requires.
4. Move the phase and host timers in `server/game-service.ts` somewhere shared.
   Today they are `setTimeout` calls in the process that last changed the room.
5. Move players and results (`server/profile-store.ts`) from the SQLite file to
   a shared database such as Postgres. The queries are plain SQL.

## More

- [DECISIONS.md](DECISIONS.md): choices made where the brief was open.
- [QUESTIONS_REVIEW.md](QUESTIONS_REVIEW.md): starter questions worth a second look.
