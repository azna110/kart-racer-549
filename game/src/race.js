// Race simulation: kart physics with drift-boost, AI rivals on the racing
// line, item boxes with comeback-weighted rolls, projectiles, slicks,
// boost pads, coins, laps and live positions. Fixed 1/60 ticks and a
// seeded RNG keep every race reproducible from its seed.
import { buildTrack, nearestSample, onShortcut } from './track.js';
import { makeRng, rngRange } from './random.js';

export const RACERS = [
  { name: 'You', color: '#ffcf3f', accent: '#274b8f', skin: '#f2c79b', hat: '#274b8f' },
  { name: 'Mira', color: '#e84f6f', accent: '#ffffff', skin: '#8a5a3b', hat: '#e84f6f' },
  { name: 'Tobin', color: '#3fa7d6', accent: '#123a5c', skin: '#f2c79b', hat: '#123a5c' },
  { name: 'Sable', color: '#7c5cd6', accent: '#ffd7f2', skin: '#c98a5e', hat: '#3a2566' },
  { name: 'Pip', color: '#58b368', accent: '#fff3b0', skin: '#f2c79b', hat: '#2e6b3a' },
  { name: 'Noor', color: '#f2994a', accent: '#5c2e12', skin: '#8a5a3b', hat: '#f2994a' },
  { name: 'Garrick', color: '#9aa5b1', accent: '#22262b', skin: '#e0ac82', hat: '#22262b' },
  { name: 'Lumen', color: '#4fd8c8', accent: '#0d4f47', skin: '#c98a5e', hat: '#0d4f47' },
];
export const ITEMS = {
  ember: { label: 'Ember Boost', icon: '🔥', hint: 'A burst of flame speed' },
  bubble: { label: 'Bubble Shield', icon: '🫧', hint: 'Blocks one hit' },
  ink: { label: 'Ink Slick', icon: '🖤', hint: 'Drop it behind you' },
  comet: { label: 'Comet', icon: '☄️', hint: 'Homes to the kart ahead' },
  star: { label: 'Lantern Star', icon: '⭐', hint: 'Invincible + fast' },
};
const DT = 1 / 60;
const wrapAngle = (a) => { while (a > Math.PI) a -= 2 * Math.PI; while (a < -Math.PI) a += 2 * Math.PI; return a; };

export class Race {
  constructor(trackDef, seed, difficulty = 1) {
    this.track = buildTrack(trackDef, seed);
    this.seed = seed; this.rng = makeRng(seed * 31 + 7);
    this.difficulty = difficulty; this.tick = 0; this.events = [];
    this.projectiles = []; this.slicks = []; this.particles = [];
    this.karts = RACERS.map((r, i) => this.spawnKart(r, i));
    this.updatePositions();
  }
  spawnKart(r, i) {
    const row = Math.floor(i / 2), col = i % 2;
    const back = 0.012 + row * 0.011, lateral = (col ? 1 : -1) * this.track.def.width * 0.24;
    const p = this.track.at(1 - back, lateral);
    const idx = Math.floor((1 - back) * this.track.samples.length);
    return {
      ...r, id: i, isPlayer: i === 0, x: p.x, y: p.y,
      angle: Math.atan2(p.ty, p.tx), vx: 0, vy: 0, speed: 0,
      sample: idx, frac: 1 - back, progress: -back, lap: 1,
      finished: false, finishTick: 0, place: i + 1,
      item: null, itemSpin: 0, shield: 0, boostT: 0, starT: 0, spinT: 0,
      drifting: false, driftDir: 0, driftCharge: 0, coins: 0,
      offroad: false, wrongWay: false, bestLap: 0, lapStartTick: 0, lastLap: 0,
      skill: i === 0 ? 1 : rngRange(this.rng, 0.9, 1.0) + this.difficulty * 0.035,
      wobble: rngRange(this.rng, 0, Math.PI * 2),
      laneBias: rngRange(this.rng, -0.32, 0.32),
      itemUseIn: rngRange(this.rng, 2, 6), stuckT: 0, padCool: 0,
    };
  }
  emit(type, kart, extra = {}) { this.events.push({ type, kart, ...extra }); }
  player() { return this.karts[0]; }

  rollItem(kart) {
    const place = kart.place, r = this.rng();
    if (place === 1) return r < 0.4 ? 'ink' : r < 0.75 ? 'bubble' : 'ember';
    if (place <= 3) return r < 0.34 ? 'ember' : r < 0.58 ? 'comet' : r < 0.8 ? 'bubble' : 'ink';
    if (place <= 6) return r < 0.36 ? 'ember' : r < 0.66 ? 'comet' : r < 0.86 ? 'bubble' : 'star';
    return r < 0.3 ? 'star' : r < 0.68 ? 'ember' : 'comet';
  }
  useItem(kart) {
    if (!kart.item || kart.itemSpin > 0 || kart.spinT > 0 || kart.finished) return;
    const item = kart.item; kart.item = null;
    if (item === 'ember') { kart.boostT = Math.max(kart.boostT, 1.5); this.emit('boost', kart); }
    else if (item === 'bubble') { kart.shield = 1; this.emit('shield', kart); }
    else if (item === 'star') { kart.starT = 4.5; kart.boostT = Math.max(kart.boostT, 4.5); this.emit('star', kart); }
    else if (item === 'ink') {
      this.slicks.push({ x: kart.x - Math.cos(kart.angle) * 42, y: kart.y - Math.sin(kart.angle) * 42, owner: kart.id, age: 0, life: 22 });
      this.emit('slick', kart);
    } else if (item === 'comet') {
      this.projectiles.push({ x: kart.x + Math.cos(kart.angle) * 34, y: kart.y + Math.sin(kart.angle) * 34,
        angle: kart.angle, speed: 620, owner: kart.id, age: 0 });
      this.emit('comet', kart);
    }
  }
  hitKart(kart, byStar = false) {
    if (kart.finished || kart.spinT > 0) return;
    if (kart.starT > 0) return;
    if (kart.shield > 0 && !byStar) { kart.shield = 0; this.emit('shieldPop', kart); return; }
    kart.spinT = 1.15; kart.boostT = 0; kart.drifting = false; kart.driftCharge = 0;
    this.emit('spin', kart);
  }

  aiControl(kart) {
    const t = this.track, S = t.samples.length;
    const look = Math.floor(26 + Math.abs(kart.speed) * 0.14);
    const ahead = t.samples[(kart.sample + look) % S];
    const lane = Math.max(-0.4, Math.min(0.4, kart.laneBias + Math.sin(this.tick / 240 + kart.wobble) * 0.16)) * t.def.width;
    let tx = ahead.x + ahead.nx * lane, ty = ahead.y + ahead.ny * lane;
    // Steer around a kart directly ahead instead of ramming it.
    for (const o of this.karts) {
      if (o === kart) continue;
      const dx = o.x - kart.x, dy = o.y - kart.y, d2 = dx * dx + dy * dy;
      if (d2 < 95 * 95 && dx * Math.cos(kart.angle) + dy * Math.sin(kart.angle) > 0) {
        tx += -dy * 0.5; ty += dx * 0.5;
      }
    }
    const want = Math.atan2(ty - kart.y, tx - kart.x);
    const diff = wrapAngle(want - kart.angle);
    const curveAhead = Math.abs(t.samples[(kart.sample + 55) % S].curve);
    const brake = curveAhead > 0.55 && kart.speed > 300 * kart.skill;
    const drift = Math.abs(diff) > 0.42 && kart.speed > 240;
    kart.itemUseIn -= DT;
    if (kart.item && kart.itemSpin <= 0 && kart.itemUseIn <= 0) {
      this.useItem(kart); kart.itemUseIn = rngRange(this.rng, 2.5, 6);
    }
    return { steer: Math.max(-1, Math.min(1, diff * 2.4)), gas: !brake, brake, drift };
  }

  stepKart(kart, ctrl, locked) {
    const t = this.track;
    if (kart.itemSpin > 0) kart.itemSpin -= DT;
    if (kart.boostT > 0) kart.boostT -= DT;
    if (kart.starT > 0) kart.starT -= DT;
    if (kart.padCool > 0) kart.padCool -= DT;
    const fx = Math.cos(kart.angle), fy = Math.sin(kart.angle);
    let fSpeed = kart.vx * fx + kart.vy * fy;
    let lSpeed = -kart.vx * fy + kart.vy * fx;
    const near = nearestSample(t, kart.x, kart.y, kart.sample);
    kart.sample = near.index;
    const onCut = onShortcut(t, kart.x, kart.y);
    kart.offroad = Math.abs(near.lateral) > t.def.width / 2 && !onCut;
    const gravel = onCut && Math.abs(near.lateral) > t.def.width / 2;
    let top = 438 * (kart.isPlayer ? 1 : kart.skill) + Math.min(24, kart.coins * 2);
    if (kart.boostT > 0) top = 612;
    if (kart.offroad) top = Math.min(top, 238);
    else if (gravel) top = Math.min(top, 352);
    if (kart.spinT > 0) {
      kart.spinT -= DT; kart.angle += DT * 11;
      fSpeed *= Math.pow(0.12, DT); lSpeed *= Math.pow(0.12, DT);
    } else if (!locked && !kart.finished) {
      // Steering bites harder at speed; drifting turns the nose further
      // than the velocity, which is what charges the release boost.
      const speedFrac = Math.min(1, Math.abs(fSpeed) / 300);
      const wantDrift = ctrl.drift && Math.abs(ctrl.steer) > 0.15 && fSpeed > 215;
      if (wantDrift && !kart.drifting) { kart.drifting = true; kart.driftDir = Math.sign(ctrl.steer); kart.driftCharge = 0; }
      if (kart.drifting) {
        if (!ctrl.drift || fSpeed < 150) {
          if (kart.driftCharge > 1.55) { kart.boostT = Math.max(kart.boostT, 1.35); this.emit('driftBoost', kart, { tier: 2 }); }
          else if (kart.driftCharge > 0.72) { kart.boostT = Math.max(kart.boostT, 0.8); this.emit('driftBoost', kart, { tier: 1 }); }
          kart.drifting = false; kart.driftCharge = 0;
        } else {
          kart.driftCharge += DT;
          const steerIn = ctrl.steer * kart.driftDir > 0 ? 1.25 : 0.45;
          kart.angle += kart.driftDir * steerIn * 1.62 * DT * (0.55 + speedFrac * 0.6);
          if (this.tick % 2 === 0) this.spawnParticle(kart, 'smoke');
          if (kart.driftCharge > 0.72 && this.tick % 3 === 0) this.spawnParticle(kart, kart.driftCharge > 1.55 ? 'flame' : 'spark');
        }
      }
      if (!kart.drifting) kart.angle += ctrl.steer * 2.05 * DT * (0.35 + speedFrac * 0.85) * (fSpeed < -5 ? -1 : 1);
      if (ctrl.gas) fSpeed += (fSpeed < top ? 335 : 60) * DT * (kart.boostT > 0 ? 1.5 : 1);
      if (ctrl.brake) fSpeed -= (fSpeed > 12 ? 460 : 190) * DT;
      fSpeed -= fSpeed * (kart.offroad ? 0.85 : 0.32) * DT;
      if (!ctrl.gas && !ctrl.brake) fSpeed -= fSpeed * 0.5 * DT;
      fSpeed = Math.max(-150, Math.min(top + 40, fSpeed));
      const grip = kart.drifting ? 2.1 : 9.5;
      lSpeed *= Math.exp(-grip * DT);
    } else {
      fSpeed -= fSpeed * 0.8 * DT; lSpeed *= Math.exp(-6 * DT);
      if (kart.finished && fSpeed < 190) fSpeed += 120 * DT; // victory cruise
    }
    const nfx = Math.cos(kart.angle), nfy = Math.sin(kart.angle);
    kart.vx = nfx * fSpeed - nfy * lSpeed;
    kart.vy = nfy * fSpeed + nfx * lSpeed;
    kart.speed = fSpeed;
    kart.x += kart.vx * DT; kart.y += kart.vy * DT;
    // Progress unwrap: continuous fraction delta, clamped so a shortcut
    // rejoin or a spin can never teleport a lap.
    const after = nearestSample(t, kart.x, kart.y, kart.sample);
    kart.sample = after.index;
    let dFrac = after.frac - kart.frac;
    if (dFrac > 0.5) dFrac -= 1; if (dFrac < -0.5) dFrac += 1;
    dFrac = Math.max(-0.012, Math.min(0.012, dFrac));
    const before = kart.progress;
    kart.progress += dFrac; kart.frac = after.frac;
    const tangent = t.samples[after.index];
    kart.wrongWay = fSpeed > 60 && (nfx * tangent.tx + nfy * tangent.ty) < -0.35;
    const lapsTotal = t.def.laps;
    if (!kart.finished && before < lapsTotal && kart.progress >= lapsTotal) {
      kart.finished = true; kart.finishTick = this.tick;
      this.emit('finish', kart);
    } else if (!locked && Math.floor(before) < Math.floor(kart.progress) && kart.progress > 0.02 && kart.progress < lapsTotal) {
      const lapTicks = this.tick - kart.lapStartTick;
      kart.lastLap = lapTicks; kart.lapStartTick = this.tick;
      if (!kart.bestLap || lapTicks < kart.bestLap) kart.bestLap = lapTicks;
      kart.lap = Math.floor(kart.progress) + 1;
      for (const c of t.coins) c.taken = false;
      this.emit('lap', kart, { lap: kart.lap, final: kart.lap === lapsTotal });
    }
    if (kart.boostT > 0 && this.tick % 2 === 0) this.spawnParticle(kart, 'flame');
    if (kart.offroad && Math.abs(fSpeed) > 120 && this.tick % 3 === 0) this.spawnParticle(kart, 'dust');
  }
  spawnParticle(kart, kind) {
    this.particles.push({
      x: kart.x - Math.cos(kart.angle) * 20 + rngRange(this.rng, -8, 8),
      y: kart.y - Math.sin(kart.angle) * 20 + rngRange(this.rng, -8, 8),
      vx: -kart.vx * 0.25 + rngRange(this.rng, -25, 25),
      vy: -kart.vy * 0.25 + rngRange(this.rng, -25, 25),
      life: kind === 'smoke' ? 0.65 : 0.4, age: 0, kind,
      size: rngRange(this.rng, 5, 11),
    });
    if (this.particles.length > 420) this.particles.splice(0, this.particles.length - 420);
  }

  step(playerCtrl, locked = false) {
    this.tick++;
    for (const kart of this.karts) {
      const ctrl = kart.isPlayer ? playerCtrl : (locked ? { steer: 0, gas: false, brake: false, drift: false } : this.aiControl(kart));
      this.stepKart(kart, ctrl, locked);
    }
    // Kart-to-kart bumps: soft push apart, star karts spin whoever they touch.
    for (let i = 0; i < this.karts.length; i++) for (let j = i + 1; j < this.karts.length; j++) {
      const a = this.karts[i], b = this.karts[j];
      const dx = b.x - a.x, dy = b.y - a.y, d2 = dx * dx + dy * dy;
      if (d2 < 44 * 44 && d2 > 0.01) {
        const d = Math.sqrt(d2), push = (44 - d) / 2, ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push; b.x += ux * push; b.y += uy * push;
        if (a.starT > 0) this.hitKart(b, true);
        if (b.starT > 0) this.hitKart(a, true);
        if ((a.isPlayer || b.isPlayer) && Math.abs(a.speed - b.speed) > 130) this.emit('bump', a.isPlayer ? a : b);
      }
    }
    // Pickups: item boxes, boost pads, coins.
    for (const kart of this.karts) {
      for (const box of this.track.boxes) {
        if (box.taken > 0) continue;
        if ((box.x - kart.x) ** 2 + (box.y - kart.y) ** 2 < 34 * 34 && !kart.item && kart.itemSpin <= 0) {
          box.taken = 6; kart.item = this.rollItem(kart); kart.itemSpin = 0.85;
          this.emit('pickup', kart, { item: kart.item });
        }
      }
      if (kart.padCool <= 0) for (const pad of this.track.pads) {
        if ((pad.x - kart.x) ** 2 + (pad.y - kart.y) ** 2 < 46 * 46) {
          kart.boostT = Math.max(kart.boostT, 1.15); kart.padCool = 1.2;
          this.emit('pad', kart); break;
        }
      }
      for (const coin of this.track.coins) {
        if (!coin.taken && (coin.x - kart.x) ** 2 + (coin.y - kart.y) ** 2 < 30 * 30) {
          coin.taken = true; kart.coins = Math.min(10, kart.coins + 1);
          if (kart.isPlayer) this.emit('coin', kart);
        }
      }
      for (const slick of this.slicks) {
        if (slick.owner !== kart.id && slick.age > 0.6 &&
            (slick.x - kart.x) ** 2 + (slick.y - kart.y) ** 2 < 34 * 34) {
          slick.life = 0; this.hitKart(kart);
        }
      }
    }
    for (const box of this.track.boxes) if (box.taken > 0) box.taken -= DT;
    // Comets home toward the nearest kart ahead of their owner.
    for (const p of this.projectiles) {
      p.age += DT;
      let target = null, best = 1e12;
      for (const kart of this.karts) {
        if (kart.id === p.owner || kart.finished) continue;
        const d = (kart.x - p.x) ** 2 + (kart.y - p.y) ** 2;
        if (d < best) { best = d; target = kart; }
      }
      if (target && p.age > 0.25) {
        const want = Math.atan2(target.y - p.y, target.x - p.x);
        p.angle += Math.max(-2.6 * DT, Math.min(2.6 * DT, wrapAngle(want - p.angle)));
      }
      p.x += Math.cos(p.angle) * p.speed * DT;
      p.y += Math.sin(p.angle) * p.speed * DT;
      if (target && best < 36 * 36) { this.hitKart(target); p.age = 99; }
    }
    this.projectiles = this.projectiles.filter((p) => p.age < 5);
    for (const s of this.slicks) { s.age += DT; s.life -= DT; }
    this.slicks = this.slicks.filter((s) => s.life > 0);
    for (const p of this.particles) { p.age += DT; p.x += p.vx * DT; p.y += p.vy * DT; }
    this.particles = this.particles.filter((p) => p.age < p.life);
    this.updatePositions();
  }
  updatePositions() {
    const sorted = [...this.karts].sort((a, b) => {
      if (a.finished && b.finished) return a.finishTick - b.finishTick;
      if (a.finished) return -1; if (b.finished) return 1;
      return b.progress - a.progress;
    });
    sorted.forEach((k, i) => { k.place = i + 1; });
    this.standings = sorted;
  }
  gapToLeader(kart) {
    const lead = this.standings[0];
    return Math.max(0, (lead.progress - kart.progress) * this.track.length / 430);
  }
}
export function formatTime(ticks) {
  if (!ticks) return '--:--.-';
  const s = ticks / 60, m = Math.floor(s / 60), sec = s - m * 60;
  return m + ':' + (sec < 10 ? '0' : '') + sec.toFixed(1);
}
