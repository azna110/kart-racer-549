// Track definitions and spline sampling. Each circuit is a closed
// Catmull-Rom loop through hand-placed control points; sampling it gives
// every kart a progress measure (nearest sample), the AI a racing line,
// and the renderer a ribbon with kerbs, start line and scenery anchors.
import { makeRng, rngRange } from './random.js';

export const TRACKS = [
  {
    id: 'lantern-harbor', name: 'Lantern Harbor', laps: 3, width: 150,
    blurb: 'Dusk docks, lantern strings and a gravel shortcut behind the fish market.',
    sky: ['#1b2a52', '#3a4a7d'], ground: '#274b3f', ground2: '#2e5747',
    road: '#4a4f63', kerbA: '#e8e3d5', kerbB: '#d84f4f', accent: '#ffb84d',
    points: [[0,-980],[520,-900],[880,-560],[760,-140],[980,240],[700,620],[240,520],[-60,860],[-620,760],[-920,360],[-700,-60],[-940,-480],[-520,-820]],
    shortcut: { from: 0.585, to: 0.665 },
  },
  {
    id: 'ember-canyon', name: 'Ember Canyon', laps: 3, width: 142,
    blurb: 'Red rock switchbacks, cactus slaloms and boost pads on the canyon floor.',
    sky: ['#4a2333', '#8a4a3a'], ground: '#8a5a3b', ground2: '#96653f',
    road: '#5d4a42', kerbA: '#f2e2c4', kerbB: '#c0392b', accent: '#ffcf5c',
    points: [[0,-1020],[640,-860],[520,-380],[900,-60],[620,380],[920,760],[380,980],[-120,700],[-560,940],[-940,560],[-640,120],[-960,-300],[-560,-760]],
    shortcut: null,
  },
  {
    id: 'frostpine-loop', name: 'Frostpine Loop', laps: 3, width: 158,
    blurb: 'Snowy pines, an icy hairpin and lantern light on packed snow.',
    sky: ['#16263f', '#33506e'], ground: '#dfe9f2', ground2: '#cfdfec',
    road: '#5b6b82', kerbA: '#ffffff', kerbB: '#3a7bd5', accent: '#7ce0ff',
    points: [[0,-900],[560,-980],[940,-620],[680,-220],[960,180],[560,560],[760,940],[120,820],[-380,1020],[-880,640],[-620,180],[-920,-260],[-480,-700]],
    shortcut: { from: 0.21, to: 0.285 },
  },
];

const SAMPLES = 720;
function catmull(p0, p1, p2, p3, t) {
  const t2 = t * t, t3 = t2 * t;
  return [
    0.5 * ((2 * p1[0]) + (-p0[0] + p2[0]) * t + (2 * p0[0] - 5 * p1[0] + 4 * p2[0] - p3[0]) * t2 + (-p0[0] + 3 * p1[0] - 3 * p2[0] + p3[0]) * t3),
    0.5 * ((2 * p1[1]) + (-p0[1] + p2[1]) * t + (2 * p0[1] - 5 * p1[1] + 4 * p2[1] - p3[1]) * t2 + (-p0[1] + 3 * p1[1] - 3 * p2[1] + p3[1]) * t3),
  ];
}

export function buildTrack(def, seed) {
  const pts = def.points, n = pts.length, samples = [];
  for (let i = 0; i < SAMPLES; i++) {
    const f = (i / SAMPLES) * n, seg = Math.floor(f) % n, t = f - Math.floor(f);
    const [x, y] = catmull(pts[(seg - 1 + n) % n], pts[seg], pts[(seg + 1) % n], pts[(seg + 2) % n], t);
    samples.push({ x, y, tx: 0, ty: 0, nx: 0, ny: 0, curve: 0 });
  }
  let length = 0;
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[i], b = samples[(i + 1) % SAMPLES], c = samples[(i - 1 + SAMPLES) % SAMPLES];
    let dx = b.x - c.x, dy = b.y - c.y; const m = Math.hypot(dx, dy) || 1;
    a.tx = dx / m; a.ty = dy / m; a.nx = -a.ty; a.ny = a.tx;
    length += Math.hypot(b.x - a.x, b.y - a.y);
  }
  for (let i = 0; i < SAMPLES; i++) {
    const a = samples[i], b = samples[(i + 6) % SAMPLES];
    a.curve = Math.atan2(a.tx * b.ty - a.ty * b.tx, a.tx * b.tx + a.ty * b.ty);
  }
  const at = (frac, lateral = 0) => {
    const s = samples[Math.floor(((frac % 1) + 1) % 1 * SAMPLES) % SAMPLES];
    return { x: s.x + s.nx * lateral, y: s.y + s.ny * lateral, tx: s.tx, ty: s.ty, nx: s.nx, ny: s.ny, curve: s.curve };
  };
  // Item-box rows, boost pads and coin arcs, placed by fraction of lap.
  const boxes = [], pads = [], coins = [];
  for (const f of [0.09, 0.27, 0.45, 0.63, 0.81, 0.95]) {
    for (const lat of [-def.width * 0.28, 0, def.width * 0.28]) {
      const p = at(f, lat); boxes.push({ x: p.x, y: p.y, frac: f, taken: 0 });
    }
  }
  for (const f of [0.17, 0.36, 0.54, 0.72, 0.89]) {
    const p = at(f, (f * 7 % 1 - 0.5) * def.width * 0.7);
    pads.push({ x: p.x, y: p.y, angle: Math.atan2(p.ty, p.tx) });
  }
  for (let k = 0; k < 5; k++) {
    const f0 = 0.05 + k * 0.19;
    for (let j = 0; j < 6; j++) {
      const p = at(f0 + j * 0.006, Math.sin(j / 5 * Math.PI) * def.width * 0.3 - def.width * 0.15);
      coins.push({ x: p.x, y: p.y, taken: false });
    }
  }
  // Shortcut: a gravel chord cutting one bend. Drivable (no off-road drag
  // penalty beyond gravel), but narrow and coin-free: a real trade-off.
  let shortcut = null;
  if (def.shortcut) {
    const a = at(def.shortcut.from), b = at(def.shortcut.to);
    shortcut = { ax: a.x, ay: a.y, bx: b.x, by: b.y, half: 52 };
  }
  // Scenery anchors scattered off-road, seeded so screenshots are stable.
  const rng = makeRng(seed * 7919 + 13), decor = [];
  let guard = 0;
  while (decor.length < 150 && guard++ < 4000) {
    const x = rngRange(rng, -1250, 1250), y = rngRange(rng, -1250, 1250);
    let dMin = 1e9;
    for (let i = 0; i < SAMPLES; i += 6) {
      const s = samples[i], d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < dMin) dMin = d;
    }
    if (dMin > (def.width * 0.72) ** 2) decor.push({ x, y, s: rngRange(rng, 0.7, 1.5), kind: Math.floor(rng() * 3) });
  }
  let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
  for (const s of samples) { minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x); minY = Math.min(minY, s.y); maxY = Math.max(maxY, s.y); }
  return { def, samples, length, at, boxes, pads, coins, shortcut, decor, bounds: { minX, maxX, minY, maxY } };
}

// Nearest sample index near a hint (karts move continuously, so a window
// search is exact and cheap); falls back to a full scan when lost.
export function nearestSample(track, x, y, hint) {
  const S = track.samples, N = S.length;
  let best = hint, bestD = Infinity;
  for (let k = -70; k <= 70; k++) {
    const i = ((hint + k) % N + N) % N, s = S[i];
    const d = (s.x - x) ** 2 + (s.y - y) ** 2;
    if (d < bestD) { bestD = d; best = i; }
  }
  if (bestD > 420 * 420) {
    for (let i = 0; i < N; i++) {
      const s = S[i], d = (s.x - x) ** 2 + (s.y - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
  }
  const s = S[best];
  const lateral = (x - s.x) * s.nx + (y - s.y) * s.ny;
  return { index: best, frac: best / N, lateral, dist: Math.sqrt(bestD) };
}

export function onShortcut(track, x, y) {
  const sc = track.shortcut; if (!sc) return false;
  const dx = sc.bx - sc.ax, dy = sc.by - sc.ay;
  const t = Math.max(0, Math.min(1, ((x - sc.ax) * dx + (y - sc.ay) * dy) / (dx * dx + dy * dy)));
  const px = sc.ax + dx * t, py = sc.ay + dy * t;
  return (x - px) ** 2 + (y - py) ** 2 < sc.half * sc.half;
}
