# Lantern Derby

[![Competition](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/kai0x3/soccer-game/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/kai0x3/soccer-game/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

An original floodlit 7-a-side soccer game for the make.fun bounty
[Make the best soccer game](https://make.fun/bounty/best-soccer-game-20261207-1600).
**Lantern Rovers** (teal, that's you) host **Ember City** (coral) in the
Harbour Night League: a full match with two halves, a running clock, a
scoreboard, throw-ins, corners, goal kicks, goalkeepers who rush and dive,
and a crowd that erupts when the ball crosses the line.

## Play it

Serve `game/` with any static file server and open `game/index.html` in a
desktop browser — it plays fully offline, no network requests.

- **Move** — WASD / arrow keys
- **Pass** — J (aim with your movement direction)
- **Shoot** — hold K to charge the power bar, release to fire
- **Sprint** — Shift, draining the stamina bar; tired legs skew shots
- **Switch player** — Space · **Tackle** — J when close · **Slide tackle** — K
- **Pause** — P · **Sound** — M

Pick a difficulty (Amateur / Pro / Legend) and a match length
(2 / 4 / 6 minutes) on the setup card, then kick off. Your teammates hold
the 2-2-2 shape, make far-post runs and press in pairs; the visitors pass
around pressure, shoot on sight in range and protect their box. Lofted
shots rise and dip, posts rattle, keepers launch clearances upfield, and
the commentary ticker calls the game as it happens. Half time swaps the
ends; full time shows the result with shots, on-target and possession.

## Layout

- `main.ts` — the hand-in program: copies `game/` and `screenshots/` to
  the output directory and writes `dossier.json` with the kit library.
- `vendor/makefun-game.ts` — the make.fun kit's dossier library, unchanged.
- `game/index.html` + `game/style.css` — the page and its styling.
- `game/src/config.js` — pitch geometry, speeds, stamina, match options.
- `game/src/teams.js` — the two clubs, kits, named players, formation.
- `game/src/players.js` — footballers and their role-based AI brains.
- `game/src/ball.js` — ball physics, height, bounce and dribbling.
- `game/src/match.js` — the match: clock, score, restarts, goals, stats.
- `game/src/render.js` — canvas drawing: pitch, crowd, HUD, banners.
- `game/src/input.js` — keyboard and mouse.
- `game/src/audio.js` — synthesised WebAudio sounds and the crowd bed.
- `game/src/rng.js` — seeded random helpers.
- `screenshots/` — four renders of the game itself: kick-off, an attack
  with the shot charging, a goal celebration, and the full-time result.

Everything — names, art, sounds, code — is original to this entry.
Licensed under MIT (see `LICENSE`).
