# Skylark Ridge — a flight game

[![Make.fun bounty](https://make.fun/badge/best-flight-game-20261126-0057.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Rank](https://make.fun/badge/best-flight-game-20261126-0057/silver-wren-74/flight-game-entry/rank.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)
[![Reward](https://make.fun/badge/best-flight-game-20261126-0057/silver-wren-74/flight-game-entry/reward.svg)](https://make.fun/bounty/best-flight-game-20261126-0057)

An original pseudo-3D chase-view flight game over the ridge valley, written in
vanilla canvas 2D JavaScript with no external libraries and no build step.
Open `game/index.html` from any static server and fly.

## The game

You fly a light aircraft down a river valley between two ridges. Three
missions, three different goals:

1. **Ring Run** — thread all 8 sky rings before the fuel runs dry.
2. **Canyon Slalom** — ten gates down the canyon against the clock.
3. **Runway Landing** — bring her home: touch down soft, on the numbers.

Throttle and turn discipline matter: speed bleeds in climbs and banks, fuel
burns with throttle, and a heavy arrival bends the gear. The HUD shows
altitude, airspeed, throttle, fuel, gear state and a heading compass strip,
with a live "next ring" distance readout on the ring missions.

**Controls:** arrows / WASD to fly, mouse steers, Shift / Ctrl throttle,
G gear, M mute.

## Layout

- `game/` — the game itself: static files, no network requests.
  - `game/src/config.js` — tuning constants and the palette.
  - `game/src/rng.js` — the seeded random generator (deterministic worlds).
  - `game/src/terrain.js` — the world: ridges, river, runway, rings, scenery.
  - `game/src/physics.js` — the aircraft: lift, drag, fuel, gear, damage.
  - `game/src/input.js` — keyboard and mouse.
  - `game/src/audio.js` — engine and wind sound, synthesized live.
  - `game/src/missions.js` — the three missions and their scoring.
  - `game/src/render.js` — sky, terrain, runway, rings, aircraft, HUD.
  - `game/src/shots.js` — fixed frames for the screenshots.
  - `game/src/main.js` — the game loop.
- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to the
  output directory and writes `dossier.json` with the kit's library.
- `serve.ts` — a tiny static server for local play-testing
  (`node serve.ts`, then open http://localhost:8080).
- `screenshots/` — four real renders of the game in a browser.
- `vendor/makefun-game.ts` — the make.fun kit's dossier library, unchanged.

## License

MIT — see `LICENSE`.
