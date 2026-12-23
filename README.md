# Lantern Drift Grand Prix 🏮

[![make.fun](https://make.fun/badge/best-kart-racer-game-20261222-1600.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![rank](https://make.fun/badge/best-kart-racer-game-20261222-1600/azna110/kart-racer-549/rank.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)
[![reward](https://make.fun/badge/best-kart-racer-game-20261222-1600/azna110/kart-racer-549/reward.svg)](https://make.fun/c/best-kart-racer-game-20261222-1600)

An original kart racer for the [make.fun best kart racer game bounty](https://make.fun/c/best-kart-racer-game-20261222-1600): eight lantern-lit karts, three circuits, drift-to-boost cornering, and comeback items that can turn a race on the final lap.

## The race

- **8 karts on a grid**, 3 laps, live positions and standings, a minimap, lap/best-lap timing and a checkered finish you can cross first.
- **3 original tracks** — Lantern Harbor (dusk docks + a gravel shortcut behind the fish market), Ember Canyon (red-rock switchbacks) and Frostpine Loop (snowy pines + shortcut) — each with its own scenery, kerbs and racing line.
- **Drift with intent**: hold Shift through a corner to charge blue, then orange; release for a boost or a super boost. Smoke, sparks and a charge bar read the state at a glance.
- **Items that create comebacks**, rolled by race position: Ember Boost 🔥, Bubble Shield 🫧, Ink Slick 🖤, a homing Comet ☄️, and the rare Lantern Star ⭐ (invincible + fast) for karts at the back. Item boxes, boost pads and coin arcs (coins raise your top speed) dot every lap.
- **AI rivals** follow the racing line, brake for hairpins, drift, dodge each other and use their items; three rival-speed levels (Cruise / Club / Grand Prix).
- Synthesized sound (engine, drift, chimes, countdown, fanfare) — no audio files. Deterministic seeded simulation: the same seed always plays the same race.

## Controls

| Action | Keys |
|---|---|
| Gas / brake-reverse | ↑/W · ↓/S |
| Steer | ←→ / A D |
| Drift (release = boost) | Shift / X |
| Use item | Space |
| Pause · Restart · Menu | P/Esc · R · M |
| Mute | N |

Touch buttons appear on mobile; the menu is clickable/tappable (1/2/3 picks a track, ←/→ rival speed, Enter races).

## Run it

Static files, no build step, no network: serve `game/` with any static server, or

```sh
node serve.ts   # http://localhost:8080
```

Hand-in (copies `game/` + `screenshots/` to `/output` and writes `dossier.json`):

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

Source layout: `game/src/track.js` (circuits + spline), `race.js` (physics, AI, items, laps), `render.js` (world), `render-hud.js` (HUD/menu/results), `input.js`, `audio.js`, `random.js` (seeded RNG), `main.js` (state machine + screenshot poses).

MIT licensed — see `LICENSE`.
