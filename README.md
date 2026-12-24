# Pond Dash on Fastly Compute

[Play Pond Dash](https://duckrace.mediakumo.com)

Pond Dash serves the duck race and Wheel of Names from a single
Fastly Compute package. The browser runs the game and stores saved lists.
The service needs no origin server, database or external asset store.

Enter a list of names, press start, and watch the ducks race down the river. The
winner is drawn at random before the race begins, so every name has the same
chance; the surges, fades and hazards only decide how the race looks. Turn on the
optional spectators and what they throw helps to decide the result too.

## Features

- **Duck race** with 2 to 200 named entrants
- **Wheel of Names** using the same list as the race
- **Race times** of 1, 2 or 3 minutes, or a custom time from 5 to 600 seconds
- **Pause, Continue and Back** during a race
- **Full-screen race view** as soon as the race starts, sized for an iPad or projector
- **Race caller** banner (optional) that calls lead changes, runs from the back and the winner
- **A field that strings out** over the second half of the race, so the leaders reach the line in the clear (a photo finish stays bunched)
- **Final stretch** mode, **photo finishes** in about one race in four, and a **podium**
- **Distance markers**, a **leader spotlight** and an optional live top-five leaderboard
- **River hazards and boosts** (optional): whirlpools, lily pads and fast currents
- **Rowdy spectators** (optional): a crowd on the bank that throws pies, boots, tomatoes, beach balls and bread
- **Saved name lists**, kept in the browser

## Build and run

Use Node.js 22.12 or later, npm and the Fastly CLI.

```sh
git clone https://github.com/purpleax/duckrace-compute.git
cd duckrace-compute
npm ci
npm test
fastly compute serve
```

Open http://127.0.0.1:7676 and run `node scripts/verify.mjs` in another terminal.
The check compares each HTTP response with the local build and tests HEAD,
unsupported methods and missing paths.

## Deploy

Authenticate the Fastly CLI and set `FASTLY_SERVICE_ID` to the target Compute
service ID for updates. For a new service, leave it unset and follow the CLI
prompts. Fastly may write the new service ID to your local manifest.

```sh
fastly compute publish
```

Run `node scripts/verify.mjs https://your-domain.example` with the deployed URL
from the same checkout. Rebuild and publish whenever the game or sprites change.
The build embeds the Vite output in WebAssembly. Browsers revalidate the HTML
and can cache fingerprinted assets for a year.

## Using the app

### 1. Set up the entrants

In the **Entrants** panel, type or paste one name per line. Up to 200 are used.

The duck race and the wheel always use this same list.

To keep a list for later, type a name in **List name** and press **Save**. Saved
lists appear as buttons under the box: press one to load it, or the ✕ beside it
to delete it. Lists are stored in the browser you are using, so they do not
follow you to another device.

### 2. Choose the race time

Press **1 min**, **2 min** or **3 min**, or type a number of seconds in
**Custom (seconds)**. The time is how long it takes the winner to reach the
finish line.

Tick **River hazards and boosts** to add whirlpools, lily pads and fast currents
to the river.

Tick **Rowdy spectators** to line the bank with a crowd that throws things at the
ducks. A pie, boot, tomato or beach ball stops a duck in its tracks, bread gives
it a burst of speed, and some throws miss. Hits count towards the result, so one
can cost a duck the race. Races of 20 seconds or more get one food fight, when
the whole crowd throws at once. It is off unless you turn it on.

Untick **Show leaderboard** to hide the live top five. The browser remembers
your choice. The podium and full finishing order still appear after the race.

Tick **Race commentary** to show the race caller's banner along the bottom of
the race. It is off unless you turn it on. The winner is always announced.

### 3. Run the race

Press **Start race**. The race takes over the whole screen and counts down from
three.

| Control | What it does |
| --- | --- |
| **Pause** / **Continue** | Freezes and resumes the race and the clock. |
| **Back** | Stops the race and returns to the setup page. All names are kept. |
| 🔊 | Turns sound on or off. |
| ⛶ | Switches the browser's own full-screen mode on or off. |

During the race:

- The clock counts down to the moment the winner crosses the line.
- When enabled, the leaderboard shows the top five, with arrows for ducks moving up or down.
- The leader has a gold ring on the water and a gold name bubble.
- If **Race commentary** is ticked, the banner along the bottom calls the race.
- Signs on the bank mark **¾ to go**, **halfway** and **¼ to go**.
- For the last 15 seconds the clock turns red and surges come more often.

### 4. Results

When the winner crosses the line the view holds on the finish for 10 seconds,
with fireworks, confetti and a cheering crowd, while the ducks come home and the
winner's name stays on screen. After a photo finish, a framed still of the moment
the winner touched the line hangs beside it. **Back** skips the celebrations.

The results card then shows the winner, a podium for first, second and third,
and the full finishing order.

- **Race again** starts a new race with the same names.
- **Back** returns to the setup page with the names kept.
- **Edit list** returns to the setup page and puts the cursor in the list.

The winner is never removed from the list. Edit the list yourself if you want to
take a name out.

### Wheel of Names

Press **Wheel of Names** at the top of the setup page. Press **Spin the wheel**,
or click the wheel itself. It spins for a few seconds and stops with the winner
under the pointer. Every slice shows its name. With 20 or more entrants,
an enlarged strip tracks the names passing the pointer. Above 60 entrants,
the wheel takes two extra seconds to slow down.

## Fairness

The finishing order is shuffled with the browser's cryptographic random source
before the race starts. Each duck's run is then shaped so that it reaches the
line in that order. Position in the list has no effect on the result.

With **Rowdy spectators** on, the crowd's hits are drawn first, every duck being
equally likely to be a target. Each duck also draws a random form, loses ground
for each hit and gains it for bread, and the order follows from the total. A duck
that is hit is less likely to win that race, but no name is favoured.

In a simulation of 100,000 races with 25 entrants, every list position won
between 3.88% and 4.12% of the time, against a fair share of 4%. Short runs are
naturally streaky: over 50 races it is normal for one name to win five or six
times and for two or three names not to win at all.

## Development

| Command | What it does |
| --- | --- |
| `npm run dev` | Starts a local development server with live reload. |
| `npm test` | Runs the race engine tests, including the fairness checks. |
| `npm run build` | Type-checks and builds the production files into `dist/`. |

### Project layout

| Path | Contents |
| --- | --- |
| `src/raceEngine.ts` | Draws the result and builds each duck's run. No drawing code. |
| `src/scene.ts` | Canvas drawing for the river, ducks, hazards and the wheel. |
| `src/spectators.ts` | Canvas drawing for the crowd and the things it throws. |
| `duck-sprites/` | The duck pictures. Every PNG in this folder is used; add or remove files to change the cast. |
| `src/commentary.ts` | The race caller. |
| `src/main.ts` | Page wiring, race flow, pause and clear, results. |
| `src/store.ts` | Settings and saved lists (browser local storage). |
| `src/finish.ts` | How long the finish is held, and where the ducks and camera come to rest. |
| `src/audio.ts` | Synthesised sound effects. |
| `tests/` | Engine tests. |
| `scripts/assets.mjs` | Lists generated files and their media types. |
| `compute.js` | Embeds and serves the game files. |
| `fastly.toml` | Fastly Compute build settings. |

## Usage dashboard

Open `/stats` on the Compute service. The page is public, unlinked and marked
noindex. Use `fastly compute serve` for local tracking. Vite development mode
does not send events. Before deploying a new service, link a dedicated Fastly
KV store under the alias `duckrace_usage`.

The browser sends an event on app load, race start after countdown, race finish
(with entrant count and configured seconds), and completed spin. No player names
or results are sent. Fastly adds approximate IP geography and network information.
A daily salted digest counts distinct addresses. The salt expires after 24 hours
and event keys expire after 30 days. Neither raw IPs nor exact coordinates are
written to KV. Cities and networks are shown only for days with at least five
distinct opening addresses in the group.

Reports cover the current UTC day and 29 preceding dates. The API reads up to
eight pages of 1,000 keys, newest days first, and flags incomplete reports.
Events are best effort. Same-origin checks limit browser submissions, but
automated clients can submit events. Counts are unsuitable for billing.
