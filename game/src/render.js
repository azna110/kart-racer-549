// Canvas renderer: a follow camera that keeps your kart pointing up the
// screen, ribbon road with kerbs and a checkered start line, lantern-lit
// scenery, distinct karts with drivers, and a full HUD (lap, position,
// standings, item slot, speed, drift charge, minimap). Menu, countdown,
// pause and results screens live here too.
import { ITEMS, formatTime } from './race.js';

const TAU = Math.PI * 2;
function rr(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y); ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r); ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r); ctx.closePath();
}
function panel(ctx, x, y, w, h, fill = 'rgba(13,18,36,0.78)') {
  rr(ctx, x, y, w, h, 14); ctx.fillStyle = fill; ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.22)'; ctx.lineWidth = 1.5; ctx.stroke();
}
function text(ctx, str, x, y, size, color = '#fff', align = 'left', weight = 800) {
  ctx.font = `${weight} ${size}px system-ui, 'Segoe UI', sans-serif`;
  ctx.textAlign = align; ctx.textBaseline = 'middle';
  ctx.fillStyle = 'rgba(0,0,0,0.45)'; ctx.fillText(str, x + 2, y + 2);
  ctx.fillStyle = color; ctx.fillText(str, x, y);
}
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];

export class Renderer {
  constructor(canvas, input) {
    this.canvas = canvas; this.ctx = canvas.getContext('2d'); this.input = input;
    this.camAngle = 0; this.shake = 0; this.frame = 0;
    this.resize();
    window.addEventListener('resize', () => this.resize());
  }
  resize() {
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth; this.h = window.innerHeight;
    this.canvas.width = Math.floor(this.w * dpr); this.canvas.height = Math.floor(this.h * dpr);
    this.dpr = dpr;
  }
  draw(game) {
    this.frame++;
    const ctx = this.ctx;
    ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    if (game.state === 'menu') { this.drawMenu(game); return; }
    this.drawWorld(game);
    this.drawHud(game);
    if (game.state === 'countdown') this.drawCountdown(game);
    if (game.state === 'paused') this.drawPause(game);
    if (game.state === 'results') this.drawResults(game);
    if (game.banner && game.state === 'race') {
      const a = Math.min(1, game.banner.t / 0.4) * Math.min(1, (2.2 - game.banner.t) / 0.5 + 1);
      ctx.globalAlpha = Math.max(0, Math.min(1, a));
      text(ctx, game.banner.text, this.w / 2, this.h * 0.24, 54, '#ffd94d', 'center', 900);
      if (game.banner.sub) text(ctx, game.banner.sub, this.w / 2, this.h * 0.24 + 46, 24, '#ffffff', 'center', 700);
      ctx.globalAlpha = 1;
    }
  }

  drawWorld(game) {
    const ctx = this.ctx, race = game.race, track = race.track, def = track.def;
    const player = race.player();
    // Smooth camera heading (shortest arc) so steering never snaps the world.
    let diff = (-player.angle - Math.PI / 2) - this.camAngle;
    while (diff > Math.PI) diff -= TAU; while (diff < -Math.PI) diff += TAU;
    this.camAngle += diff * (game.state === 'countdown' ? 1 : 0.09);
    const zoom = Math.min(this.w, this.h) / 780 * (player.boostT > 0 ? 0.92 : 1);
    const grad = ctx.createLinearGradient(0, 0, 0, this.h);
    grad.addColorStop(0, def.sky[1]); grad.addColorStop(1, def.sky[0]);
    ctx.fillStyle = grad; ctx.fillRect(0, 0, this.w, this.h);
    ctx.save();
    if (this.shake > 0) { ctx.translate((this.frame % 3 - 1) * this.shake, (this.frame % 2) * this.shake); this.shake *= 0.82; }
    ctx.translate(this.w / 2, this.h * 0.58);
    ctx.scale(zoom, zoom); ctx.rotate(this.camAngle);
    ctx.translate(-player.x, -player.y);
    // Ground: mowed checker of two tones, big enough to cover any heading.
    const R = 2600, cell = 260;
    ctx.fillStyle = def.ground; ctx.fillRect(player.x - R, player.y - R, R * 2, R * 2);
    ctx.fillStyle = def.ground2;
    const gx = Math.floor((player.x - R) / cell), gy = Math.floor((player.y - R) / cell);
    for (let i = 0; i < R * 2 / cell + 1; i++) for (let j = 0; j < R * 2 / cell + 1; j++) {
      if ((gx + i + gy + j) % 2 === 0) ctx.fillRect((gx + i) * cell, (gy + j) * cell, cell, cell);
    }
    this.drawShortcut(track);
    this.drawRoad(track);
    this.drawDecor(track, player);
    this.drawFeatures(race);
    for (const p of race.particles) this.drawParticle(p);
    const sorted = [...race.karts].sort((a, b) => a.y - b.y);
    for (const kart of sorted) this.drawKart(kart, race.tick);
    for (const p of race.projectiles) this.drawComet(p);
    ctx.restore();
    // Vignette + boost speed lines.
    const vg = ctx.createRadialGradient(this.w / 2, this.h / 2, this.h * 0.42, this.w / 2, this.h / 2, this.h * 0.95);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(4,6,18,0.42)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, this.w, this.h);
    if (player.boostT > 0 && game.state === 'race') {
      ctx.strokeStyle = 'rgba(255,255,255,0.35)'; ctx.lineWidth = 3;
      for (let i = 0; i < 14; i++) {
        const a = (i / 14) * TAU + this.frame * 0.02, r0 = this.h * 0.36, r1 = r0 + 60 + (i % 3) * 34;
        ctx.beginPath();
        ctx.moveTo(this.w / 2 + Math.cos(a) * r0, this.h * 0.55 + Math.sin(a) * r0);
        ctx.lineTo(this.w / 2 + Math.cos(a) * r1, this.h * 0.55 + Math.sin(a) * r1);
        ctx.stroke();
      }
    }
  }
  roadPath(ctx, track, lateral = 0) {
    const S = track.samples;
    ctx.beginPath();
    for (let i = 0; i <= S.length; i += 3) {
      const s = S[i % S.length];
      const x = s.x + s.nx * lateral, y = s.y + s.ny * lateral;
      if (i === 0) ctx.moveTo(x, y); else ctx.lineTo(x, y);
    }
    ctx.closePath();
  }
  drawRoad(track) {
    const ctx = this.ctx, def = track.def, W = def.width;
    ctx.lineJoin = 'round'; ctx.lineCap = 'round';
    this.roadPath(ctx, track); ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = W + 26; ctx.stroke();
    // Kerbs: dashed bands either side, alternating by dash phase.
    for (const side of [-1, 1]) {
      this.roadPath(ctx, track, side * (W / 2 + 7));
      ctx.setLineDash([46, 46]); ctx.lineDashOffset = 0;
      ctx.strokeStyle = def.kerbA; ctx.lineWidth = 15; ctx.stroke();
      ctx.lineDashOffset = 46; ctx.strokeStyle = def.kerbB; ctx.stroke();
      ctx.setLineDash([]);
    }
    this.roadPath(ctx, track); ctx.strokeStyle = def.road; ctx.lineWidth = W; ctx.stroke();
    // Asphalt sheen + centre dashes + edge lines.
    this.roadPath(ctx, track, -W * 0.18);
    ctx.strokeStyle = 'rgba(255,255,255,0.05)'; ctx.lineWidth = W * 0.5; ctx.stroke();
    this.roadPath(ctx, track);
    ctx.setLineDash([34, 44]); ctx.strokeStyle = 'rgba(255,255,255,0.4)'; ctx.lineWidth = 5; ctx.stroke();
    ctx.setLineDash([]);
    for (const side of [-1, 1]) {
      this.roadPath(ctx, track, side * (W / 2 - 4));
      ctx.strokeStyle = 'rgba(255,255,255,0.85)'; ctx.lineWidth = 5; ctx.stroke();
    }
    // Checkered start/finish line + gantry posts.
    const s = track.samples[0], cols = 8, rows = 3, cw = W / cols, ch = 15;
    ctx.save(); ctx.translate(s.x, s.y); ctx.rotate(Math.atan2(s.ty, s.tx));
    for (let i = 0; i < cols; i++) for (let j = 0; j < rows; j++) {
      ctx.fillStyle = (i + j) % 2 ? '#14161c' : '#f5f2e8';
      ctx.fillRect(-ch * rows / 2 + j * ch, -W / 2 + i * cw, ch, cw);
    }
    ctx.restore();
    for (const side of [-1, 1]) {
      const gx = s.x + s.nx * side * (W / 2 + 26), gy = s.y + s.ny * side * (W / 2 + 26);
      ctx.fillStyle = '#2b3040'; ctx.beginPath(); ctx.arc(gx, gy, 13, 0, TAU); ctx.fill();
      ctx.fillStyle = def.accent; ctx.beginPath(); ctx.arc(gx, gy, 8, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,200,90,0.35)'; ctx.beginPath(); ctx.arc(gx, gy, 30, 0, TAU); ctx.fill();
    }
  }
  drawShortcut(track) {
    const sc = track.shortcut; if (!sc) return;
    const ctx = this.ctx;
    ctx.strokeStyle = '#9a7d55'; ctx.lineWidth = sc.half * 2; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
    ctx.strokeStyle = '#b08d5f'; ctx.lineWidth = sc.half * 2 - 18;
    ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke();
    ctx.setLineDash([16, 22]); ctx.strokeStyle = 'rgba(70,50,25,0.55)'; ctx.lineWidth = 6;
    ctx.beginPath(); ctx.moveTo(sc.ax, sc.ay); ctx.lineTo(sc.bx, sc.by); ctx.stroke(); ctx.setLineDash([]);
    const mx = (sc.ax + sc.bx) / 2, my = (sc.ay + sc.by) / 2;
    ctx.save(); ctx.translate(mx, my); ctx.rotate(Math.atan2(sc.by - sc.ay, sc.bx - sc.ax));
    text(ctx, 'SHORTCUT', 0, 0, 21, 'rgba(255,244,214,0.9)', 'center', 900);
    ctx.restore();
  }
  drawDecor(track, player) {
    const ctx = this.ctx, def = track.def;
    for (const d of track.decor) {
      if ((d.x - player.x) ** 2 + (d.y - player.y) ** 2 > 1500 * 1500) continue;
      ctx.save(); ctx.translate(d.x, d.y); ctx.scale(d.s, d.s);
      ctx.fillStyle = 'rgba(0,0,0,0.25)';
      ctx.beginPath(); ctx.ellipse(6, 12, 26, 10, 0, 0, TAU); ctx.fill();
      if (def.id === 'ember-canyon') {
        if (d.kind === 0) { // cactus
          ctx.fillStyle = '#3f7d4e'; rr(ctx, -7, -34, 14, 46, 7); ctx.fill();
          rr(ctx, -20, -22, 10, 20, 5); ctx.fill(); rr(ctx, 10, -28, 10, 24, 5); ctx.fill();
        } else { // red rock
          ctx.fillStyle = d.kind === 1 ? '#a0522d' : '#8a4526';
          ctx.beginPath(); ctx.moveTo(-28, 12); ctx.lineTo(-12, -26); ctx.lineTo(10, -34); ctx.lineTo(28, 12); ctx.closePath(); ctx.fill();
          ctx.fillStyle = 'rgba(255,255,255,0.14)';
          ctx.beginPath(); ctx.moveTo(-12, -26); ctx.lineTo(10, -34); ctx.lineTo(14, 12); ctx.lineTo(-4, 12); ctx.closePath(); ctx.fill();
        }
      } else if (def.id === 'frostpine-loop') {
        ctx.fillStyle = '#5a4030'; ctx.fillRect(-4, 0, 8, 14);
        for (let i = 0; i < 3; i++) {
          ctx.fillStyle = ['#2e5d4b', '#35705a', '#3f8268'][i];
          ctx.beginPath(); ctx.moveTo(-30 + i * 7, 6 - i * 20); ctx.lineTo(0, -34 - i * 18); ctx.lineTo(30 - i * 7, 6 - i * 20); ctx.closePath(); ctx.fill();
        }
        ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(0, -66, 7, 0, TAU); ctx.fill();
      } else {
        if (d.kind === 2) { // harbor crate stack
          ctx.fillStyle = '#8a6a45'; ctx.fillRect(-24, -14, 30, 28);
          ctx.fillStyle = '#75582f'; ctx.fillRect(-4, -30, 26, 24);
          ctx.strokeStyle = 'rgba(0,0,0,0.3)'; ctx.lineWidth = 2;
          ctx.strokeRect(-24, -14, 30, 28); ctx.strokeRect(-4, -30, 26, 24);
        } else { // lantern tree
          ctx.fillStyle = '#4a3626'; ctx.fillRect(-4, -6, 8, 20);
          ctx.fillStyle = d.kind === 0 ? '#2e6b4f' : '#357a58';
          ctx.beginPath(); ctx.arc(0, -26, 30, 0, TAU); ctx.fill();
          ctx.beginPath(); ctx.arc(-20, -12, 20, 0, TAU); ctx.arc(20, -12, 20, 0, TAU); ctx.fill();
          for (const [lx, ly] of [[-16, -30], [12, -38], [20, -14], [-24, -12], [0, -18]]) {
            ctx.fillStyle = 'rgba(255,190,80,0.4)'; ctx.beginPath(); ctx.arc(lx, ly, 10, 0, TAU); ctx.fill();
            ctx.fillStyle = '#ffc95e'; ctx.beginPath(); ctx.arc(lx, ly, 4.5, 0, TAU); ctx.fill();
          }
        }
      }
      ctx.restore();
    }
  }
  drawFeatures(race) {
    const ctx = this.ctx, tick = race.tick;
    for (const pad of race.track.pads) {
      ctx.save(); ctx.translate(pad.x, pad.y); ctx.rotate(pad.angle);
      const pulse = 0.75 + Math.sin(tick / 9) * 0.25;
      ctx.fillStyle = `rgba(64,200,255,${0.3 * pulse})`;
      rr(ctx, -34, -40, 68, 80, 10); ctx.fill();
      ctx.strokeStyle = '#7ce0ff'; ctx.lineWidth = 4;
      for (const off of [-16, 4]) {
        ctx.beginPath(); ctx.moveTo(off - 10, -26); ctx.lineTo(off + 12, 0); ctx.lineTo(off - 10, 26); ctx.stroke();
      }
      ctx.restore();
    }
    for (const coin of race.track.coins) {
      if (coin.taken) continue;
      const squish = Math.abs(Math.cos(tick / 14 + coin.x * 0.01));
      ctx.save(); ctx.translate(coin.x, coin.y); ctx.scale(0.35 + squish * 0.65, 1);
      ctx.fillStyle = '#ffd94d'; ctx.beginPath(); ctx.arc(0, 0, 13, 0, TAU); ctx.fill();
      ctx.strokeStyle = '#c9930a'; ctx.lineWidth = 3; ctx.stroke();
      ctx.fillStyle = '#c9930a'; ctx.beginPath(); ctx.arc(0, 0, 6, 0, TAU); ctx.fill();
      ctx.restore();
    }
    for (const slick of race.slicks) {
      ctx.fillStyle = 'rgba(18,16,28,0.88)';
      ctx.beginPath(); ctx.ellipse(slick.x, slick.y, 30, 22, slick.x * 0.01, 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(140,120,255,0.35)';
      ctx.beginPath(); ctx.ellipse(slick.x - 8, slick.y - 5, 13, 7, -0.5, 0, TAU); ctx.fill();
    }
    for (const box of race.track.boxes) {
      if (box.taken > 0) continue;
      const bob = Math.sin(tick / 16 + box.x * 0.02) * 5;
      ctx.save(); ctx.translate(box.x, box.y + bob);
      ctx.rotate(-this.camAngle + Math.sin(tick / 22 + box.x * 0.01) * 0.16);
      ctx.fillStyle = 'rgba(255,190,80,0.35)'; ctx.beginPath(); ctx.arc(0, 0, 30, 0, TAU); ctx.fill();
      const g = ctx.createLinearGradient(-18, -18, 18, 18);
      g.addColorStop(0, '#ffe29a'); g.addColorStop(0.5, '#ffb84d'); g.addColorStop(1, '#e07b2a');
      ctx.fillStyle = g; rr(ctx, -19, -19, 38, 38, 9); ctx.fill();
      ctx.strokeStyle = '#fff3d6'; ctx.lineWidth = 3; ctx.stroke();
      text(ctx, '?', 0, 1, 30, '#7a3d08', 'center', 900);
      ctx.restore();
    }
  }
  drawParticle(p) {
    const ctx = this.ctx, f = 1 - p.age / p.life;
    if (p.kind === 'smoke') ctx.fillStyle = `rgba(230,232,240,${0.4 * f})`;
    else if (p.kind === 'dust') ctx.fillStyle = `rgba(190,160,110,${0.45 * f})`;
    else if (p.kind === 'flame') ctx.fillStyle = `rgba(255,${120 + Math.floor(90 * f)},40,${0.75 * f})`;
    else ctx.fillStyle = `rgba(110,200,255,${0.9 * f})`;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.size * (p.kind === 'smoke' ? 1.6 - f * 0.6 : f), 0, TAU); ctx.fill();
  }
  drawComet(p) {
    const ctx = this.ctx;
    for (let i = 5; i >= 1; i--) {
      ctx.fillStyle = `rgba(255,${140 + i * 18},60,${0.16 + (5 - i) * 0.12})`;
      ctx.beginPath();
      ctx.arc(p.x - Math.cos(p.angle) * i * 13, p.y - Math.sin(p.angle) * i * 13, 13 - i * 1.6, 0, TAU);
      ctx.fill();
    }
    ctx.fillStyle = '#fff3d6'; ctx.beginPath(); ctx.arc(p.x, p.y, 12, 0, TAU); ctx.fill();
    ctx.fillStyle = '#ff9a3d'; ctx.beginPath(); ctx.arc(p.x, p.y, 8, 0, TAU); ctx.fill();
  }
  drawKart(kart, tick) {
    const ctx = this.ctx;
    ctx.save(); ctx.translate(kart.x, kart.y);
    ctx.fillStyle = 'rgba(0,0,0,0.35)';
    ctx.beginPath(); ctx.ellipse(4, 10, 30, 17, kart.angle, 0, TAU); ctx.fill();
    ctx.rotate(kart.angle);
    if (kart.starT > 0) {
      ctx.fillStyle = `rgba(255,217,77,${0.3 + Math.sin(tick / 5) * 0.14})`;
      ctx.beginPath(); ctx.arc(0, 0, 46, 0, TAU); ctx.fill();
    }
    // Exhaust flame while boosting.
    if (kart.boostT > 0) {
      const fl = 26 + Math.sin(tick * 1.7 + kart.id) * 9;
      const g = ctx.createLinearGradient(-24, 0, -24 - fl, 0);
      g.addColorStop(0, '#fff3d6'); g.addColorStop(0.4, '#ffb84d'); g.addColorStop(1, 'rgba(255,80,40,0)');
      ctx.fillStyle = g;
      ctx.beginPath(); ctx.moveTo(-24, -8); ctx.lineTo(-24 - fl, 0); ctx.lineTo(-24, 8); ctx.closePath(); ctx.fill();
    }
    // Wheels (front pair steers visually with drift).
    ctx.fillStyle = '#191c24';
    const steerVis = kart.drifting ? kart.driftDir * 0.5 : 0;
    for (const [wx, wy, front] of [[16, -19, 1], [16, 19, 1], [-17, -20, 0], [-17, 20, 0]]) {
      ctx.save(); ctx.translate(wx, wy); if (front) ctx.rotate(steerVis);
      rr(ctx, -9, -6, 18, 12, 5); ctx.fill();
      ctx.fillStyle = '#3c4252'; ctx.beginPath(); ctx.arc(0, 0, 3.4, 0, TAU); ctx.fill();
      ctx.fillStyle = '#191c24'; ctx.restore();
    }
    // Body: nose, tub, side pods, spoiler.
    ctx.fillStyle = kart.color;
    ctx.beginPath();
    ctx.moveTo(34, 0); ctx.quadraticCurveTo(30, -15, 12, -16);
    ctx.lineTo(-18, -17); ctx.quadraticCurveTo(-27, -16, -27, -8);
    ctx.lineTo(-27, 8); ctx.quadraticCurveTo(-27, 16, -18, 17);
    ctx.lineTo(12, 16); ctx.quadraticCurveTo(30, 15, 34, 0); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.lineWidth = 2; ctx.stroke();
    ctx.fillStyle = kart.accent;
    ctx.beginPath(); ctx.moveTo(34, 0); ctx.quadraticCurveTo(28, -9, 14, -10); ctx.lineTo(14, 10);
    ctx.quadraticCurveTo(28, 9, 34, 0); ctx.closePath(); ctx.fill();
    rr(ctx, -31, -21, 9, 42, 4); ctx.fillStyle = kart.accent; ctx.fill();
    ctx.strokeStyle = 'rgba(0,0,0,0.35)'; ctx.stroke();
    // Seat + driver: suit, arms to the wheel, helmet with visor.
    ctx.fillStyle = '#232733'; rr(ctx, -18, -12, 24, 24, 8); ctx.fill();
    ctx.strokeStyle = kart.accent; ctx.lineWidth = 7; ctx.lineCap = 'round';
    ctx.beginPath(); ctx.moveTo(-4, -9); ctx.lineTo(9, -7); ctx.stroke();
    ctx.beginPath(); ctx.moveTo(-4, 9); ctx.lineTo(9, 7); ctx.stroke();
    ctx.strokeStyle = '#14161c'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(11, 0, 7, 0, TAU); ctx.stroke();
    ctx.fillStyle = kart.hat; ctx.beginPath(); ctx.arc(-6, 0, 11.5, 0, TAU); ctx.fill();
    ctx.fillStyle = kart.skin; ctx.beginPath(); ctx.arc(-2.5, 0, 7.5, 0, TAU); ctx.fill();
    ctx.fillStyle = '#1c2436'; rr(ctx, 1, -6.5, 6, 13, 3); ctx.fill();
    ctx.fillStyle = 'rgba(255,255,255,0.5)'; ctx.beginPath(); ctx.arc(-9, -5, 3.6, 0, TAU); ctx.fill();
    if (kart.shield > 0) {
      ctx.strokeStyle = 'rgba(140,225,255,0.9)'; ctx.lineWidth = 3.5;
      ctx.fillStyle = 'rgba(140,225,255,0.16)';
      ctx.beginPath(); ctx.arc(0, 0, 40, 0, TAU); ctx.fill(); ctx.stroke();
      ctx.fillStyle = 'rgba(255,255,255,0.65)';
      ctx.beginPath(); ctx.arc(-14, -20, 6, 0, TAU); ctx.fill();
    }
    if (kart.spinT > 0) {
      text(ctx, '✦ ✦', 0, -38, 20, '#ffd94d', 'center', 900);
    }
    ctx.restore();
    // Name + place tag for rivals, counter-rotated to stay screen-upright
    // while the world turns under the follow camera.
    ctx.save(); ctx.translate(kart.x, kart.y); ctx.rotate(-this.camAngle);
    if (!kart.isPlayer) {
      text(ctx, `${kart.place}. ${kart.name}`, 0, -46, 17, '#ffffff', 'center', 800);
    } else {
      ctx.fillStyle = '#ffd94d';
      ctx.beginPath();
      ctx.moveTo(0, -40); ctx.lineTo(-9, -56); ctx.lineTo(9, -56);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
  }
}
