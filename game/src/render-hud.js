// HUD, minimap, menu, countdown, pause and results drawing, mixed into
// the Renderer prototype from render.js so each file keeps one job:
// render.js draws the world, this file draws everything over it.
import { ITEMS, formatTime } from './race.js';
import { TRACKS } from './track.js';

const TAU = Math.PI * 2;
const ORDINAL = ['1st', '2nd', '3rd', '4th', '5th', '6th', '7th', '8th'];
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

export function installHud(Renderer) {
  const P = Renderer.prototype;

  P.drawHud = function (game) {
    const ctx = this.ctx, race = game.race, player = race.player();
    const W = this.w, H = this.h;
    // Top-left: lap, race clock, coins.
    panel(ctx, 16, 16, 252, 104);
    text(ctx, `LAP ${Math.min(player.lap, race.track.def.laps)}/${race.track.def.laps}`, 34, 44, 34, '#ffd94d');
    text(ctx, game.state === 'countdown' ? '0:00.0' : formatTime(Math.max(0, race.tick - game.raceStartTick)), 34, 82, 24, '#ffffff');
    text(ctx, `🪙 ${player.coins}`, 150, 82, 24, '#ffd94d');
    if (player.bestLap) text(ctx, `best ${formatTime(player.bestLap)}`, 34, 108, 16, '#b9c6e4', 'left', 600);
    // Top-right: big position + live standings.
    panel(ctx, W - 268, 16, 252, 196);
    text(ctx, ORDINAL[player.place - 1], W - 142, 52, 52, player.place === 1 ? '#ffd94d' : '#ffffff', 'center', 900);
    text(ctx, 'of 8', W - 142, 88, 17, '#b9c6e4', 'center', 700);
    race.standings.forEach((k, i) => {
      const y = 116 + i * 12.5;
      ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(W - 240, y, 4.5, 0, TAU); ctx.fill();
      text(ctx, `${i + 1} ${k.name}`, W - 228, y, 14.5, k.isPlayer ? '#ffd94d' : '#dbe4f5', 'left', k.isPlayer ? 900 : 600);
      if (k.finished) text(ctx, '🏁', W - 44, y, 13, '#fff', 'center');
    });
    // Bottom-left: minimap with every kart.
    this.drawMinimap(game, 16, H - 216, 200, 200);
    // Bottom-right: item slot, speed, drift charge.
    const ix = W - 236, iy = H - 150;
    panel(ctx, ix, iy, 220, 134);
    text(ctx, 'ITEM  [Space]', ix + 110, iy + 22, 15, '#b9c6e4', 'center', 700);
    if (player.itemSpin > 0) {
      const icons = Object.values(ITEMS).map((i) => i.icon);
      text(ctx, icons[Math.floor(race.tick / 4) % icons.length], ix + 110, iy + 62, 44, '#fff', 'center');
      text(ctx, 'rolling…', ix + 110, iy + 96, 16, '#ffd94d', 'center', 700);
    } else if (player.item) {
      text(ctx, ITEMS[player.item].icon, ix + 110, iy + 58, 46, '#fff', 'center');
      text(ctx, ITEMS[player.item].label, ix + 110, iy + 96, 19, '#ffd94d', 'center', 900);
    } else {
      text(ctx, '—', ix + 110, iy + 58, 40, '#5c6a8a', 'center');
      text(ctx, 'grab a ? box', ix + 110, iy + 96, 16, '#8fa2c4', 'center', 600);
    }
    const kmh = Math.round(Math.abs(player.speed) * 0.32);
    text(ctx, `${kmh}`, ix - 66, iy + 62, 46, '#ffffff', 'right', 900);
    text(ctx, 'km/h', ix - 66, iy + 96, 16, '#b9c6e4', 'right', 700);
    // Drift charge bar under the kart view centre.
    if (player.drifting || player.driftCharge > 0) {
      const f = Math.min(1, player.driftCharge / 1.55);
      panel(ctx, W / 2 - 110, H - 58, 220, 30);
      rr(ctx, W / 2 - 100, H - 50, 200 * f, 14, 7);
      ctx.fillStyle = player.driftCharge > 1.55 ? '#ff9a3d' : player.driftCharge > 0.72 ? '#6ec8ff' : '#8fa2c4';
      ctx.fill();
      text(ctx, player.driftCharge > 1.55 ? 'RELEASE: SUPER BOOST!' : player.driftCharge > 0.72 ? 'RELEASE: BOOST!' : 'DRIFTING…',
        W / 2, H - 74, 16, '#ffffff', 'center', 900);
    }
    if (player.wrongWay && game.state === 'race' && Math.floor(race.tick / 20) % 2 === 0) {
      text(ctx, '⚠ WRONG WAY!', W / 2, H * 0.36, 40, '#ff6b6b', 'center', 900);
    }
    if (player.shield > 0) text(ctx, '🫧 shield up', W / 2, 34, 19, '#aee6ff', 'center', 800);
    if (player.starT > 0) text(ctx, `⭐ LANTERN STAR ${player.starT.toFixed(1)}s`, W / 2, 34, 21, '#ffd94d', 'center', 900);
    this.drawTouchButtons(game);
  };

  P.drawMinimap = function (game, x, y, w, h) {
    const ctx = this.ctx, race = game.race, track = race.track, b = track.bounds;
    panel(ctx, x, y, w, h, 'rgba(13,18,36,0.72)');
    const sx = (w - 28) / (b.maxX - b.minX), sy = (h - 28) / (b.maxY - b.minY);
    const s = Math.min(sx, sy);
    const ox = x + w / 2 - (b.minX + b.maxX) / 2 * s, oy = y + h / 2 - (b.minY + b.maxY) / 2 * s;
    ctx.beginPath();
    track.samples.forEach((p, i) => {
      const px = ox + p.x * s, py = oy + p.y * s;
      if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
    });
    ctx.closePath();
    ctx.strokeStyle = 'rgba(255,255,255,0.9)'; ctx.lineWidth = 7; ctx.lineJoin = 'round'; ctx.stroke();
    ctx.strokeStyle = '#3c4a6b'; ctx.lineWidth = 4; ctx.stroke();
    const s0 = track.samples[0];
    ctx.fillStyle = '#ffd94d';
    ctx.fillRect(ox + s0.x * s - 4, oy + s0.y * s - 4, 8, 8);
    for (const k of race.karts) {
      ctx.fillStyle = k.color;
      ctx.strokeStyle = k.isPlayer ? '#ffffff' : 'rgba(0,0,0,0.5)';
      ctx.lineWidth = k.isPlayer ? 2.5 : 1;
      ctx.beginPath(); ctx.arc(ox + k.x * s, oy + k.y * s, k.isPlayer ? 6 : 4.5, 0, TAU);
      ctx.fill(); ctx.stroke();
    }
    text(ctx, race.track.def.name, x + w / 2, y + 16, 14, '#b9c6e4', 'center', 700);
  };

  P.drawTouchButtons = function (game) {
    const show = ('ontouchstart' in window) && (game.state === 'race' || game.state === 'countdown');
    this.input.touchButtons = [];
    if (!show) return;
    const ctx = this.ctx, W = this.w, H = this.h, bw = 74, bh = 74;
    const defs = [
      ['left', '◀', 232, H - 96], ['right', '▶', 318, H - 96],
      ['gas', 'GAS', W - 330, H - 96], ['brake', 'BRK', W - 330, H - 182],
      ['drift', 'DRIFT', W - 244, H - 182], ['item', 'ITEM', W - 158, H - 182],
    ];
    for (const [id, label, x, y] of defs) {
      this.input.touchButtons.push({ id, x, y, w: bw, h: bh });
      panel(ctx, x, y, bw, bh, this.input.touch[id] ? 'rgba(255,185,77,0.55)' : 'rgba(13,18,36,0.5)');
      text(ctx, label, x + bw / 2, y + bh / 2, label.length > 2 ? 17 : 30, '#ffffff', 'center', 900);
    }
  };

  P.drawCountdown = function (game) {
    const ctx = this.ctx;
    const n = 3 - Math.floor(game.stateTick / 55);
    const frac = (game.stateTick % 55) / 55;
    const label = n >= 1 ? String(n) : 'GO!';
    const scale = 1 + (1 - frac) * 0.55;
    ctx.save(); ctx.translate(this.w / 2, this.h * 0.36); ctx.scale(scale, scale);
    text(ctx, label, 0, 0, 110, n >= 1 ? '#ffffff' : '#7dff8a', 'center', 900);
    ctx.restore();
    text(ctx, `${game.race.track.def.name} — ${game.race.track.def.laps} laps · 8 karts`, this.w / 2, this.h * 0.36 + 92, 25, '#ffd94d', 'center', 800);
    text(ctx, 'Hold ↑ to launch · Shift = drift · Space = item', this.w / 2, this.h * 0.36 + 126, 19, '#dbe4f5', 'center', 600);
    // Start lights.
    for (let i = 0; i < 3; i++) {
      ctx.fillStyle = i < 4 - n ? '#ff5252' : 'rgba(255,255,255,0.25)';
      ctx.beginPath(); ctx.arc(this.w / 2 - 52 + i * 52, 64, 19, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.lineWidth = 3; ctx.stroke();
    }
  };

  P.drawPause = function () {
    const ctx = this.ctx;
    ctx.fillStyle = 'rgba(6,8,20,0.62)'; ctx.fillRect(0, 0, this.w, this.h);
    panel(ctx, this.w / 2 - 230, this.h / 2 - 170, 460, 340);
    text(ctx, 'PAUSED', this.w / 2, this.h / 2 - 112, 48, '#ffd94d', 'center', 900);
    const lines = ['P / Esc — resume', 'R — restart race', 'M — back to menu', '',
      '↑/W gas · ↓/S brake · ←→ steer', 'Shift/X drift (release = boost)', 'Space use item · touch buttons on mobile'];
    lines.forEach((l, i) => text(ctx, l, this.w / 2, this.h / 2 - 52 + i * 34, 21, '#dbe4f5', 'center', 600));
  };

  P.drawResults = function (game) {
    const ctx = this.ctx, race = game.race, player = race.player();
    ctx.fillStyle = 'rgba(6,8,20,0.55)'; ctx.fillRect(0, 0, this.w, this.h);
    const pw = 620, ph = 540, x = this.w / 2 - pw / 2, y = Math.max(18, this.h / 2 - ph / 2);
    panel(ctx, x, y, pw, ph, 'rgba(13,18,36,0.92)');
    const title = player.place === 1 ? '🏆 YOU WIN!' : `FINISHED ${ORDINAL[player.place - 1].toUpperCase()}`;
    text(ctx, title, this.w / 2, y + 52, 50, player.place === 1 ? '#ffd94d' : '#ffffff', 'center', 900);
    text(ctx, `${race.track.def.name} · your time ${formatTime(player.finishTick - game.raceStartTick)} · best lap ${formatTime(player.bestLap)} · 🪙 ${player.coins}`,
      this.w / 2, y + 96, 19, '#b9c6e4', 'center', 600);
    race.standings.forEach((k, i) => {
      const ry = y + 140 + i * 40;
      if (k.isPlayer) { rr(ctx, x + 24, ry - 17, pw - 48, 35, 9); ctx.fillStyle = 'rgba(255,185,77,0.22)'; ctx.fill(); }
      text(ctx, ORDINAL[i], x + 70, ry, 22, i === 0 ? '#ffd94d' : '#dbe4f5', 'center', 900);
      ctx.fillStyle = k.color; ctx.beginPath(); ctx.arc(x + 122, ry, 11, 0, TAU); ctx.fill();
      ctx.strokeStyle = 'rgba(0,0,0,0.4)'; ctx.stroke();
      text(ctx, k.name + (k.isPlayer ? ' (you)' : ''), x + 148, ry, 22, k.isPlayer ? '#ffd94d' : '#ffffff', 'left', k.isPlayer ? 900 : 700);
      const t = k.finished ? formatTime(k.finishTick - game.raceStartTick) : `+${race.gapToLeader(k).toFixed(1)}s`;
      text(ctx, t, x + pw - 60, ry, 21, '#dbe4f5', 'right', 700);
    });
    text(ctx, 'Enter — race again      M — menu      1/2/3 — change track', this.w / 2, y + ph - 34, 19, '#ffd94d', 'center', 800);
  };

  P.drawMenu = function (game) {
    const ctx = this.ctx, W = this.w, H = this.h;
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, '#1b2a52'); grad.addColorStop(0.6, '#274b3f'); grad.addColorStop(1, '#16263f');
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // Lantern dots drifting up (frame-count based, no wall clock).
    for (let i = 0; i < 42; i++) {
      const lx = (i * 173) % W, ly = H - ((this.frame * (0.4 + (i % 5) * 0.12) + i * 97) % (H + 60)) + 30;
      ctx.fillStyle = 'rgba(255,190,80,0.5)';
      ctx.beginPath(); ctx.arc(lx, ly, 3 + (i % 3), 0, TAU); ctx.fill();
      ctx.fillStyle = 'rgba(255,190,80,0.16)';
      ctx.beginPath(); ctx.arc(lx, ly, 11 + (i % 3) * 3, 0, TAU); ctx.fill();
    }
    text(ctx, '🏮 LANTERN DRIFT', W / 2, 84, Math.min(76, W * 0.075), '#ffd94d', 'center', 900);
    text(ctx, 'G R A N D   P R I X', W / 2, 140, 30, '#ffffff', 'center', 800);
    text(ctx, '8 karts · 3 laps · drift to boost · items turn races around', W / 2, 182, 20, '#b9c6e4', 'center', 600);
    // Track cards with real circuit outlines.
    const cw = Math.min(360, (W - 80) / 3), ch = 300, gap = 22;
    const x0 = W / 2 - (cw * 3 + gap * 2) / 2, y0 = 222;
    game.menuTracks.forEach((track, i) => {
      const x = x0 + i * (cw + gap), sel = i === game.trackIndex;
      panel(ctx, x, y0, cw, ch, sel ? 'rgba(38,52,96,0.95)' : 'rgba(13,18,36,0.82)');
      if (sel) { rr(ctx, x, y0, cw, ch, 14); ctx.strokeStyle = '#ffd94d'; ctx.lineWidth = 4; ctx.stroke(); }
      const b = track.bounds, s = Math.min((cw - 44) / (b.maxX - b.minX), 150 / (b.maxY - b.minY));
      const ox = x + cw / 2 - (b.minX + b.maxX) / 2 * s, oy = y0 + 92 - (b.minY + b.maxY) / 2 * s;
      ctx.beginPath();
      track.samples.forEach((p, j) => {
        const px = ox + p.x * s, py = oy + p.y * s;
        if (j === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py);
      });
      ctx.closePath();
      ctx.strokeStyle = track.def.kerbB; ctx.lineWidth = 9; ctx.lineJoin = 'round'; ctx.stroke();
      ctx.strokeStyle = '#e8eefc'; ctx.lineWidth = 5; ctx.stroke();
      const s0 = track.samples[0];
      ctx.fillStyle = '#ffd94d'; ctx.fillRect(ox + s0.x * s - 4, oy + s0.y * s - 4, 8, 8);
      text(ctx, `${i + 1}. ${track.def.name}`, x + cw / 2, y0 + 196, 25, sel ? '#ffd94d' : '#ffffff', 'center', 900);
      // Blurb wrapped by hand into two lines.
      const words = track.def.blurb.split(' '); let line = '', ly = y0 + 228;
      for (const wd of words) {
        if ((line + ' ' + wd).length > 34) { text(ctx, line, x + cw / 2, ly, 15.5, '#b9c6e4', 'center', 600); ly += 21; line = wd; }
        else line = line ? line + ' ' + wd : wd;
      }
      if (line) text(ctx, line, x + cw / 2, ly, 15.5, '#b9c6e4', 'center', 600);
    });
    const diffs = ['Cruise', 'Club', 'Grand Prix'];
    text(ctx, `Rival speed:  ◀ ${diffs[game.difficulty]} ▶   (←/→)`, W / 2, y0 + ch + 40, 21, '#ffffff', 'center', 800);
    const pulse = 0.75 + Math.sin(this.frame / 18) * 0.25;
    ctx.globalAlpha = pulse;
    text(ctx, '▶  PRESS ENTER OR TAP TO RACE', W / 2, y0 + ch + 86, 30, '#7dff8a', 'center', 900);
    ctx.globalAlpha = 1;
    text(ctx, '↑/W gas · ↓/S brake/reverse · ←→/AD steer · Shift/X drift — release for boost · Space item · P pause · R restart',
      W / 2, H - 34, Math.min(18, W * 0.02), '#dbe4f5', 'center', 600);
    this.input.touchButtons = [{ id: 'item', x: 0, y: 0, w: W, h: H }];
  };
}
export { TRACKS };
