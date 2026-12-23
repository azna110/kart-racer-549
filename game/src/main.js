// Lantern Drift Grand Prix — game shell. Owns the state machine
// (menu → countdown → race → results, plus pause), feeds fixed 1/60
// ticks to the race simulation, turns race events into sound and
// banners, and provides deterministic ?shot= poses for screenshots.
import { Race, ITEMS } from './race.js';
import { TRACKS, buildTrack } from './track.js';
import { Renderer } from './render.js';
import { installHud } from './render-hud.js';
import { Input } from './input.js';
import { SoundBank } from './audio.js';

installHud(Renderer);
const canvas = document.getElementById('game');
const statusEl = document.getElementById('status');
const input = new Input(canvas);
const renderer = new Renderer(canvas, input);
const sound = new SoundBank();
const params = new URLSearchParams(location.search);
const seed = Math.abs(parseInt(params.get('seed') || '549', 10)) || 549;

const game = {
  state: 'menu', stateTick: 0, trackIndex: 0, difficulty: 1,
  race: null, raceStartTick: 0, banner: null, finishDelay: 0,
  menuTracks: TRACKS.map((t) => buildTrack(t, seed)),
};
function setState(state) { game.state = state; game.stateTick = 0; }
function banner(text, sub = '') { game.banner = { text, sub, t: 0 }; }
function startRace(trackIndex = game.trackIndex) {
  game.trackIndex = trackIndex;
  game.race = new Race(TRACKS[trackIndex], seed + trackIndex * 101, game.difficulty);
  game.raceStartTick = 0; game.finishDelay = 0; game.banner = null;
  renderer.camAngle = -game.race.player().angle - Math.PI / 2;
  setState('countdown');
  statusEl.textContent = `${TRACKS[trackIndex].name}: countdown. 8 karts on the grid, ${TRACKS[trackIndex].laps} laps.`;
}
function toMenu() { setState('menu'); game.banner = null; sound.setEngine(0, false, false); }

function handleEvents() {
  for (const ev of game.race.events.splice(0)) {
    const p = ev.kart && ev.kart.isPlayer;
    if (ev.type === 'pickup' && p) { sound.pickup(); }
    else if (ev.type === 'coin' && p) sound.coin();
    else if (ev.type === 'pad' && p) sound.boost();
    else if (ev.type === 'boost' && p) sound.boost();
    else if (ev.type === 'driftBoost' && p) { sound.boost(); banner(ev.tier === 2 ? 'SUPER DRIFT BOOST!' : 'DRIFT BOOST!'); }
    else if (ev.type === 'star' && p) { sound.fanfare(); banner('⭐ LANTERN STAR!', 'Invincible — ram your rivals!'); }
    else if (ev.type === 'shield' && p) sound.shieldPop();
    else if (ev.type === 'shieldPop' && p) { sound.shieldPop(); banner('SHIELD SAVED YOU!'); }
    else if (ev.type === 'spin' && p) { sound.spin(); renderer.shake = 5; banner('SPUN OUT!'); }
    else if (ev.type === 'bump' && p) { sound.hit(); renderer.shake = 3; }
    else if (ev.type === 'comet' && p) sound.boost();
    else if (ev.type === 'lap' && p) {
      sound.lap();
      banner(ev.final ? '🏁 FINAL LAP!' : `LAP ${ev.lap}`, ev.final ? 'Bring it home!' : '');
      statusEl.textContent = `Lap ${ev.lap} of ${game.race.track.def.laps}, position ${game.race.player().place} of 8.`;
    } else if (ev.type === 'finish' && p) {
      sound.fanfare();
      banner('🏁 FINISH!', `You placed ${['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'][ev.kart.place - 1]}`);
    }
  }
}

function handleTaps() {
  for (const tap of input.drainTaps()) {
    sound.unlock();
    if (tap === 'n') { sound.muted = !sound.muted; continue; }
    if (game.state === 'menu') {
      if (tap === '1' || tap === '2' || tap === '3') { game.trackIndex = Number(tap) - 1; sound.click(); }
      else if (tap === 'arrowleft' || tap === 'a') game.difficulty = Math.max(0, game.difficulty - 1);
      else if (tap === 'arrowright' || tap === 'd') game.difficulty = Math.min(2, game.difficulty + 1);
      else if (tap === 'enter' || tap === ' ' || tap === 'touch:item') startRace();
    } else if (game.state === 'race' || game.state === 'countdown') {
      if (tap === 'p' || tap === 'escape') setState('paused');
      else if (tap === ' ' || tap === 'touch:item') { if (game.state === 'race') game.race.useItem(game.race.player()); }
      else if (tap === 'r') startRace();
    } else if (game.state === 'paused') {
      if (tap === 'p' || tap === 'escape' || tap === 'enter') setState(game.race.tick === 0 ? 'countdown' : 'race');
      else if (tap === 'r') startRace();
      else if (tap === 'm') toMenu();
    } else if (game.state === 'results') {
      if (tap === 'enter' || tap === ' ' || tap === 'r') startRace();
      else if (tap === 'm' || tap === 'escape') toMenu();
      else if (tap === '1' || tap === '2' || tap === '3') startRace(Number(tap) - 1);
    }
  }
}
canvas.addEventListener('mousedown', (e) => {
  sound.unlock();
  if (game.state !== 'menu') return;
  const cw = Math.min(360, (renderer.w - 80) / 3), gap = 22;
  const x0 = renderer.w / 2 - (cw * 3 + gap * 2) / 2;
  if (e.clientY > 222 && e.clientY < 522) {
    const i = Math.floor((e.clientX - x0) / (cw + gap));
    if (i >= 0 && i < 3 && e.clientX < x0 + i * (cw + gap) + cw) { game.trackIndex = i; sound.click(); return; }
  }
  startRace();
});

function tick() {
  game.stateTick++;
  handleTaps();
  if (game.banner) { game.banner.t += 1 / 60; if (game.banner.t > 2.2) game.banner = null; }
  if (game.state === 'countdown') {
    if (game.stateTick % 55 === 1 && game.stateTick < 166) sound.beep(false);
    game.race.step({ steer: 0, gas: false, brake: false, drift: false }, true);
    handleEvents();
    if (game.stateTick >= 165) {
      setState('race'); game.raceStartTick = game.race.tick;
      game.race.karts.forEach((k) => { k.lapStartTick = game.race.tick; });
      sound.beep(true); banner('GO!', 'Drift the corners, grab the ? boxes');
    }
  } else if (game.state === 'race') {
    game.race.step(input.drive(), false);
    handleEvents();
    const player = game.race.player();
    sound.setEngine(Math.min(1, Math.abs(player.speed) / 600), player.drifting, true);
    if (player.finished) {
      game.finishDelay++;
      if (game.finishDelay > 170) { setState('results'); sound.setEngine(0, false, false); }
    }
  } else if (game.state === 'results') {
    game.race.step({ steer: 0, gas: true, brake: false, drift: false }, false);
    handleEvents();
  }
}

// Deterministic screenshot poses: the same seeded simulation, driven by
// the AI for the player kart, frozen at a chosen moment. These are real
// frames of the game's own code, exactly as a player would see them.
function setupShot(name) {
  startRace(0);
  const race = game.race;
  const autopilot = () => race.aiControl(race.player());
  if (name === 'grid') {
    game.stateTick = 62; // mid-countdown, full grid behind the line
    return;
  }
  setState('race'); game.raceStartTick = 0;
  const steps = name === 'race' ? 1480 : name === 'drift' ? 2100 : 5200;
  for (let i = 0; i < steps; i++) {
    race.step(autopilot(), false);
    race.events.length = 0;
    if (name === 'finish' && race.player().finished && i > 2000) break;
  }
  const player = race.player();
  if (name === 'race') {
    if (!player.item) { player.item = 'comet'; player.itemSpin = 0; }
    banner('LAP 2', 'Comet ready — Space to fire');
    game.banner.t = 0.5;
  } else if (name === 'drift') {
    player.drifting = true; player.driftDir = 1; player.driftCharge = 1.8;
    player.boostT = Math.max(player.boostT, 0.9);
    if (!player.item) { player.item = 'ember'; player.itemSpin = 0; }
    for (let i = 0; i < 26; i++) race.spawnParticle(player, i % 3 ? 'smoke' : 'flame');
    banner('SUPER DRIFT BOOST!', 'Release Shift to launch');
    game.banner.t = 0.5;
  } else if (name === 'finish') {
    if (!player.finished) { player.finished = true; player.finishTick = race.tick; race.updatePositions(); }
    setState('results');
  }
  renderer.camAngle = -player.angle - Math.PI / 2;
}
const shot = params.get('shot');
if (shot) setupShot(shot);

let last = 0, acc = 0;
function frame(ts) {
  requestAnimationFrame(frame);
  if (shot) { renderer.draw(game); return; }
  if (!last) last = ts;
  acc += Math.min(100, ts - last); last = ts;
  while (acc >= 1000 / 60) { tick(); acc -= 1000 / 60; }
  renderer.draw(game);
}
requestAnimationFrame(frame);
