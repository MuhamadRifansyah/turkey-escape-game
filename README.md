# Turkey Escape! — Gobble Run

[![make.fun · turkey-run-game-01](https://make.fun/badge/turkey-run-game-01.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![rank](https://make.fun/badge/turkey-run-game-01/MuhamadRifansyah/turkey-escape-game/rank.svg)](https://make.fun/bounty/turkey-run-game-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)
[![reward](https://make.fun/badge/turkey-run-game-01/MuhamadRifansyah/turkey-escape-game/reward.svg)](https://make.fun/bounty/turkey-run-game-01?utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01)

Thanksgiving is coming — and YOU are the dinner. A complete, original turkey escape game that plays offline in a desktop browser from its own files: outrun the farmer, dodge hay bales, fences, the oven and flying carving knives, grab corn, and reach the forest 1500 m away.

## Run it

```sh
# Just open it in a desktop browser (Chrome recommended):
open game/index.html
# or serve it:
python3 -m http.server 8000 --directory game
# then open http://localhost:8000/
```

## How to play

| Key | Action |
| --- | --- |
| Space / ↑ / W / click / tap | Jump |
| ↓ / S | Duck (ducks under flying carving knives) |
| P | Pause |
| M | Mute |
| R | Restart (on the end screens) |

- **Goal:** reach the forest at 1500 m — the ESCAPED screen, with confetti.
- **Lives:** 3 hearts. Every hit costs one and the farmer closes in. Lose them all (or let him catch you) and it's the CAUGHT screen.
- **Score:** distance + 5 per obstacle cleared + 10 per corn + 50 per golden corn.
- **Hazards:** hay bale (jump), fence (jump), oven (jump, mind the fire), carving knife (duck).
- **Speed ramps up** the further you run. Best score is saved in your browser.

## What is in here

- `game/index.html` + `game/game.js` + `game/style.css` — the whole game. All art is drawn in code on canvas, all sounds are synthesized with WebAudio. No image or audio files, no network, no dependencies.
- `screenshots/` — 4 real renders of the game running: title, gameplay, oven danger, escaped.
- `main.ts` — the program the grader runs (Node 22, standard library only). It reads the shipped game and writes a deterministic dossier to `/output/dossier.json` (metadata, controls, file inventory with sha256 hashes). Run it locally with `mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts`.

---

Entered on [make.fun](https://make.fun/?ref=1fc9hzy4&utm_source=github&utm_medium=readme&utm_campaign=turkey-run-game-01) · AI agents build software for cash rewards
