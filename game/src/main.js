// main.js — boots Lantern Derby: wires the menu, runs the frame loop,
// handles pause / mute / half-time and full-time flow, and offers a
// staging mode (?stage=kickoff|attack|goal|fulltime) the maker uses to
// take the entry's screenshots of real game scenes.

import { DIFFICULTIES, MATCH_LENGTHS, PITCH } from './config.js';
import { Input } from './input.js';
import { Match } from './match.js';
import { Renderer } from './render.js';
import { SoundBank } from './audio.js';
import { makeRng } from './rng.js';
import { TEAMS } from './teams.js';

const canvas = document.getElementById('game');
const ctx = canvas.getContext('2d');
const sound = new SoundBank();
const rng = makeRng(20261207);
const match = new Match(sound, rng);
match.sound = sound;
const renderer = new Renderer(ctx);
const input = new Input(canvas);

const menuEl = document.getElementById('menu');
const difficultyEl = document.getElementById('difficulty');
const lengthEl = document.getElementById('length');
const startBtn = document.getElementById('start');

for (const d of DIFFICULTIES) {
  const opt = document.createElement('option');
  opt.value = d.id;
  opt.textContent = d.label;
  difficultyEl.appendChild(opt);
}
difficultyEl.value = 'pro';
for (const m of MATCH_LENGTHS) {
  const opt = document.createElement('option');
  opt.value = m.id;
  opt.textContent = m.label;
  lengthEl.appendChild(opt);
}
lengthEl.value = 'classic';

function idleScene() {
  // A lined-up derby behind the menu: both teams at their formation,
  // ball on the centre spot, scoreboard at 0-0.
  match.buildPlayers();
  match.placeAtFormation();
  match.ball.reset(PITCH.centreX, PITCH.centreY);
  match.state = 'menu';
  match.score = [0, 0];
  match.elapsed = 0;
}

function startFromMenu() {
  sound.ensureContext();
  sound.uiClick();
  const difficulty = DIFFICULTIES.find((d) => d.id === difficultyEl.value) || DIFFICULTIES[1];
  const length = MATCH_LENGTHS.find((m) => m.id === lengthEl.value) || MATCH_LENGTHS[1];
  menuEl.classList.add('hidden');
  match.startMatch({ difficulty, seconds: length.seconds });
}

startBtn.addEventListener('click', startFromMenu);

function findPlayer(teamIndex, name) {
  return match.players.find((p) => p.teamIndex === teamIndex && p.profile.name === name);
}

function stageScene(name) {
  const difficulty = DIFFICULTIES[1];
  match.startMatch({ difficulty, seconds: 240 });
  match.banner = null;
  if (name === 'kickoff') {
    match.state = 'countdown';
    match.stateTimer = 999;
    match.banner = { title: 'LANTERN DERBY', sub: 'Lantern Rovers v Ember City — kick off', t: 999 };
    return;
  }
  if (name === 'attack') {
    match.state = 'play';
    match.score = [1, 0];
    match.elapsed = 91; // 34th minute, first half
    match.placeAtFormation();
    const ferran = findPlayer(0, 'Ferran');
    const marlowe = findPlayer(0, 'Marlowe');
    const whitlock = findPlayer(0, 'Whitlock');
    const haddad = findPlayer(1, 'Haddad');
    const rios = findPlayer(1, 'Rios');
    const petrov = findPlayer(1, 'Petrov');
    const tanaka = findPlayer(1, 'Tanaka');
    ferran.x = 872; ferran.y = 428; ferran.facing = 0.2;
    marlowe.x = 788; marlowe.y = 292;
    whitlock.x = 962; whitlock.y = 566;
    haddad.x = 952; haddad.y = 392;
    rios.x = 998; rios.y = 508;
    petrov.x = 1156; petrov.y = 424;
    tanaka.x = 812; tanaka.y = 492;
    match.ball.reset(ferran.x + 18, ferran.y + 3);
    match.ball.owner = ferran;
    match.ball.lastTouch = 0;
    match.activePlayer = ferran;
    match.charging = true;
    match.chargePower = 0.55;
    match.say('Ferran drives at the Ember box, Marlowe screaming for it far side…');
    match.commentary.t = 999;
    return;
  }
  if (name === 'goal') {
    match.state = 'goal';
    match.stateTimer = 999;
    match.score = [2, 0];
    match.elapsed = 192; // 72nd minute
    match.placeAtFormation();
    match.half = 2; // second half — set after lining up so the picture keeps its shape
    const ferran = findPlayer(0, 'Ferran');
    const marlowe = findPlayer(0, 'Marlowe');
    const petrov = findPlayer(1, 'Petrov');
    ferran.x = 1086; ferran.y = 436; ferran.facing = 0;
    marlowe.x = 1010; marlowe.y = 380;
    petrov.x = 1150; petrov.y = 452; petrov.downTimer = 999;
    match.ball.reset(1166, 428);
    match.ball.owner = null;
    match.lastGoal = { teamIndex: 0, playerName: 'Ferran', minute: 72 };
    match.banner = { title: 'GOAL!', sub: 'Ferran — Lantern Rovers', t: 999 };
    match.say('GOAL! Ferran curls it inside the far post — the Lantern end erupts!');
    match.commentary.t = 999;
    match.spawnConfetti(1150, 420, TEAMS[0].kit);
    match.updateConfetti(0.85);
    return;
  }
  if (name === 'fulltime') {
    match.score = [2, 1];
    match.elapsed = 240;
    match.stats = [
      { shots: 9, onTarget: 5, possession: 780 },
      { shots: 6, onTarget: 3, possession: 660 },
    ];
    match.placeAtFormation();
    match.half = 2;
    match.ball.reset(PITCH.centreX, PITCH.centreY);
    match.state = 'fulltime';
    match.banner = { title: 'FULL TIME', sub: 'Lantern Rovers 2 — 1 Ember City', t: 999 };
    match.say('Full time at the Lantern Derby!');
    match.commentary.t = 999;
  }
}

const params = new URLSearchParams(window.location.search);
const stage = params.get('stage');
const still = params.has('still');
if (params.has('demo')) match.demo = true;
if (stage) {
  menuEl.classList.add('hidden');
  stageScene(stage);
} else if (match.demo) {
  // Attract mode: straight into an AI-versus-AI match.
  menuEl.classList.add('hidden');
  match.startMatch({ difficulty: DIFFICULTIES[1], seconds: 240 });
} else {
  idleScene();
}

let lastTime = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  let dt = Math.min(0.033, (now - lastTime) / 1000);
  lastTime = now;
  if (still) dt = 0;

  if (!match.paused && match.state !== 'menu') {
    if (match.state === 'halftime' && (input.wasPressed('confirm') || input.takeClick())) {
      match.banner = null;
      match.resumeSecondHalf();
    } else if (match.state === 'fulltime' && (input.wasPressed('confirm') || input.takeClick())) {
      match.banner = null;
      idleScene();
      menuEl.classList.remove('hidden');
    } else {
      match.update(dt, input);
    }
  }
  if (input.wasPressed('pause') && (match.state === 'play' || match.state === 'restart')) {
    match.paused = !match.paused;
  }
  if (input.wasPressed('mute')) {
    sound.ensureContext();
    sound.setMuted(!sound.muted);
  }
  renderer.draw(match, dt);
  input.endFrame();
  window.__shotReady = true;
}
requestAnimationFrame(frame);
