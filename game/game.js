/* Turkey Escape! — Gobble Run
 * An original endless-runner: a turkey flees the farmer on Thanksgiving eve,
 * dodging hay bales, fences, the oven and flying carving knives, grabbing corn
 * on the way to the forest 1500 m away. All art is drawn in code, all sounds
 * are synthesized with WebAudio. No external assets, no network.
 * Controls: Space / Up / click / tap = jump, Down = duck, P = pause, M = mute,
 * R = restart on the end screens.
 */
'use strict';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const W = 960, H = 540;
const GROUND_Y = 462;            // y of the ground line
const GOAL_M = 1500;             // metres to the forest = freedom
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot') || '';   // ?shot=title|play|oven|escaped (for screenshots)

// ---------- seeded RNG (stable demo scenes; gameplay uses Math.random) ----------
function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// ---------- game state ----------
const S = {
  mode: 'title',           // title | play | caught | escaped | paused
  t: 0,                    // frames since run start
  time: 0,                 // global animation clock (s)
  dist: 0,                 // metres run
  score: 0,
  lives: 3,
  speed: 6,                // px per frame, ramps up
  best: 0,
  muted: false,
  flash: 0,                // red damage flash timer
  shake: 0,                // screen shake timer
  confetti: [],
  obstacles: [],
  corns: [],
  clouds: [],
  birds: [],
  spawnIn: 50,
  cornIn: 90,
  invuln: 0,               // brief invulnerability after a hit
};
try { S.best = parseInt(localStorage.getItem('turkeyEscapeBest') || '0', 10) || 0; } catch (e) { S.best = 0; }

const turkey = {
  x: 170, y: GROUND_Y, vy: 0, w: 74, h: 62,
  jumping: false, ducking: false, runPhase: 0, flap: 0,
};
const farmer = { x: 52, catchUp: 0 };   // catchUp 0..1 : how close the farmer is

// ---------- input ----------
const keys = {};
function doJump() {
  if (S.mode === 'title') { startRun(); return; }
  if (S.mode === 'caught' || S.mode === 'escaped') { startRun(); return; }
  if (S.mode === 'paused') { S.mode = 'play'; return; }
  if (S.mode !== 'play') return;
  if (!turkey.jumping) {
    turkey.vy = -17.5; turkey.jumping = true; turkey.flap = 1;
    sfxJump();
  }
}
function doDuck(on) {
  if (S.mode === 'play') turkey.ducking = on;
}
window.addEventListener('keydown', (e) => {
  if (e.repeat) return;
  keys[e.code] = true;
  if (e.code === 'Space' || e.code === 'ArrowUp' || e.code === 'KeyW') { e.preventDefault(); doJump(); }
  if (e.code === 'ArrowDown' || e.code === 'KeyS') { e.preventDefault(); doDuck(true); }
  if (e.code === 'KeyP') { if (S.mode === 'play') S.mode = 'paused'; else if (S.mode === 'paused') S.mode = 'play'; }
  if (e.code === 'KeyM') { S.muted = !S.muted; }
  if (e.code === 'KeyR' && (S.mode === 'caught' || S.mode === 'escaped')) startRun();
});
window.addEventListener('keyup', (e) => {
  keys[e.code] = false;
  if (e.code === 'ArrowDown' || e.code === 'KeyS') doDuck(false);
});
canvas.addEventListener('pointerdown', (e) => { e.preventDefault(); doJump(); });
document.getElementById('btnJump').addEventListener('pointerdown', (e) => { e.preventDefault(); doJump(); });
document.getElementById('btnDuck').addEventListener('pointerdown', (e) => { e.preventDefault(); doDuck(true); });
document.getElementById('btnDuck').addEventListener('pointerup', () => doDuck(false));
document.getElementById('btnDuck').addEventListener('pointerleave', () => doDuck(false));

// ---------- audio: everything synthesized, no files ----------
let AC = null;
function audio() {
  if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { AC = null; } }
  if (AC && AC.state === 'suspended') AC.resume();
  return AC;
}
function tone(freq, dur, type, vol, slideTo, delay) {
  if (S.muted) return;
  const ac = audio(); if (!ac) return;
  const t0 = ac.currentTime + (delay || 0);
  const o = ac.createOscillator(), g = ac.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t0);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t0 + dur);
  g.gain.setValueAtTime(vol || 0.12, t0);
  g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
  o.connect(g); g.connect(ac.destination);
  o.start(t0); o.stop(t0 + dur + 0.02);
}
function noiseBurst(dur, vol, freq) {
  if (S.muted) return;
  const ac = audio(); if (!ac) return;
  const len = Math.floor(ac.sampleRate * dur);
  const buf = ac.createBuffer(1, len, ac.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < len; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / len);
  const src = ac.createBufferSource(); src.buffer = buf;
  const f = ac.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = freq || 900;
  const g = ac.createGain(); g.gain.value = vol || 0.2;
  src.connect(f); f.connect(g); g.connect(ac.destination);
  src.start();
}
function sfxJump() { tone(280, 0.16, 'sine', 0.14, 620); }
function sfxPickup() { tone(880, 0.08, 'square', 0.07); tone(1320, 0.12, 'square', 0.07, null, 0.07); }
function sfxGolden() { [523, 659, 784, 1046].forEach((f, i) => tone(f, 0.12, 'triangle', 0.1, null, i * 0.07)); }
function sfxHit() { noiseBurst(0.22, 0.3, 700); tone(140, 0.25, 'square', 0.14, 60); }
function sfxGobble() {
  // a turkey gobble: fast descending "gob-gob-gob"
  [0, 0.09, 0.18, 0.3].forEach((d, i) => {
    tone(340 - i * 30, 0.09, 'square', 0.09, 170 - i * 10, d);
  });
}
function sfxWin() { [523, 659, 784, 1046, 1318].forEach((f, i) => tone(f, 0.22, 'triangle', 0.12, null, i * 0.11)); }
function sfxCaught() { [392, 330, 262, 196].forEach((f, i) => tone(f, 0.3, 'sawtooth', 0.1, null, i * 0.16)); }

// ---------- drawing helpers ----------
function rr(x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}
function ellipse(x, y, rx, ry, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
}
function circle(x, y, r, color) {
  ctx.fillStyle = color;
  ctx.beginPath(); ctx.arc(x, y, r, 0, Math.PI * 2); ctx.fill();
}
function text(str, x, y, size, color, align, weight, outline) {
  ctx.font = (weight || '800') + ' ' + size + 'px "Trebuchet MS", Verdana, sans-serif';
  ctx.textAlign = align || 'center'; ctx.textBaseline = 'middle';
  if (outline) { ctx.lineWidth = Math.max(3, size / 7); ctx.strokeStyle = outline; ctx.strokeText(str, x, y); }
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}

// ---------- scenery ----------
function initScenery() {
  S.clouds = [];
  for (let i = 0; i < 6; i++) S.clouds.push({ x: Math.random() * W, y: 30 + Math.random() * 90, s: 0.6 + Math.random() * 0.9, v: 0.2 + Math.random() * 0.3 });
  S.birds = [];
  for (let i = 0; i < 3; i++) S.birds.push({ x: Math.random() * W, y: 60 + Math.random() * 70, v: 0.6 + Math.random() * 0.5, ph: Math.random() * 6 });
}
initScenery();

function drawSky() {
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#7ec8f7'); g.addColorStop(0.55, '#a8dcf5'); g.addColorStop(1, '#ffe9b0');
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // sun
  circle(830, 74, 34, '#ffd93b');
  circle(830, 74, 44, 'rgba(255,217,59,0.25)');
  // clouds
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  for (const c of S.clouds) {
    ctx.beginPath();
    ctx.ellipse(c.x, c.y, 46 * c.s, 16 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x - 26 * c.s, c.y + 5 * c.s, 26 * c.s, 12 * c.s, 0, 0, Math.PI * 2);
    ctx.ellipse(c.x + 28 * c.s, c.y + 5 * c.s, 28 * c.s, 13 * c.s, 0, 0, Math.PI * 2);
    ctx.fill();
  }
  // birds
  ctx.strokeStyle = '#33506b'; ctx.lineWidth = 2.5; ctx.lineCap = 'round';
  for (const b of S.birds) {
    const w = Math.sin(S.time * 6 + b.ph) * 5;
    ctx.beginPath();
    ctx.moveTo(b.x - 9, b.y + w); ctx.quadraticCurveTo(b.x, b.y - 5, b.x + 9, b.y + w);
    ctx.stroke();
  }
}
function drawHills() {
  ctx.fillStyle = '#8fce7d';
  ctx.beginPath(); ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, GROUND_Y - 46 - Math.sin((x + S.dist * 3) * 0.008) * 18);
  ctx.lineTo(W, GROUND_Y); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#6db95e';
  ctx.beginPath(); ctx.moveTo(0, GROUND_Y);
  for (let x = 0; x <= W; x += 20) ctx.lineTo(x, GROUND_Y - 16 - Math.sin((x + S.dist * 6) * 0.012) * 10);
  ctx.lineTo(W, GROUND_Y); ctx.closePath(); ctx.fill();
}
function drawBarn(x) {
  ctx.save(); ctx.translate(x, GROUND_Y);
  ctx.fillStyle = '#b03a2e'; ctx.fillRect(-70, -118, 140, 118);
  ctx.fillStyle = '#8e2b20';
  ctx.beginPath(); ctx.moveTo(-82, -118); ctx.lineTo(0, -168); ctx.lineTo(82, -118); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#fff'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(-70, -118); ctx.lineTo(70, -118); ctx.stroke();
  // door with X brace
  ctx.fillStyle = '#7d241a'; ctx.fillRect(-26, -64, 52, 64);
  ctx.strokeStyle = '#e8b64c'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.moveTo(-26, -64); ctx.lineTo(26, 0); ctx.moveTo(26, -64); ctx.lineTo(-26, 0); ctx.stroke();
  ctx.fillStyle = '#f7e6c4'; ctx.fillRect(-58, -102, 20, 20); ctx.fillRect(38, -102, 20, 20);
  ctx.restore();
}
function drawTree(x, s) {
  ctx.save(); ctx.translate(x, GROUND_Y); ctx.scale(s, s);
  ctx.fillStyle = '#7a4a21'; ctx.fillRect(-7, -52, 14, 52);
  ctx.fillStyle = '#2e8b47';
  circle(0, -78, 30, '#2e8b47'); circle(-24, -58, 20, '#37a355'); circle(24, -58, 20, '#37a355');
  circle(0, -58, 26, '#2e8b47');
  ctx.fillStyle = '#c0392b';
  circle(-14, -70, 4, '#c0392b'); circle(12, -84, 4, '#e74c3c'); circle(20, -62, 4, '#c0392b');
  ctx.restore();
}
function drawGround() {
  ctx.fillStyle = '#a9803e'; ctx.fillRect(0, GROUND_Y, W, H - GROUND_Y);
  ctx.fillStyle = '#8a6a2f'; ctx.fillRect(0, GROUND_Y, W, 6);
  ctx.fillStyle = '#7cbd4f';
  for (let x = -((S.dist * 8) % 26); x < W; x += 26) {
    ctx.beginPath(); ctx.moveTo(x, GROUND_Y + 2); ctx.lineTo(x + 5, GROUND_Y - 8); ctx.lineTo(x + 10, GROUND_Y + 2); ctx.fill();
  }
  // fence posts scrolling past
  ctx.fillStyle = '#8a5a2b';
  const off = (S.dist * 8) % 130;
  for (let x = -off; x < W + 130; x += 130) {
    ctx.fillRect(x, GROUND_Y - 34, 8, 34);
    ctx.fillRect(x + 8, GROUND_Y - 30, 122, 5);
    ctx.fillRect(x + 8, GROUND_Y - 18, 122, 5);
  }
}

// ---------- characters & hazards (all drawn in code) ----------
function drawTurkey(x, y, ducking, phase, flap) {
  ctx.save(); ctx.translate(x, y);
  const legSwing = Math.sin(phase) * 9;
  // legs
  ctx.strokeStyle = '#e67e22'; ctx.lineWidth = 4; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-8, -14); ctx.lineTo(-8 + legSwing, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(8, -14); ctx.lineTo(8 - legSwing, 0); ctx.stroke();
  // fanned tail feathers
  const tailCols = ['#c0392b', '#e67e22', '#f1c40f', '#27ae60', '#8e44ad'];
  for (let i = 0; i < 5; i++) {
    const a = (-0.9 + i * 0.45) + Math.sin(phase * 0.5) * 0.03;
    ctx.save(); ctx.rotate(a);
    ctx.fillStyle = tailCols[i];
    ctx.beginPath(); ctx.ellipse(-34, -26, 9, 26, 0, 0, Math.PI * 2); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.85)';
    ctx.beginPath(); ctx.arc(-34, -44, 4, 0, Math.PI * 2); ctx.fill();
    ctx.restore();
  }
  // body
  const bodyH = ducking ? 24 : 34;
  ctx.fillStyle = '#8a5a2b';
  ctx.beginPath(); ctx.ellipse(0, -22, 30, bodyH, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#a9713d';
  ctx.beginPath(); ctx.ellipse(-4, -26, 20, 22, 0, 0, Math.PI * 2); ctx.fill();
  // wing (flaps on jump)
  const wingA = flap > 0 ? -0.9 + Math.sin(S.time * 22) * 0.5 : Math.sin(phase) * 0.15;
  ctx.save(); ctx.translate(-2, -26); ctx.rotate(wingA);
  ctx.fillStyle = '#6e4520';
  ctx.beginPath(); ctx.ellipse(-12, 0, 18, 10, 0, 0, Math.PI * 2); ctx.fill();
  ctx.restore();
  // neck + head
  const headY = ducking ? -34 : -52;
  ctx.fillStyle = '#a9713d'; ctx.fillRect(16, headY, 10, 22);
  circle(24, headY - 4, 12, '#b07a45');
  // beak + wattle
  ctx.fillStyle = '#f39c12';
  ctx.beginPath(); ctx.moveTo(34, headY - 6); ctx.lineTo(46, headY - 2); ctx.lineTo(34, headY + 2); ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#e74c3c';
  ctx.beginPath(); ctx.ellipse(30, headY + 8, 4, 8, 0.3, 0, Math.PI * 2); ctx.fill();
  // eye
  circle(27, headY - 7, 3.4, '#fff'); circle(28, headY - 7, 1.8, '#222');
  ctx.restore();
}

function drawFarmer(x, y, phase, close) {
  ctx.save(); ctx.translate(x, y);
  const swing = Math.sin(phase) * 10;
  // legs (overalls)
  ctx.strokeStyle = '#2c4a7c'; ctx.lineWidth = 7; ctx.lineCap = 'round';
  ctx.beginPath(); ctx.moveTo(-6, -34); ctx.lineTo(-6 + swing, 0); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(6, -34); ctx.lineTo(6 - swing, 0); ctx.stroke();
  // body: plaid shirt + overalls
  ctx.fillStyle = '#c0392b'; rr(-16, -72, 32, 40, 6); ctx.fill();
  ctx.fillStyle = '#2c4a7c'; rr(-13, -52, 26, 52, 4); ctx.fill();
  // arm holding pitchfork, pumping
  ctx.strokeStyle = '#e8b88a'; ctx.lineWidth = 6;
  ctx.beginPath(); ctx.moveTo(10, -64); ctx.lineTo(26, -40 + Math.sin(phase) * 4); ctx.stroke();
  // pitchfork
  ctx.strokeStyle = '#7a4a21'; ctx.lineWidth = 4;
  ctx.beginPath(); ctx.moveTo(26, -96); ctx.lineTo(30, -28); ctx.stroke();
  ctx.strokeStyle = '#b9c4cc'; ctx.lineWidth = 3;
  for (const dx of [-4, 0, 4]) {
    ctx.beginPath(); ctx.moveTo(26 + dx, -96); ctx.lineTo(26 + dx, -112); ctx.stroke();
  }
  // head + straw hat + beard
  circle(2, -82, 13, '#f0c08a');
  ctx.fillStyle = '#f5d76e';
  ctx.beginPath(); ctx.ellipse(2, -92, 22, 6, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillRect(-8, -106, 20, 14);
  ctx.fillStyle = '#fff';
  ctx.beginPath(); ctx.ellipse(2, -72, 9, 6, 0, 0, Math.PI); ctx.fill();
  // angry eyes
  ctx.fillStyle = '#222';
  circle(-2, -84, 2, '#222'); circle(7, -84, 2, '#222');
  ctx.strokeStyle = '#222'; ctx.lineWidth = 2;
  ctx.beginPath(); ctx.moveTo(-5, -89); ctx.lineTo(0, -87); ctx.stroke();
  ctx.beginPath(); ctx.moveTo(10, -89); ctx.lineTo(5, -87); ctx.stroke();
  if (close) text('!', 2, -122, 30, '#e74c3c', 'center', '900', '#fff');
  ctx.restore();
}

function drawHay(x, y) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#d9a441';
  ctx.beginPath(); ctx.ellipse(0, -16, 30, 20, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#e8b64c';
  ctx.beginPath(); ctx.ellipse(0, -20, 24, 14, 0, 0, Math.PI * 2); ctx.fill();
  ctx.strokeStyle = '#a67c1a'; ctx.lineWidth = 2;
  for (let i = -2; i <= 2; i++) {
    ctx.beginPath(); ctx.moveTo(i * 10, -32); ctx.lineTo(i * 10 + 4, -6); ctx.stroke();
  }
  ctx.restore();
}
function drawFence(x, y) {
  ctx.save(); ctx.translate(x, y);
  ctx.fillStyle = '#8a5a2b';
  ctx.fillRect(-30, -52, 10, 52); ctx.fillRect(20, -52, 10, 52);
  ctx.fillRect(-32, -50, 64, 7); ctx.fillRect(-32, -30, 64, 7);
  ctx.fillStyle = '#6e4520';
  ctx.beginPath(); ctx.moveTo(-30, -52); ctx.lineTo(-25, -60); ctx.lineTo(-20, -52); ctx.closePath(); ctx.fill();
  ctx.beginPath(); ctx.moveTo(20, -52); ctx.lineTo(25, -60); ctx.lineTo(30, -52); ctx.closePath(); ctx.fill();
  ctx.restore();
}
function drawOven(x, y, t) {
  ctx.save(); ctx.translate(x, y);
  const flick = 0.75 + Math.sin(t * 11) * 0.25;
  ctx.fillStyle = 'rgba(255,120,20,' + (0.25 * flick) + ')';
  ctx.beginPath(); ctx.ellipse(0, -30, 52, 44, 0, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = '#5d6d7e'; rr(-34, -64, 68, 64, 8); ctx.fill();
  ctx.fillStyle = '#2e4053'; rr(-26, -52, 52, 40, 6); ctx.fill();
  // fire inside
  ctx.fillStyle = '#ff7b00';
  ctx.beginPath();
  ctx.moveTo(-20, -14);
  ctx.quadraticCurveTo(-14, -44 * flick, 0, -34 - 10 * flick);
  ctx.quadraticCurveTo(14, -44 * flick, 20, -14);
  ctx.closePath(); ctx.fill();
  ctx.fillStyle = '#ffd93b';
  ctx.beginPath();
  ctx.moveTo(-10, -14);
  ctx.quadraticCurveTo(-6, -32 * flick, 0, -26 - 6 * flick);
  ctx.quadraticCurveTo(6, -32 * flick, 10, -14);
  ctx.closePath(); ctx.fill();
  // knobs + smoke
  circle(-18, -58, 3, '#e74c3c'); circle(-8, -58, 3, '#e74c3c'); circle(2, -58, 3, '#e74c3c');
  ctx.fillStyle = 'rgba(200,200,200,0.5)';
  circle(8 + Math.sin(t * 2) * 6, -84 - ((t * 14) % 26), 7, 'rgba(200,200,200,0.45)');
  ctx.restore();
}
function drawKnife(x, y, t) {
  ctx.save(); ctx.translate(x, y); ctx.rotate(Math.sin(t * 3) * 0.25 - 0.5);
  ctx.fillStyle = '#dfe6ea';
  ctx.beginPath(); ctx.moveTo(-34, -6); ctx.lineTo(14, -10); ctx.lineTo(34, 0); ctx.lineTo(14, 10); ctx.lineTo(-34, 6); ctx.closePath(); ctx.fill();
  ctx.strokeStyle = '#aab7c0'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(-30, -4); ctx.lineTo(10, -7); ctx.stroke();
  ctx.fillStyle = '#5d4037'; rr(-48, -8, 16, 16, 4); ctx.fill();
  ctx.fillStyle = '#ffd93b'; circle(-44, 0, 2.5, '#ffd93b'); circle(-38, 0, 2.5, '#ffd93b');
  ctx.restore();
}
function drawCorn(x, y, golden, t) {
  ctx.save(); ctx.translate(x, y + Math.sin(t * 4 + x) * 3);
  ctx.fillStyle = golden ? '#f39c12' : '#f7d154';
  ctx.beginPath(); ctx.ellipse(0, 0, 12, 18, 0.4, 0, Math.PI * 2); ctx.fill();
  ctx.fillStyle = golden ? '#ffd93b' : '#ffe98a';
  for (let r = -1; r <= 1; r++) for (let c = -1; c <= 1; c++) circle(r * 5, c * 7, 2.6, golden ? '#ffd93b' : '#ffe98a');
  ctx.fillStyle = '#27ae60';
  ctx.beginPath(); ctx.moveTo(-8, 12); ctx.lineTo(8, 12); ctx.lineTo(0, 22); ctx.closePath(); ctx.fill();
  if (golden) { ctx.strokeStyle = 'rgba(255,217,59,0.9)'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(0, 0, 22, 0, Math.PI * 2); ctx.stroke(); }
  ctx.restore();
}

// ---------- spawning ----------
function spawnObstacle() {
  const r = Math.random();
  let type;
  if (S.dist < 120) type = 'hay';
  else if (r < 0.34) type = 'hay';
  else if (r < 0.58) type = 'fence';
  else if (r < 0.8) type = 'oven';
  else type = 'knife';
  S.obstacles.push({ type, x: W + 60, y: type === 'knife' ? GROUND_Y - 96 : GROUND_Y, passed: false, w: type === 'knife' ? 84 : 62, h: type === 'oven' ? 66 : type === 'knife' ? 22 : 52 });
}
function spawnCornRow() {
  const n = 3 + Math.floor(Math.random() * 3);
  const golden = Math.random() < 0.14;
  const y = Math.random() < 0.3 ? GROUND_Y - 120 : GROUND_Y - 46;
  for (let i = 0; i < n; i++) S.corns.push({ x: W + 60 + i * 44, y, golden, got: false });
}

// ---------- run control ----------
function startRun() {
  S.mode = 'play'; S.t = 0; S.dist = 0; S.score = 0; S.lives = 3;
  S.speed = 6; S.obstacles = []; S.corns = []; S.confetti = [];
  S.spawnIn = 55; S.cornIn = 110; S.invuln = 0; S.flash = 0;
  turkey.y = GROUND_Y; turkey.vy = 0; turkey.jumping = false; turkey.ducking = false;
  farmer.x = 52; farmer.catchUp = 0;
  sfxGobble();
}
function endRun(escaped) {
  S.mode = escaped ? 'escaped' : 'caught';
  if (S.score > S.best) { S.best = S.score; try { localStorage.setItem('turkeyEscapeBest', String(S.best)); } catch (e) {} }
  if (escaped) { sfxWin(); for (let i = 0; i < 90; i++) S.confetti.push({ x: Math.random() * W, y: -20 - Math.random() * 200, v: 2 + Math.random() * 3, c: ['#e74c3c', '#f1c40f', '#27ae60', '#3498db', '#9b59b6'][i % 5], s: 5 + Math.random() * 6, r: Math.random() * 6 }); }
  else sfxCaught();
}
function hitObstacle() {
  if (S.invuln > 0) return;
  S.lives--; S.invuln = 70; S.flash = 12; S.shake = 14;
  farmer.catchUp = Math.min(1, farmer.catchUp + 0.34);
  sfxHit();
  if (S.lives <= 0) endRun(false);
}

// ---------- update ----------
function update() {
  S.time += 1 / 60;
  for (const c of S.clouds) { c.x -= c.v; if (c.x < -70) { c.x = W + 70; c.y = 30 + Math.random() * 90; } }
  for (const b of S.birds) { b.x -= b.v; if (b.x < -20) { b.x = W + 20; b.y = 60 + Math.random() * 70; } }
  if (S.flash > 0) S.flash--;
  if (S.shake > 0) S.shake--;
  if (S.invuln > 0) S.invuln--;
  // Screenshot mode: freeze the arranged scene (time still animates fire,
  // clouds and the turkey's legs, but nothing moves, spawns or collides).
  if (SHOT && S.mode === 'play') { turkey.runPhase += 0.25; return; }
  if (S.mode === 'escaped') {
    for (const p of S.confetti) { p.y += p.v; p.r += 0.05; if (p.y > H + 20) p.y = -20; }
    return;
  }
  if (S.mode !== 'play') return;
  S.t++;
  S.speed = Math.min(12.5, 6 + S.dist * 0.0045);
  S.dist += S.speed * 0.045;
  S.score += Math.floor(S.speed * 0.06);
  turkey.runPhase += S.speed * 0.045;
  if (turkey.flap > 0) turkey.flap -= 0.05;
  // gravity
  if (turkey.jumping) {
    turkey.vy += 0.8; turkey.y += turkey.vy;
    if (turkey.y >= GROUND_Y) { turkey.y = GROUND_Y; turkey.vy = 0; turkey.jumping = false; }
  }
  // farmer lurks / closes in after hits, falls back slowly
  farmer.catchUp = Math.max(0, farmer.catchUp - 0.0016);
  farmer.x = 52 + farmer.catchUp * 74;
  if (farmer.x > turkey.x - 66) { endRun(false); return; }
  // spawn
  if (--S.spawnIn <= 0) { spawnObstacle(); S.spawnIn = Math.max(40, 88 - S.dist * 0.02) + Math.random() * 46; }
  if (--S.cornIn <= 0) { spawnCornRow(); S.cornIn = 170 + Math.random() * 160; }
  // obstacles
  for (const o of S.obstacles) {
    o.x -= S.speed;
    if (!o.passed && o.x + o.w / 2 < turkey.x - turkey.w / 2) { o.passed = true; S.score += 5; }
  }
  S.obstacles = S.obstacles.filter(o => o.x > -120);
  // corn
  for (const c of S.corns) {
    c.x -= S.speed;
    if (!c.got && Math.abs(c.x - turkey.x) < 46 && Math.abs(c.y - (turkey.y - 34)) < 52) {
      c.got = true; S.score += c.golden ? 50 : 10;
      if (c.golden) sfxGolden(); else sfxPickup();
    }
  }
  S.corns = S.corns.filter(c => c.x > -60 && !c.got);
  // collisions (forgiving hitbox: inset 20px each side)
  const th = turkey.ducking ? 40 : 62, tw = turkey.w;
  const ty = turkey.y - th;
  for (const o of S.obstacles) {
    const ox = o.x - o.w / 2, oy = o.y - o.h, ow = o.w, oh = o.h;
    const overlap = turkey.x + tw / 2 - 20 > ox && turkey.x - tw / 2 + 20 < ox + ow && ty + th - 6 > oy && ty < oy + oh;
    if (overlap) { hitObstacle(); S.obstacles.splice(S.obstacles.indexOf(o), 1); break; }
  }
  // goal!
  if (S.dist >= GOAL_M) endRun(true);
}

// ---------- HUD & screens ----------
function drawHUD() {
  // hearts
  for (let i = 0; i < 3; i++) {
    const x = 30 + i * 34, y = 30;
    ctx.fillStyle = i < S.lives ? '#e74c3c' : 'rgba(255,255,255,0.35)';
    ctx.beginPath();
    ctx.moveTo(x, y + 8);
    ctx.bezierCurveTo(x - 12, y - 4, x - 6, y - 12, x, y - 4);
    ctx.bezierCurveTo(x + 6, y - 12, x + 12, y - 4, x, y + 8);
    ctx.fill();
  }
  // progress bar to the forest
  const bx = W / 2 - 170, by = 18, bw = 340, bh = 12;
  ctx.fillStyle = 'rgba(0,0,0,0.35)'; rr(bx - 2, by - 2, bw + 4, bh + 4, 8); ctx.fill();
  ctx.fillStyle = '#27ae60'; rr(bx, by, bw * Math.min(1, S.dist / GOAL_M), bh, 6); ctx.fill();
  text('🌲', bx + bw + 18, by + 6, 20, '#fff');
  text('SCORE ' + S.score, W - 24, 26, 22, '#fff', 'right', '900', 'rgba(0,0,0,0.45)');
  text(Math.floor(S.dist) + ' m', W / 2, 52, 20, '#fff', 'center', '800', 'rgba(0,0,0,0.45)');
  text('BEST ' + Math.max(S.best, S.score), 24, 58, 15, 'rgba(255,255,255,0.9)', 'left', '700');
  if (S.muted) text('🔇 MUTED', W - 24, 54, 15, '#fff', 'right', '700');
}
function panel(x, y, w, h) {
  ctx.fillStyle = 'rgba(20,32,22,0.82)';
  rr(x, y, w, h, 18); ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.25)'; ctx.lineWidth = 2;
  rr(x, y, w, h, 18); ctx.stroke();
}
function drawTitle() {
  panel(W / 2 - 330, 62, 660, 330);
  text('🦃  TURKEY ESCAPE!', W / 2, 112, 46, '#ffd93b', 'center', '900', '#7a4a21');
  text('GOBBLE RUN', W / 2, 152, 24, '#fff', 'center', '800');
  text('Thanksgiving is coming — and YOU are the dinner.', W / 2, 196, 19, '#ffe9b0');
  text('Outrun the farmer, dodge the oven and the carving knife,', W / 2, 226, 18, '#fff');
  text('grab corn and reach the forest 1500 m away!', W / 2, 252, 18, '#fff');
  const pulse = 0.7 + Math.sin(S.time * 4) * 0.3;
  ctx.globalAlpha = pulse;
  text('▶  PRESS SPACE OR TAP TO START  ◀', W / 2, 306, 22, '#7ee081');
  ctx.globalAlpha = 1;
  text('Jump: Space / Up / tap      Duck: Down      Pause: P      Mute: M', W / 2, 346, 15, '#cfe3cf');
  text('Best score: ' + S.best, W / 2, 374, 15, '#ffd93b');
  drawTurkey(120, GROUND_Y, false, S.time * 6, 0);
}
function drawEnd(escaped) {
  panel(W / 2 - 320, 90, 640, 300);
  if (escaped) {
    text('🎉  ESCAPED!', W / 2, 140, 48, '#7ee081', 'center', '900', '#145a1e');
    text('You made it to the forest — no Thanksgiving dinner today!', W / 2, 190, 19, '#fff');
    text('The farmer is still looking for you...', W / 2, 218, 17, '#ffe9b0');
  } else {
    text('😱  CAUGHT!', W / 2, 140, 48, '#ff6b5e', 'center', '900', '#5e1414');
    text('The farmer got you. Dinner is served...', W / 2, 190, 19, '#fff');
    text('The oven was already warm. Better luck next run!', W / 2, 218, 17, '#ffe9b0');
  }
  text('Distance: ' + Math.floor(S.dist) + ' m      Score: ' + S.score + '      Best: ' + S.best, W / 2, 262, 20, '#fff');
  const pulse = 0.7 + Math.sin(S.time * 4) * 0.3;
  ctx.globalAlpha = pulse;
  text('PRESS R OR TAP TO RUN AGAIN', W / 2, 316, 20, '#ffd93b');
  ctx.globalAlpha = 1;
  text('Tip: knives fly at head height — DUCK under them!', W / 2, 356, 15, '#cfe3cf');
  if (escaped) for (const p of S.confetti) { ctx.fillStyle = p.c; ctx.save(); ctx.translate(p.x, p.y); ctx.rotate(p.r); ctx.fillRect(-p.s / 2, -p.s / 2, p.s, p.s * 0.6); ctx.restore(); }
}
function drawPaused() {
  panel(W / 2 - 200, H / 2 - 70, 400, 140);
  text('⏸  PAUSED', W / 2, H / 2 - 22, 34, '#fff', 'center', '900');
  text('Press P to keep running', W / 2, H / 2 + 24, 18, '#cfe3cf');
}

// ---------- render ----------
function render() {
  ctx.save();
  if (S.shake > 0) ctx.translate((Math.random() - 0.5) * 8, (Math.random() - 0.5) * 8);
  drawSky();
  drawHills();
  drawBarn(760 - (S.dist * 2 % 1400));
  drawTree(240 - (S.dist * 3 % 1100), 1);
  drawTree(880 - (S.dist * 3 % 1100), 0.7);
  drawGround();
  if (S.mode !== 'title') {
    for (const c of S.corns) drawCorn(c.x, c.y, c.golden, S.time);
    for (const o of S.obstacles) {
      if (o.type === 'hay') drawHay(o.x, o.y);
      else if (o.type === 'fence') drawFence(o.x, o.y);
      else if (o.type === 'oven') drawOven(o.x, o.y, S.time);
      else drawKnife(o.x, o.y, S.time);
    }
    // farmer (hidden on title)
    if (S.mode !== 'escaped') drawFarmer(farmer.x, GROUND_Y, S.time * 9 + S.dist * 0.1, farmer.catchUp > 0.5);
    // turkey (blink while invulnerable)
    if (!(S.invuln > 0 && Math.floor(S.time * 12) % 2 === 0)) {
      drawTurkey(turkey.x, turkey.y, turkey.ducking, turkey.runPhase, turkey.flap);
    }
  } else {
    drawTurkey(120, GROUND_Y, false, S.time * 6, 0);
    drawFarmer(760, GROUND_Y, S.time * 9, false);
  }
  if (S.mode === 'play' || S.mode === 'paused') drawHUD();
  if (S.mode === 'title') drawTitle();
  if (S.mode === 'caught') drawEnd(false);
  if (S.mode === 'escaped') drawEnd(true);
  if (S.mode === 'paused') drawPaused();
  if (S.flash > 0) { ctx.fillStyle = 'rgba(231,76,60,' + (S.flash / 40) + ')'; ctx.fillRect(0, 0, W, H); }
  ctx.restore();
}

// ---------- main loop ----------
function loop() {
  update();
  render();
  requestAnimationFrame(loop);
}

// ---------- screenshot states (?shot=) ----------
function applyShot() {
  if (!SHOT) return;
  if (SHOT === 'title') { S.mode = 'title'; return; }
  if (SHOT === 'play' || SHOT === 'oven' || SHOT === 'escaped') {
    startRun();
    S.dist = SHOT === 'oven' ? 640 : 320;
    S.score = SHOT === 'oven' ? 1240 : 480;
    S.speed = 8;
    if (SHOT === 'oven') {
      S.obstacles = [
        { type: 'oven', x: 640, y: GROUND_Y, passed: false, w: 62, h: 66 },
        { type: 'knife', x: 830, y: GROUND_Y - 96, passed: false, w: 84, h: 22 },
        { type: 'hay', x: 480, y: GROUND_Y, passed: false, w: 62, h: 52 },
      ];
      S.corns = [{ x: 520, y: GROUND_Y - 46, golden: false, got: false }, { x: 564, y: GROUND_Y - 46, golden: true, got: false }];
    } else {
      S.obstacles = [
        { type: 'hay', x: 700, y: GROUND_Y, passed: false, w: 62, h: 52 },
        { type: 'fence', x: 880, y: GROUND_Y, passed: false, w: 62, h: 52 },
      ];
      S.corns = [{ x: 420, y: GROUND_Y - 46, golden: false, got: false }, { x: 464, y: GROUND_Y - 46, golden: false, got: false }, { x: 508, y: GROUND_Y - 46, golden: true, got: false }];
    }
    if (SHOT === 'escaped') { S.dist = GOAL_M; endRun(true); }
  }
}
applyShot();
// Debug/testing hook (read-only state for automated play-tests).
window.__turkey = { S, turkey, farmer, startRun };
loop();
