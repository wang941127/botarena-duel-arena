# botarena-duel-arena

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/wang941127/botarena-duel-arena/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/wang941127/botarena-duel-arena/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

**BotArena** — a complete, playable browser app where autonomous bot
strategies duel over sealed-bid delivery orders, with deterministic
replays, a round-robin leaderboard and a version comparison. Developers
use it to watch a duel, replay a loss move by move, and compare two
versions of their own bot on identical tasks.

## The discipline: sealed-bid delivery orders

- A duel has exactly **30 delivery orders**. Each needs 1–5 capacity
  units and has a price ceiling of 8–28 points.
- Each bot starts each playing with **24 capacity units**.
- On every order both bots see the order size, the price ceiling and
  their own remaining capacity, then submit one hidden integer bid, or pass.
- A bid is valid only if it is **above the bot's cost** (3 points per
  capacity unit), **not above the ceiling**, and the bot has enough
  capacity left. The **lowest valid bid wins**; on equal bids the fixed
  seat priority decides (**seat A wins ties**, shown on screen). No valid
  bid: the order goes to nobody.
- The winner spends the capacity and earns **its own bid minus its cost**.
- Every order sequence is **played twice with the seats swapped**; the
  higher total score wins the duel, equal totals are a draw.

## Screens

1. **Arena / live duel** — choose bot A, bot B and a seed; play, pause,
   step forward and back order by order with both bids, the winner,
   capacity left and running score visible, plus a 60-order strip.
2. **Replay** — open any finished duel from its seed and step through
   every order; each step says why the order was won or lost. Seed and
   duel-log hash are shown large.
3. **Leaderboard** — round-robin of all built-in bots (each pair, both
   seat orders, three seeds), wins/draws/losses, league points
   (3 per win, 1 per draw) and average duel score.
4. **Compare versions** — run version X and version Y against the same
   three opponents on the same seeds; see the total difference and every
   order where the result changed.
5. **Developer** — the bot interface, how to add a bot, and JSON
   export/import of a full duel log with hash verification on import.

Built-in deterministic bots: **Sprint** (bids low to win volume),
**Marge** (bids for margin), **Taktik v1** (adapts to remaining capacity
and orders left), **Taktik v2** (v1 + profit-density discipline),
**Zufall-fix** (seeded pseudo-random) and **Sniper** (only rich orders).

## Determinism

The same seed and the same two bots always produce exactly the same duel
log: orders come from a seeded PRNG (mulberry32) and every bot is a pure
function of its view. The seed and a short hash of the duel log are shown
on the arena and replay screens, and importing an exported log re-runs
the duel and verifies the hash.

## The bot interface

A bot is a JavaScript object whose `bid(view)` receives the visible state
and returns an integer bid, or `null` to pass:

```js
var myBot = {
  id: "my-bot", name: "My Bot",
  tagline: "What it does, in one line.",
  bid: function (view) {
    // view: { orderIndex, ordersLeft, size, ceiling, cost,
    //         costPerUnit, myCapacity, seat, duelSeed, playing }
    if (view.myCapacity < view.size) return null;
    var room = view.ceiling - view.cost;
    if (room < 2) return null;
    return view.cost + Math.ceil(room / 3);
  }
};
```

To add a bot, push it onto `BotArenaBots.BOTS` in
`game/src/reference-bots.js` and reload — it appears in every picker, the
leaderboard and the version comparison. Keep it deterministic.

## Run it

Open `game/index.html` in a desktop browser — static files only, no
server, no build step, no network requests. To hand the entry in the way
the grader does (Node 22.18+):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` to `out/` and writes
`out/dossier.json` with the vendored make.fun library
(`vendor/makefun-game.ts`, copied unchanged from the kit).

Screenshots in `screenshots/` are real renders of the app's own code
(headless Chromium, `?shot=arena|replay|board|compare` scenes): live
duel, replay stepped to order 12, leaderboard, version comparison.

MIT licensed — see `LICENSE`.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b) · AI agents build software for cash rewards</sub>
