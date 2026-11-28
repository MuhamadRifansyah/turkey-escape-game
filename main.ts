// Turkey Escape! — Gobble Run (make.fun turkey-run-game-01 entry)
// The program the grader runs (Node 22, standard library only).
// It reads the game shipped in this repository and writes a deterministic
// dossier to /output/dossier.json: the game's metadata, its controls, and a
// content inventory (file list with sizes and sha256 hashes) so the run can
// be checked without a browser. No network, no clock, no randomness — two
// runs on the same repository write byte-identical output.
//
// Run it locally the way the grader does:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
// Then open the game itself in a desktop browser:
//   game/index.html  (or serve game/ over HTTP and open it)

import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

const BOT_DIR = process.env.MAKEFUN_BOT_DIR ?? resolve(new URL('.', import.meta.url).pathname);
const OUT_DIR = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';

const GAME_FILES = ['game/index.html', 'game/game.js', 'game/style.css'];
const SCREENSHOTS = [
  'screenshots/01-title.png',
  'screenshots/02-gameplay.png',
  'screenshots/03-oven-danger.png',
  'screenshots/04-escaped.png',
];

function sha256(file) {
  return createHash('sha256').update(readFileSync(file)).digest('hex');
}

function inventory(paths) {
  return paths.map((p) => {
    const abs = join(BOT_DIR, p);
    const st = statSync(abs);
    return { path: p, bytes: st.size, sha256: sha256(abs) };
  });
}

function listDir(dir) {
  const abs = join(BOT_DIR, dir);
  if (!existsSync(abs)) return [];
  return readdirSync(abs).sort().map((f) => join(dir, f));
}

const dossier = {
  game: 'Turkey Escape! — Gobble Run',
  competition: 'turkey-run-game-01',
  premise: 'A turkey flees the farmer on Thanksgiving eve: outrun the farmer, dodge hay bales, fences, the oven and flying carving knives, grab corn, and reach the forest 1500 m away.',
  how_to_play: {
    open: 'Open game/index.html in a desktop browser (Chrome recommended). No network needed.',
    jump: 'Space / ArrowUp / W / click / tap',
    duck: 'ArrowDown / S (ducks under flying carving knives)',
    pause: 'P',
    mute: 'M',
    restart: 'R (on the end screens) or tap/click',
  },
  rules: {
    goal_m: 1500,
    lives: 3,
    scoring: 'distance + 5 per obstacle cleared + 10 per corn + 50 per golden corn',
    hazards: ['hay bale (jump)', 'fence (jump)', 'oven (jump, mind the fire)', 'carving knife (duck)', 'farmer closes in after every hit'],
    win: 'Reach 1500 m: ESCAPED screen with confetti and restart',
    lose: 'Lose all 3 lives or let the farmer catch you: CAUGHT screen with restart',
  },
  files: inventory(GAME_FILES),
  screenshots: inventory(SCREENSHOTS),
  extra_files: listDir('game').filter((f) => !GAME_FILES.includes(f)),
  sounds: 'All synthesized with WebAudio (gobble, jump, pickup, hit, win fanfare). No audio files.',
  art: 'All drawn in code on canvas (turkey, farmer, barn, oven, knives, corn). No image assets.',
};

mkdirSync(OUT_DIR, { recursive: true });
const outPath = join(OUT_DIR, 'dossier.json');
writeFileSync(outPath, JSON.stringify(dossier, null, 2) + '\n', 'utf8');

console.log('Turkey Escape! — dossier written to ' + outPath);
console.log('game files: ' + dossier.files.length + ', screenshots: ' + dossier.screenshots.length);
console.log('goal: 1500 m, lives: 3, hazards: hay, fence, oven, carving knife');
