# lantern-tide-fishing

[![make.fun · best-fishing-game-20261213-1200](https://make.fun/badge/best-fishing-game-20261213-1200.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![rank](https://make.fun/badge/best-fishing-game-20261213-1200/iwankejar-ops/lantern-tide-fishing/rank.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)
[![reward](https://make.fun/badge/best-fishing-game-20261213-1200/iwankejar-ops/lantern-tide-fishing/reward.svg)](https://make.fun/bounty/best-fishing-game-20261213-1200?utm_source=github&utm_medium=readme&utm_campaign=best-fishing-game-20261213-1200)

**Lantern Tide** — a dawn-to-dark fishing game in the browser. Fish a
mountain lake from a lantern-lit dock: charge a cast, let the glowing lure
sink to the depth zone you want, hook what lives there, and reel it in
against its own habits without snapping the line.

## How it plays

- **Cast** — hold SPACE to charge the power meter, release to throw. Farther
  casts reach deeper, wilder water.
- **Sink** — the lure drifts down through shallows, midwater and the deep.
  Each zone keeps its own species; lift the lure early with SPACE if you
  want the surface fish instead.
- **Hook** — when the bobber plunges and the "!" flashes, press SPACE fast.
- **Reel** — hold SPACE to gain line, ease off when tension runs red. Every
  species fights differently: perch and pike dash, trout and koi jump,
  catfish and the Old Lanternback dive for the bed.
- **Sell & upgrade** — press B for the dockside shop: sell the basket and
  upgrade rod (steadier line), bait (faster bites, brighter lure) and
  lantern (wider light after dark).
- **Log** — press L for the angler's log of best weights across all nine
  species, including the night-only Glowfin and Old Lanternback.
- **The day** — dawn brightens to noon, dusk gilds the lake, night brings
  fireflies and glowfish; rain moves in and makes surface fish bold. When
  darkness settles the day is tallied and tomorrow begins.

Nine species, seeded ambient fish, ripples, spray, rain and a WebAudio
synth (splashes, reel clicks, catch chime) — no assets, no network, plain
static files.

## Run it

```sh
node serve.ts        # then open http://localhost:8080
```

Entry program (writes the dossier): `MAKEFUN_OUTPUT_DIR=out node main.ts`
with Node 22.18 or later. MIT licensed.
