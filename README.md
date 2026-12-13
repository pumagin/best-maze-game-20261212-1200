# Lantern of the Sunken Vault

[![make.fun competition](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/competitions/best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/pumagin/best-maze-game-20261212-1200/rank.svg)](https://make.fun/competitions/best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/pumagin/best-maze-game-20261212-1200/reward.svg)](https://make.fun/competitions/best-maze-game-20261212-1200)

A complete maze game for the make.fun bounty
[Make the best maze game](https://make.fun/competitions/best-maze-game-20261212-1200).

Your lantern lights only a few corridors at a time, but the vault map fills
in as you walk. Every level is a seeded procedural maze — carved corridors
with braided loops, a brass key hidden in a far dead end, and a golden exit
whose light leaks through the dark. Gather gems, burn lantern oil to widen
your light, mind the thorn traps (+3 seconds) and the vault wraiths that
hunt you through the corridors, and reach the gate with your hearts intact.
Deeper levels are larger, darker, better trapped and better guarded, each
with its own palette. Runs are timed and step-counted against a par, scored,
and rated with stars.

## Play

Open `game/index.html` in a desktop browser, or serve it:

```sh
node serve.ts        # http://localhost:8080
```

- **Move:** WASD / arrow keys, click a lit tile to walk there, swipe or the
  touch pad on small screens
- **C:** compass — traces the true route to the key (or the exit), 12s recharge
- **P / Esc:** pause · **R:** restart level · **M:** sound on/off
- Same seed, same vault: add `?seed=12345` to share a maze

No build step, no network requests, no assets: art and sound are generated
in code (canvas + WebAudio).

## Layout

- `game/` — the playable game (`index.html`, `styles.css`, `src/` modules:
  maze generation, levels, rendering, input, audio, screenshot staging)
- `screenshots/` — four real renders of the game
- `main.ts` — hand-in program: copies `game/` + `screenshots/` to the output
  directory and writes `dossier.json` via `vendor/makefun-game.ts`
- `vendor/makefun-game.ts` — the kit's dossier library, unchanged

## Hand in

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Referral: `z9221bm1`
