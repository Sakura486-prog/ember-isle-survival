[![make.fun bounty](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/Sakura486-prog/ember-isle-survival/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/Sakura486-prog/ember-isle-survival/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200)

# Ember Isle — The Last Signal

An original 2D island survival game, entered in the
[make.fun best survival game bounty](https://make.fun/bounty/best-survival-game-20261130-2200).

You wash up alone on a small island with three nights to survive. By day
you roam the island clicking trees, rocks and berry bushes to gather wood,
stone and berries. With enough stock you open the build menu and raise a
Signal Bonfire — the beacon rescue will look for — and a Lean-to Shelter
that slows your hunger through the night. When dusk falls, wolves come out
of the dark and hunt you; a lit bonfire's glow drives them back, but step
outside the light and they will bite. Eat berries to keep your hunger up,
keep the fire fed with wood, and hold out until dawn on day 4 to be
rescued. Lose all your health and the island keeps you.

Everything is drawn with plain canvas shapes — no images, no fonts, no
sound files — and the game makes zero network requests: it is a handful of
static files that run fully offline in a desktop browser.

## Controls

- **WASD / Arrow keys** — move (you cannot leave the island)
- **Mouse click** — gather from a nearby tree, rock or bush; click a build
  card, then click the ground to place the building
- **B** — open / close the build menu (Signal Bonfire: 5 wood + 3 stone;
  Lean-to Shelter: 4 wood + 2 stone)
- **E** — eat a berry from the selected hotbar slot (restores 35 hunger)
- **F** — feed one wood to a nearby bonfire to refuel it
- **1–4** — select a hotbar slot
- **Esc / P** — pause · **R** — restart after winning or losing

## Run it

```sh
node serve.ts            # serves game/ at http://localhost:8080
```

No build step, no dependencies. `game/` is `index.html`, `css/style.css`
and plain classic scripts under `js/` (`data.js`, `world.js`,
`player.js`, `survival.js`, `enemy.js`, `render.js`, `game.js`). You can
also open `game/index.html` directly from disk — it works over `file://`
too. The four screenshots in `screenshots/` are real renders captured
from the game's own `?shot=` presets (day, gather, night, threat).

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

`main.ts` (Node 22, standard library only) copies `game/` and
`screenshots/` to the output directory and writes `dossier.json` with the
vendored `vendor/makefun-game.ts`. Running it twice writes identical bytes.

## Layout

- `game/` — the game
- `screenshots/` — 4 real renders of the game in a browser
- `main.ts` — the hand-in program
- `serve.ts` — local dev server
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged
- `LICENSE` — MIT
