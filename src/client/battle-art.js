// Art for the tactical battle screen.
//
// Every image the battle screen draws is listed in ART below, with its exact size. If a PNG of that name is present in
// src/client/art/, it is used. Otherwise a placeholder is drawn here in code, at the same size, so the game is playable
// before any real art exists and real art can be dropped in one file at a time. See docs/ART-ASSETS.md.
//
// The look: low-resolution isometric pixel art in a limited, warm desert palette, scaled up with hard pixels.

// Art is drawn and stored at RES times the field's units, so it stays sharp and smooth on screen.
export const RES = 4;
export const TILE_W = 32; // isometric diamond, 2:1
export const TILE_H = 16;
export const SPRITE = 24; // unit sprite frame, feet at (12, 18)
export const FACINGS = 8; // 0 = east (grid +x), then clockwise in grid space: SE, S, SW, W, NW, N, NE

// name -> { w, h, frames } : the PNG is a horizontal strip of `frames` frames, each w x h.
export const ART = {
  'tile-sand': { w: 32, h: 32 }, 'tile-scrub': { w: 32, h: 32 }, 'tile-rough': { w: 32, h: 32 }, 'tile-ridge': { w: 32, h: 32 },
  'tile-wadi': { w: 32, h: 32 }, 'tile-town': { w: 32, h: 32 }, 'tile-marsh': { w: 32, h: 32 }, 'tile-mines': { w: 32, h: 32 },
  'tile-track': { w: 32, h: 32 }, 'tile-dune': { w: 32, h: 32 }, 'tile-ruins': { w: 32, h: 32 }, 'tile-water': { w: 32, h: 32, frames: 4 },
  // Variants: the field mixes these in for variety (rough, scrub and minefields) and puts palms on the shore.
  'tile-rocks': { w: 32, h: 32, base: 'rough' }, 'tile-rockpile': { w: 32, h: 32, base: 'rough' },
  'tile-bush': { w: 32, h: 32, base: 'scrub' }, 'tile-bushlarge': { w: 32, h: 32, base: 'scrub' },
  'tile-wire': { w: 32, h: 32, base: 'mines' }, 'tile-tanktrap': { w: 32, h: 32, base: 'mines' }, 'tile-palm': { w: 32, h: 32, base: 'sand' },
  // Props stand on top of the ground, feet at the bottom centre of the image. Several variants of each look less repetitive.
  'prop-bush': { w: 14, h: 12, frames: 3 }, 'prop-rock': { w: 14, h: 10, frames: 3 }, 'prop-boulders': { w: 24, h: 18, frames: 2 },
  'prop-palm': { w: 20, h: 32, frames: 2 }, 'prop-ruin': { w: 20, h: 20, frames: 2 }, 'prop-wire': { w: 24, h: 12 },
  'prop-tanktrap': { w: 12, h: 12 }, 'prop-sandbags': { w: 22, h: 12 },
  'unit-tank-axis': { w: 24, h: 24, frames: 8 }, 'unit-tank-cw': { w: 24, h: 24, frames: 8 },
  'unit-inf-axis': { w: 24, h: 24, frames: 8 }, 'unit-inf-cw': { w: 24, h: 24, frames: 8 },
  'unit-gun-axis': { w: 24, h: 24, frames: 8 }, 'unit-gun-cw': { w: 24, h: 24, frames: 8 },
  'unit-at-axis': { w: 24, h: 24, frames: 8 }, 'unit-at-cw': { w: 24, h: 24, frames: 8 },
  'unit-wreck': { w: 24, h: 24, frames: 8 },
  'fx-muzzle': { w: 16, h: 8, frames: 3 }, 'fx-explosion': { w: 24, h: 24, frames: 6 }, 'fx-dust': { w: 16, h: 12, frames: 4 },
  'obj-flag-axis': { w: 12, h: 16 }, 'obj-flag-cw': { w: 12, h: 16 }, 'obj-flag-none': { w: 12, h: 16 },
  'icon-pin': { w: 5, h: 5 }, 'icon-rout': { w: 7, h: 9 },
};

// An original palette: sun-bleached sand, olive scrub, warm rock, and two team colours.
// Colours sampled from the project's style sheet (desert sand, warm rock, olive scrub), plus two team colours.
export const PAL = {
  sand: ['#d2a66e', '#dbb278', '#a88052', '#e6c48e'],
  rock: ['#8e7056', '#6a5242', '#4b3a35', '#c6a278'],
  scrub: ['#7f8a46', '#5e6633', '#99a35a'],
  wadi: ['#c89c6a', '#9d7859', '#7c5c40'],
  wall: ['#ecdcbc', '#cdb894', '#a08a6c'],
  marsh: ['#c9c2a0', '#b0aa88', '#e0dcc4'],
  shadow: 'rgba(30,20,10,0.38)', ink: '#1c1412',
  axis: { body: '#9a8a62', light: '#bfae84', dark: '#5e5238', team: '#c8463a', teamDark: '#8e2c23', skin: '#d7a77a' },
  cw: { body: '#b8925e', light: '#d7b27b', dark: '#6e5236', team: '#3d72c4', teamDark: '#25508f', skin: '#e0b088' },
};

const cache = new Map();
const loaded = new Map();
let onLoad = () => {};

export function loadArt(base = 'art/', notify = () => {}) {
  onLoad = notify;
  for (const name of Object.keys(ART)) {
    const img = new Image();
    img.onload = () => { loaded.set(name, img); cache.clear(); onLoad(); };
    img.onerror = () => {}; // no real art yet: keep the placeholder
    img.src = `${base}${name}.png`;
  }
}

// Returns a canvas or image for `name`, frame `f`.
export const hasArt = (name) => loaded.has(name);

export function art(name, f = 0) {
  const k = `${name}#${f}`;
  if (cache.has(k)) return cache.get(k);
  const spec = ART[name];
  const c = document.createElement('canvas');
  c.width = spec.w * RES; c.height = spec.h * RES;
  c.lw = spec.w; c.lh = spec.h; // logical size, in field units
  const x = c.getContext('2d');
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  const img = loaded.get(name);
  // A PNG may be at any resolution: each frame is its width divided by the frame count.
  const fw = img ? img.width / (spec.frames || 1) : 0;
  if (img) x.drawImage(img, f * fw, 0, fw, img.height, 0, 0, c.width, c.height);
  else { x.scale(RES, RES); placeholder(name, f, x, spec); }
  cache.set(k, c);
  return c;
}

// ---------- Placeholders ----------

function hash(n) { n = (n ^ 61) ^ (n >>> 16); n += n << 3; n ^= n >>> 4; n = Math.imul(n, 0x27d4eb2d); n ^= n >>> 15; return (n >>> 0) / 4294967296; }

// Fills the diamond with a base colour and dithered speckles.
function diamond(x, cols, seed, top = 8) {
  const cx = 16, cy = top + 8;
  // Base colour, then fine grain at a quarter of a field unit, so the ground reads as texture rather than pixels.
  x.fillStyle = cols[0];
  x.beginPath(); x.moveTo(cx, cy - 8); x.lineTo(cx + 16, cy); x.lineTo(cx, cy + 8); x.lineTo(cx - 16, cy); x.closePath(); x.fill();
  const q = 1 / RES;
  for (let py = 0; py < 16; py += q) {
    const d = py < 8 ? py : 16 - py, half = d * 2;
    for (let px = cx - half; px < cx + half; px += q) {
      const r = hash(Math.round(seed * 977 + py * 151 + px * 53 * RES));
      if (r < 0.6) continue;
      x.fillStyle = r < 0.8 ? cols[1] : r < 0.93 ? cols[2] : cols[3] || cols[1];
      x.fillRect(px, cy - 8 + py, q, q);
    }
  }
}

function px(x, c, a, b, w = 1, h = 1) { x.fillStyle = c; x.fillRect(a, b, w, h); }

function placeholder(name, f, x, spec) {
  if (name.startsWith('tile-')) { x.translate(0, 8); return tile(spec.base || name.slice(5), x, f); } // diamond sits in the bottom 16 units
  if (name.startsWith('prop-')) return prop(name.slice(5), f, x, spec);
  if (name.startsWith('unit-')) {
    const [, kind, side] = name.split('-');
    if (kind === 'wreck') return wreck(x, f);
    return unit(kind, side, f, x);
  }
  if (name === 'fx-muzzle') { const r = 2 + f * 2; x.fillStyle = ['#fff6c0', '#ffd25a', '#ff8a2a'][f]; x.beginPath(); x.arc(4, 4, Math.min(4, r), 0, 7); x.fill(); return; }
  if (name === 'fx-explosion') {
    const r = [3, 6, 9, 10, 10, 9][f];
    x.fillStyle = f < 3 ? '#ffd25a' : '#6b5a48'; x.beginPath(); x.arc(12, 14, r, 0, 7); x.fill();
    if (f < 4) { x.fillStyle = f < 2 ? '#fff6c0' : '#ff8a2a'; x.beginPath(); x.arc(12, 14, r * 0.55, 0, 7); x.fill(); }
    if (f >= 3) { x.fillStyle = 'rgba(70,60,50,0.6)'; x.beginPath(); x.arc(10, 8 - f, r * 0.6, 0, 7); x.fill(); }
    return;
  }
  if (name === 'fx-dust') { x.fillStyle = `rgba(214,190,140,${0.8 - f * 0.18})`; for (let i = 0; i < 5; i++) { x.beginPath(); x.arc(4 + i * 2, 8 - (i % 2) * 2 - f, 2 + f, 0, 7); x.fill(); } return; }
  if (name.startsWith('obj-flag-')) {
    const s = name.slice(9);
    px(x, PAL.ink, 2, 1, 1, 15);
    const c = s === 'none' ? '#e8e0c8' : PAL[s].team, d = s === 'none' ? '#a89c80' : PAL[s].teamDark;
    px(x, c, 3, 1, 8, 6); px(x, d, 3, 6, 8, 1); px(x, d, 10, 1, 1, 6);
    px(x, PAL.shadow, 0, 14, 8, 2);
    return;
  }
  if (name === 'icon-pin') { px(x, '#2a1a10', 0, 0, 5, 5); px(x, '#e04030', 1, 1, 3, 3); return; }
  if (name === 'icon-rout') { px(x, PAL.ink, 1, 0, 1, 9); px(x, '#ffffff', 2, 0, 5, 4); return; }
}

function tile(t, x, f = 0) {
  const seed = t.length * 31 + t.charCodeAt(0);
  if (t === 'sand' || t === 'mines') diamond(x, PAL.sand, seed);
  if (t === 'scrub') {
    diamond(x, PAL.sand, seed);
    for (let i = 0; i < 6; i++) { const a = 6 + Math.floor(hash(seed + i) * 20), b = 11 + Math.floor(hash(seed + i * 7) * 9); px(x, PAL.scrub[1], a, b + 1, 3, 1); px(x, PAL.scrub[i % 3], a, b - 1, 3, 2); }
  }
  if (t === 'rough') {
    diamond(x, PAL.sand.slice(1), seed);
    for (let i = 0; i < 7; i++) { const a = 5 + Math.floor(hash(seed + i) * 21), b = 10 + Math.floor(hash(seed + i * 5) * 10); px(x, PAL.rock[2], a, b + 1, 3, 1); px(x, PAL.rock[i % 2], a, b - 1, 3, 2); px(x, PAL.rock[3], a, b - 1, 1, 1); }
  }
  if (t === 'ridge') {
    // A raised block: the light comes from the top left, so the south-east cliff face is in shadow.
    diamond(x, [PAL.rock[1], PAL.rock[2], PAL.rock[0]], seed, 8);
    for (let i = 0; i < 16; i++) { // vertical strata on the two cliff faces
      const h = 5 + (i % 3);
      px(x, i % 2 ? PAL.rock[0] : PAL.rock[3], i, 11 + Math.floor(i / 2), 1, h);
      px(x, i % 2 ? PAL.rock[2] : PAL.rock[1], 16 + i, 19 - Math.floor(i / 2), 1, h);
    }
    diamond(x, [PAL.sand[0], PAL.sand[1], PAL.rock[3], PAL.sand[3]], seed + 1, 2);
  }
  if (t === 'dune') {
    diamond(x, PAL.sand, seed);
    for (let i = 0; i < 3; i++) for (let k = 0; k < 14; k++) { const y = 12 + i * 4 + Math.round(Math.sin(k / 2) * 1.2); px(x, PAL.sand[3], 9 + k, y, 1, 1); px(x, PAL.sand[2], 9 + k, y + 1, 1, 1); }
  }
  if (t === 'track') {
    diamond(x, PAL.sand, seed);
    for (let k = 0; k < 16; k++) { px(x, PAL.sand[2], 8 + k, 10 + Math.floor(k / 2), 1, 1); px(x, PAL.sand[2], 4 + k, 12 + Math.floor(k / 2), 1, 1); }
  }
  if (t === 'water') {
    diamond(x, ['#2e6f88', '#245a70', '#3b86a0', '#4f9cb4'], seed + f);
    for (let i = 0; i < 4; i++) px(x, '#bfe4ec', 8 + ((i * 7 + f * 3) % 16), 12 + i * 2, 3, 1);
  }
  if (t === 'ruins') {
    diamond(x, PAL.sand.slice(1), seed);
    px(x, PAL.wall[1], 7, 10, 3, 9); px(x, PAL.wall[2], 10, 11, 2, 8); px(x, PAL.ink, 8, 14, 1, 3);
    px(x, PAL.wall[1], 18, 13, 7, 6); px(x, PAL.wall[0], 18, 12, 4, 1); px(x, PAL.ink, 20, 15, 2, 3);
    for (let i = 0; i < 5; i++) px(x, PAL.wall[2], 12 + i * 2, 20 - (i % 2), 2, 1);
  }
  if (t === 'wadi') {
    diamond(x, PAL.wadi, seed);
    for (let i = 0; i < 9; i++) px(x, '#d9c89a', 8 + i * 2, 14 + Math.round(Math.sin(i) * 1.5), 2, 1);
  }
  if (t === 'marsh') diamond(x, PAL.marsh, seed);
  if (t === 'town') {
    diamond(x, PAL.sand, seed);
    // Two small flat-roofed houses.
    for (const [hx, hy, w] of [[7, 12, 8], [17, 15, 7]]) {
      px(x, PAL.wall[2], hx, hy, w, 5); px(x, PAL.wall[1], hx + w, hy - 1, 3, 5); px(x, PAL.wall[0], hx, hy - 3, w + 3, 3); px(x, PAL.ink, hx + 2, hy + 2, 2, 3);
    }
  }
  if (t === 'mines') {
    for (let i = 0; i < 5; i++) px(x, '#4a3a28', 7 + i * 4, 14 + (i % 2) * 3, 2, 1);
    px(x, '#b03020', 4, 13, 1, 4); px(x, '#f0e0c0', 5, 13, 2, 1);
  }
}

function prop(t, f, x, spec) {
  const w = spec.w, h = spec.h;
  // Every prop casts a short shadow to the lower right.
  x.fillStyle = PAL.shadow; x.beginPath(); x.ellipse(w / 2 + 2, h - 2, w / 2.6, 2, 0, 0, 7); x.fill();
  if (t === 'bush') { for (let i = 0; i < 5; i++) px(x, PAL.scrub[(i + f) % 3], 2 + i * 1.5, h - 4 - (i % 2) * 2 - f, 3, 3); }
  if (t === 'rock') { px(x, PAL.rock[2], 2, h - 4, 9 + f, 3); px(x, PAL.rock[0], 2, h - 6, 8 + f, 3); px(x, PAL.rock[3], 3, h - 6, 3, 1); }
  if (t === 'boulders') {
    for (const [a, b, s] of [[2, h - 9, 9], [10, h - 12, 11], [6 + f * 4, h - 6, 7]]) { px(x, PAL.rock[2], a + 1, b + 2, s, s - 3); px(x, PAL.rock[0], a, b, s, s - 3); px(x, PAL.rock[3], a, b, s - 3, 2); px(x, PAL.rock[1], a + s - 2, b + 1, 2, s - 4); }
  }
  if (t === 'palm') {
    const lean = f ? 1 : -1;
    for (let i = 0; i < 14; i++) px(x, i % 3 ? '#7a5a36' : '#5e4428', 7 + Math.round(lean * i / 6), h - 3 - i, 2, 1);
    const tx = 8 + lean * 2, ty = h - 17;
    for (const [dx, dy] of [[-6, 2], [6, 2], [-4, -1], [4, -1], [0, -3], [-7, 4], [7, 4]]) { px(x, '#3f6a2a', tx + dx / 2, ty + dy / 2, 3, 2); px(x, '#5f8a3a', tx + dx, ty + dy, 3, 1); }
  }
  if (t === 'ruin') {
    px(x, PAL.wall[2], 3, 6, 5, h - 8); px(x, PAL.wall[1], 8, 4 + f * 3, 4, h - 6 - f * 3); px(x, PAL.wall[0], 3, 5, 9, 2); px(x, PAL.ink, 5, 10, 2, 4);
    px(x, PAL.wall[1], 13, 11, 5, h - 13); px(x, PAL.wall[0], 13, 10, 5, 1);
  }
  if (t === 'wire') { x.strokeStyle = '#4a4038'; x.lineWidth = 1; for (let i = 0; i < 6; i++) { x.beginPath(); x.arc(2 + i * 3, h - 4, 2.5, 0, 7); x.stroke(); } }
  if (t === 'tanktrap') { x.strokeStyle = '#3a3028'; x.lineWidth = 2; x.beginPath(); x.moveTo(1, h - 2); x.lineTo(9, 1); x.moveTo(9, h - 2); x.lineTo(1, 1); x.moveTo(5, h - 1); x.lineTo(5, 2); x.stroke(); }
  if (t === 'sandbags') { for (let r = 0; r < 2; r++) for (let i = 0; i < 6; i++) { px(x, (i + r) % 2 ? '#b89a68' : '#a2865a', 1 + i * 3 + r, h - 4 - r * 3, 3, 3); px(x, '#d2b88a', 1 + i * 3 + r, h - 4 - r * 3, 2, 1); } }
}

// Grid-space direction for each facing, then projected to the isometric screen.
const DIRS = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].map(([a, b]) => { const l = Math.hypot(a, b); return [a / l, b / l]; });
const iso = (gx, gy) => [(gx - gy) * 8, (gx + gy) * 4];

function poly(x, pts, ox, oy, fill) {
  x.fillStyle = fill; x.beginPath();
  pts.forEach(([a, b], i) => (i ? x.lineTo(ox + a, oy + b) : x.moveTo(ox + a, oy + b)));
  x.closePath(); x.fill();
}

// A box of length l and width w in grid units, rotated to facing f, raised h pixels: sides, then top.
function box(x, f, l, w, h, cx, cy, c, lift = 0, shift = 0) {
  const [dx, dy] = DIRS[f], [nx, ny] = [-dy, dx];
  const corners = [[l, w], [l, -w], [-l, -w], [-l, w]].map(([a, b]) => iso(dx * (a + shift) + nx * b, dy * (a + shift) + ny * b));
  const base = corners.map(([a, b]) => [a, b - lift]), top = corners.map(([a, b]) => [a, b - lift - h]);
  for (let i = 0; i < 4; i++) {
    const j = (i + 1) % 4;
    poly(x, [base[i], base[j], top[j], top[i]], cx, cy, (base[i][1] + base[j][1]) / 2 > 0 ? c.dark : c.body);
  }
  poly(x, top, cx, cy, c.light);
  return top;
}

function unit(kind, side, f, x) {
  const c = PAL[side];
  const cx = 12, cy = 18;
  const [dx, dy] = DIRS[f];
  if (kind === 'tank') {
    box(x, f, 0.62, 0.36, 4, cx, cy, c);
    const t = box(x, f, 0.26, 0.2, 3, cx, cy, { body: c.body, dark: c.dark, light: c.light }, 4, -0.08);
    const [bx, by] = iso(dx * 0.95, dy * 0.95);
    x.strokeStyle = PAL.ink; x.lineWidth = 2; x.beginPath(); x.moveTo(cx + iso(dx * 0.1, dy * 0.1)[0], cy - 9 + iso(dx * 0.1, dy * 0.1)[1]); x.lineTo(cx + bx * 0.8, cy - 9 + by * 0.8); x.stroke();
    px(x, c.team, Math.round(cx + t[0][0] - 1), Math.round(cy + t[0][1]), 2, 1);
    return;
  }
  if (kind === 'gun' || kind === 'at') {
    const big = kind === 'gun';
    const [nx, ny] = [-dy, dx];
    // Wheels either side, a shield, and the barrel pointing along the facing.
    for (const s of [-1, 1]) { const [a, b] = iso(nx * 0.3 * s, ny * 0.3 * s); px(x, PAL.ink, Math.round(cx + a - 1), Math.round(cy + b - 3), 3, 3); }
    box(x, f, 0.08, 0.3, big ? 5 : 4, cx, cy, c, 1);
    const [bx, by] = iso(dx * (big ? 1.1 : 0.85), dy * (big ? 1.1 : 0.85));
    x.strokeStyle = PAL.ink; x.lineWidth = big ? 2 : 1; x.beginPath(); x.moveTo(cx, cy - 4); x.lineTo(cx + bx, cy - 4 + by - (big ? 3 : 1)); x.stroke();
    const [tx, ty] = iso(-dx * 0.7, -dy * 0.7);
    x.strokeStyle = c.dark; x.lineWidth = 1; x.beginPath(); x.moveTo(cx, cy - 1); x.lineTo(cx + tx, cy + ty); x.stroke();
    // Crew.
    const [mx, my] = iso(-dx * 0.35 + nx * 0.4, -dy * 0.35 + ny * 0.4);
    soldier(x, cx + mx, cy + my, c);
    return;
  }
  // Infantry: a section of five figures in loose order.
  const spots = [[0, 0], [-0.45, -0.3], [0.4, -0.35], [-0.3, 0.4], [0.45, 0.3]];
  spots.map(([a, b]) => iso(a, b)).sort((p, q) => p[1] - q[1]).forEach(([a, b], i) => soldier(x, cx + a, cy + b, c, dx, (i + f) % 2));
}

function soldier(x, sx, sy, c, dx = 1, step = 0) {
  sx = Math.round(sx); sy = Math.round(sy);
  px(x, c.dark, sx - 1, sy - 1, 1, 2); px(x, c.dark, sx + (step ? 1 : 0), sy - 1, 1, 2); // legs
  px(x, c.body, sx - 1, sy - 5, 3, 4); // body
  px(x, c.skin, sx, sy - 6, 1, 1); // face
  px(x, c.light, sx - 1, sy - 7, 3, 1); // helmet
  px(x, PAL.ink, sx + (dx >= 0 ? 2 : -2), sy - 5, 1, 3); // rifle
}

// The team ring the battle screen draws under every unit (real art or placeholder), so sides read at a glance.
export function teamRing(x, cx, cy, side) {
  x.fillStyle = PAL.shadow; x.beginPath(); x.ellipse(cx + 1, cy + 1, 10, 5, 0, 0, 7); x.fill();
  x.strokeStyle = PAL[side].team; x.lineWidth = 1; x.beginPath(); x.ellipse(cx, cy, 10, 5, 0, 0, 7); x.stroke();
}

function wreck(x, f = 1) {
  x.fillStyle = PAL.shadow; x.beginPath(); x.ellipse(12, 18, 9, 4, 0, 0, 7); x.fill();
  box(x, f, 0.55, 0.34, 3, 12, 18, { body: '#4a4036', dark: '#2e2820', light: '#5c5044' });
  px(x, '#ff8a2a', 11, 12, 2, 1); px(x, 'rgba(60,55,50,0.7)', 9, 6, 4, 5);
}
