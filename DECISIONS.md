# Decisions

Choices made where the brief was open, contradictory or silent.

## Answer checking

- **"fision" and "fusion".** The brief wants "fision" to match "fission", and also
  says a guess equally close to a `reject` entry is wrong. "fision" is one edit
  from both words, so with "fusion" in `reject` the two rules conflict. The
  equal-distance rule is applied as written. The starter question lists "Fision"
  as an accepted answer, which wins because exact answers are checked first.
- **Typo allowance** depends on the length of the accepted answer, after
  normalizing, not the length of the guess.
- **Digits are never typos.** "Apollo 13" does not match "Apollo 11", although it
  is one edit away. Fuzzy matching is meant for text.
- **`+` and `#` after a letter are kept** when stripping punctuation. Otherwise
  "C", "C++" and "C#" would be the same answer.
- **Numbers** accept commas or spaces as thousands separators only in valid
  groups of three. "3,14" is not a number. Units that are not listed make the
  answer wrong. Number words count only when listed in `answers`.

## Rounds

- **Phases move on by themselves**: reveal after 15 seconds, leaderboard after 6.
  The host can go faster with "Next" or hold with "Pause".
- **Skipping voids the question.** The answer is shown, nobody scores, and streaks
  neither grow nor break.
- **Pausing hides the question**, so a pause is not extra thinking time. Paused
  time does not count towards response times.
- **Ending early** drops a question whose answer was not revealed yet.
- **After the last question** the game goes straight from the reveal to the
  podium, because a leaderboard first would spoil it.
- **Late joiners** who arrive during a countdown play that question. Otherwise
  they wait for the next one.
- **A disconnected player** does not hold up a round. If they answered before
  dropping, the answer counts.

## The reveal

- **The reveal is a short show.** Wrong answers come in one at a time, slowest
  first, so the most confident wrong answer is the last of them. Near misses
  follow, then the answer lands, then the right answers pour in, fastest first.
  It takes at most about 9 seconds whatever the room size, which is why the
  reveal grew from 12 to 15 seconds.
- **The show follows the server's clock**, so a refresh or a late arrival joins it
  where everyone else is. A pause freezes it.
- **Order comes from the automatic verdict**, so an overruled answer stays where
  it is instead of jumping across the screen.
- **Your own verdict waits for your answer** to come in, and so does its sound.
  Screen readers still hear the answer right away.
- **A near miss** is a wrong text answer that gets at least 60% of an accepted
  answer right by edit distance. Numbers are never near misses: 1968 is not
  "almost" 1969 the way "Fusion" is almost "Fission".

## Awards

- **Awards replace the "fastest correct answer" line** and are worked out from the
  answers, like scores, so overrules change them. Each needs a candidate:
  Fastest finger (fastest right answer), Hot streak (longest run, at least 3),
  Just in time (right answer with the least time left, at most 3 seconds), So
  close (the nearest near miss, then the quickest), Confidently wrong (fastest
  wrong answer that is not blank).
- **One guess wins one award.** The So close answer cannot also be Confidently
  wrong. One player can still win several.
- **Ties go to whoever got there first.**
- **Awards are for everyone**, unlike XP, because the server works them out and
  nobody can edit them.

## Scoring

- A blank answer breaks a streak.
- Players with the same score and the same total time share a rank (1, 2, 2, 4).
- Any answer from a revealed question can be overruled, up to and including the
  results screen. A blank cannot.

## Rooms and identity

- **"Play again" returns to the lobby**, so the host can change the pack. Players
  who are offline at that point are removed. Questions the room has not seen are
  picked first.
- **Windows of one browser are separate players.** They share localStorage, so
  each tab also remembers its own session. A new window next to an active one
  asks for a nickname and offers to continue as the existing player.
- **Longest-connected** counts the current connection. Reconnecting restarts it.
- **If nobody is there to promote** after 60 seconds, the next player to arrive
  becomes the host. If the host comes back first, they keep the room.
- **A replaced host** who was not playing can join as a player.
- **Activity** means joining, reconnecting, answering or using a host control. An
  open but untouched room still closes after 30 minutes.
- **Random room codes** also leave out vowels, so they never spell a word.
- **A host can name the room** instead. The name is the code players type: 5 to 20
  letters and digits, unique among open rooms. A name is easier to guess than a
  random code, so a stranger who guesses it can join.

## Progress

- **Progress lives in the browser**, because there are no accounts. Players can
  edit it, so it is only shown to themselves and never affects a game.
- **XP is derived, like scores.** Only finished games are stored, so an answer
  overruled on the results screen also corrects XP and achievements.
- **A place pays only if somebody finished below it**, so playing alone earns XP
  for answers but never counts as a win.
- **Only finished games count.** Leaving before the results screen earns nothing,
  and neither does watching without answering.
- **Windows of one browser share one progress**, although they are separate
  players. Each window's game is added to it.
- **No standing at the last reveal.** Your place is shown during questions only,
  so the podium stays a surprise.

## Look

- **Dark is the default** whatever the system prefers. The light mode is a choice
  that each browser remembers.
- **Royal blue and gold.** Gold marks actions, choices and the clock, aqua marks
  XP, and green and rose mark verdicts. No accent has two jobs.
- **Contrast is tested twice.** axe checks the pages but skips text on gradients,
  so `tests/unit/theme.test.ts` measures the palette itself in both modes.
- **Cut corners use `corner-shape`**; browsers without it show round ones.

## Leaving

- **Leaving is not the same as losing the connection.** Nobody waits for a player
  who chose to go. In the lobby they disappear and their nickname is free. In a
  running game they stay in the standings, or ranks would shift under everyone
  else, and the same link brings them back with their score.
- **A host who leaves hands over at once**, to the longest-connected player. The
  60-second grace is only for hosts whose connection dropped.
- **If nobody can take over, the room closes**, which also frees its name.
- **The app only asks for confirmation when leaving costs something**: during a
  game, or for the host.

## Custom packs

- One custom pack per room; a new one replaces it. 5 to 200 questions.
- `question`, `answers` and `explanation` are required. `type` defaults to text,
  `difficulty` to medium, `category` to "Custom", and `id` is generated.
- The preview hides answers until the host asks, in case the screen is shared.

## Limits

- 50 players per room and 500 rooms, both set in `.env`.
- Per socket: 10 joins in a burst, then one every 2 seconds. 5 answers in a
  burst, then 2 per second.

## Technology

- **TypeScript 6 and ESLint 9** rather than the latest majors, because
  `typescript-eslint` and the React lint rules do not support those yet.
- **Fonts are bundled** (Fontsource) and **sounds are synthesized**, so neither
  builds nor players depend on another service.
- **WebSocket first, polling as a fallback** for networks that block WebSockets.
