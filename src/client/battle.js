// The tactical battle screen: an isometric pixel-art field that opens over the campaign map while a battle is fought.
// Rules live in /shared/battle.js; the host decides every result and this screen only shows and animates them.

import { CELL, reach, shotOdds, rangeOf, cellKey, dist } from '/shared/battle.js';
import { WEAPONS } from '/shared/weapons.js';
import { art, loadArt, hasArt, teamRing, RES, TILE_W, TILE_H, SPRITE } from './battle-art.js';
import * as sound from './audio.js';

// Art canvases are RES times finer than the field's coordinates; draw them at their logical size.
const blit = (x, a, dx, dy) => x.drawImage(a, dx, dy, a.lw, a.lh);
const K = 3; // canvas pixels per field unit: the field is drawn at high resolution and smoothed, not as chunky pixels

const $ = (id) => document.getElementById(id);
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
const SIDE = { axis: 'Axis', cw: 'Commonwealth' };
const KIND = { tank: 'Tanks', inf: 'Infantry', gun: 'Artillery', at: 'Anti-tank guns' };
const ORDER_HELP = {
  move: 'Move at full speed. Tanks burn 1 fuel.',
  advance: 'Move half speed, then fire at the best target at −1.',
  fire: 'Fire at a spotted enemy in range. 1 ammo.',
  assault: 'Close in (half a move) and fight hand to hand. 1 ammo.',
  rally: 'Roll a die per pin; 4+ removes it.',
  dig: 'Dig in: better saves until it moves.',
};

let st = null; // { view, send, mySide, canAct }
let sel = null, mode = 'move', hover = null, dismissed = null;
let lastSeq = new Map(); // battle title -> last event seq animated
let queue = [], playing = null, fx = [];
let animate = true;
let started = false;
const W = 640, H = 352, OX = 256, OY = 32;

const toScreen = (x, y) => [(x - y) * (TILE_W / 2) + OX, (x + y) * (TILE_H / 2) + OY];
function toCell(px, py) {
  const a = (px - OX) / (TILE_W / 2), b = (py - OY) / (TILE_H / 2);
  return [Math.round((a + b) / 2), Math.round((b - a) / 2)];
}

function setup() {
  if (started) return;
  started = true;
  const c = $('battleCanvas');
  c.width = W * K; c.height = H * K;
  loadArt('art/', () => draw());
  c.addEventListener('mousemove', (e) => { hover = cellFromEvent(e); draw(); renderHover(); });
  c.addEventListener('mouseleave', () => { hover = null; draw(); });
  c.addEventListener('click', (e) => clickCell(cellFromEvent(e)));
  c.addEventListener('contextmenu', (e) => { e.preventDefault(); sel = null; renderPanel(); draw(); });
  window.addEventListener('keydown', (e) => {
    if ($('battle').classList.contains('hidden') || e.target.tagName === 'INPUT') return;
    const k = { m: 'move', a: 'advance', f: 'fire', s: 'assault', r: 'rally', d: 'dig' }[e.key.toLowerCase()];
    if (k) { pickMode(k); e.preventDefault(); }
    if (e.key === 'Escape') { sel = null; renderPanel(); draw(); }
  });
  const loop = () => { tick(); requestAnimationFrame(loop); };
  requestAnimationFrame(loop);
}

function cellFromEvent(e) {
  const c = $('battleCanvas'), r = c.getBoundingClientRect();
  // The canvas keeps its aspect ratio inside its box (object-fit: contain).
  const scale = Math.min(r.width / W, r.height / H);
  const ox = (r.width - W * scale) / 2, oy = (r.height - H * scale) / 2;
  const [x, y] = toCell((e.clientX - r.left - ox) / scale, (e.clientY - r.top - oy) / scale);
  const v = st?.view;
  return v && x >= 0 && y >= 0 && x < v.w && y < v.h ? [x, y] : null;
}

// ---------- Public entry ----------

// Called on every state update. Shows the live battle, or the result of the last one until the player closes it.
export function renderBattle(game, { send, mySide, canAct }) {
  const live = game.battle;
  const done = !live && game.lastBattle && dismissed !== `${game.lastBattle.title}#${game.lastBattle.seq}` ? game.lastBattle : null;
  const view = live || done;
  $('battle').classList.toggle('hidden', !view);
  sound.setScene(view ? 'battle' : 'map');
  if (!view) { st = null; return; }
  setup();
  const fresh = !st || st.view.title !== view.title;
  st = { view, send, mySide, canAct, done: !!done };
  if (fresh) { sel = null; mode = 'move'; queue = []; playing = null; fx = []; if (!lastSeq.has(view.title)) lastSeq.set(view.title, Math.max(0, view.seq - (live ? 0 : 0))); }
  // Queue events we haven't shown yet.
  const seen = lastSeq.get(view.title) ?? 0;
  for (const e of view.events) if (e.seq > seen) queue.push(e);
  lastSeq.set(view.title, view.seq);
  if (!animate) queue = [];
  if (sel && !view.squads.some((s) => s.id === sel && s.own && !s.done && s.status !== 'destroyed')) sel = null;
  renderPanel();
  draw();
}

// ---------- Input ----------

const squadAt = (p) => p && st.view.squads.find((s) => s.pos && s.pos[0] === p[0] && s.pos[1] === p[1] && s.status !== 'destroyed' && s.status !== 'fled');
const mySquad = () => st.view.squads.find((s) => s.id === sel);
const myTurn = () => st && !st.done && st.view.mine && st.canAct;

// A stand-in for the battle state, built from what this side can see, so the shared helpers can preview moves and shots.
function pseudo() {
  const v = st.view;
  return { grid: v.grid, round: v.round, squads: v.squads.map((s) => ({ revealed: -1, ...s })) };
}

function pickMode(m) {
  mode = m;
  const s = mySquad();
  if (s && (m === 'rally' || m === 'dig') && myTurn()) order({ squadId: s.id, kind: m });
  renderPanel(); draw();
}

function order(o) {
  st.send({ type: 'action', action: 'battle', order: o });
  sel = null;
}

function clickCell(p) {
  if (!st || !p) return;
  const v = st.view;
  const here = squadAt(p);
  if (v.phase === 'deploy') {
    if (!myTurn()) return;
    const inZone = v.zone && p[1] >= v.zone[0] && p[1] <= v.zone[1];
    if (sel && inZone && !(here && here.id === sel)) { st.send({ type: 'action', action: 'battle', order: { kind: 'place', squadId: sel, to: p } }); sel = null; return; }
    if (here && here.own) { sel = here.id; renderPanel(); draw(); }
    return;
  }
  if (here && here.own) {
    if (!here.done && myTurn()) { sel = here.id; if (mode === 'rally' || mode === 'dig') mode = 'move'; }
    renderPanel(); draw(); return;
  }
  const s = mySquad();
  if (!s || !myTurn()) return;
  if (here && !here.own) {
    order({ squadId: s.id, kind: mode === 'assault' ? 'assault' : 'fire', targetId: here.id });
    return;
  }
  if (mode === 'move' || mode === 'advance') {
    const b = pseudo();
    const me = b.squads.find((x) => x.id === s.id);
    const r = reach(b, me, budget(s, mode)).get(cellKey(...p));
    if (r) order({ squadId: s.id, kind: mode, to: p });
  }
  void v;
}

const SPEED = { tank: 6, inf: 3, gun: 2, at: 2 };
const budget = (s, m) => (m === 'advance' ? Math.ceil(SPEED[s.kind] / 2) : SPEED[s.kind]);

// ---------- Panel ----------

function renderPanel() {
  if (!st) return;
  const v = st.view;
  const el = $('battlePanel');
  const mine = v.squads.filter((s) => s.own);
  const held = (who) => v.objectives.filter((o) => o.holder === who).length;
  const myRole = v.myRole;
  let html = `<h3>${esc(v.title)}</h3>
    <p class="muted">${SIDE[v.attSide]} attacking, ${SIDE[v.defSide]} defending.</p>
    <div class="bt-round">${v.phase === 'deploy' ? '<b>Deployment</b>' : `Round <b>${Math.min(v.round, v.rounds)}</b> of ${v.rounds}`} · Objectives: attacker <b>${held('att')}</b>, defender <b>${held('def')}</b></div>`;
  if (v.phase === 'deploy') {
    const who = v.active === v.defSide ? 'defender' : 'attacker';
    if (!myRole) html += '<p class="note">The armies are deploying.</p>';
    else if (!v.mine) html += `<p class="note">The ${SIDE[v.active]} (${who}) is deploying. ${v.active === v.defSide ? 'You set up next.' : ''}</p>`;
    else if (!st.canAct) html += '<p class="note">Your Front-line Commander is placing your squads.</p>';
    else html += `<p class="note bt-go">Deployment: click one of your squads, then a cell in your shaded zone. Click another of your squads to swap them. Your squads start where the computer put them.</p>
      ${sel ? `<p>Moving <b>${esc(mySquad()?.w || '')}</b>: click where it should start.</p>` : ''}
      <button class="primary" id="btReady">Ready: start the battle${v.active === v.defSide ? ' (the attacker sets up next)' : ''}</button>`;
  } else if (st.done) {
    html += `<div class="bt-result ${v.winner === st.mySide ? 'win' : 'loss'}">${v.winner ? `${SIDE[v.winner]} victory` : 'Battle over'}</div>
      <p class="help">Losses, ammunition and fuel used have been written back to the campaign map. See the Log tab for the full report.</p>
      <button class="primary" id="btClose">Back to the map</button>`;
  } else if (!myRole) {
    html += '<p class="note">You are watching this battle.</p>';
  } else if (!v.mine) {
    html += `<p class="note">Waiting for the ${SIDE[v.active]} to give an order.</p>`;
  } else if (!st.canAct) {
    html += '<p class="note">Your Front-line Commander gives the orders. Advise them in staff chat.</p>';
  } else {
    const s = mySquad();
    html += `<p class="note bt-go">Your activation. Click one of your squads, then an order.</p>`;
    if (s) {
      const w = WEAPONS[s.w];
      html += `<div class="bt-card">
        <b>${esc(s.unitName)}</b><br>${esc(s.w)} · ${KIND[s.kind]}<br>
        Strength ${s.toe}/${s.toe0} · Pins ${s.pins} · ${s.status}${s.dug ? ' · dug in' : ''}<br>
        Ammo ${s.ammo}${s.fuel != null ? ` · Fuel ${s.fuel}` : ''} · Range ${rangeOf(s)}${w?.ap ? ` · Armour ${w.ap}` : ''}
      </div>
      <div class="bt-orders">${['move', 'advance', 'fire', 'assault', 'rally', 'dig'].map((m) => `<button data-mode="${m}" class="${mode === m ? 'sel' : ''}" title="${ORDER_HELP[m]}">${{ move: 'Move (M)', advance: 'Advance (A)', fire: 'Fire (F)', assault: 'Assault (S)', rally: 'Rally (R)', dig: 'Dig in (D)' }[m]}</button>`).join('')}</div>
      <p class="help">${ORDER_HELP[mode]}</p>`;
    }
    html += `<button id="btPass" title="Your remaining squads hold this round">Hold the rest this round</button>`;
    html += `<div class="bt-list">${mine.filter((x) => x.status !== 'destroyed' && x.status !== 'fled').map((x) => `<button data-sq="${x.id}" class="${x.id === sel ? 'sel' : ''}" ${x.done || x.status === 'routed' ? 'disabled' : ''}>${x.done ? '✓ ' : ''}${esc(x.w)} <span class="muted">${x.toe}/${x.toe0}${x.status !== 'ok' ? ` ${x.status}` : ''}</span></button>`).join('')}</div>`;
  }
  html += `<label class="check"><input type="checkbox" id="btAnim" ${animate ? 'checked' : ''}> Watch it play out (animate moves and fire)</label>`;
  html += `<div id="btHover" class="bt-hover"></div>`;
  html += `<div class="bt-log">${v.log.slice().reverse().map((l) => `<div><span class="muted">R${l.round}</span> ${esc(l.text)}</div>`).join('')}</div>`;
  el.innerHTML = html;
  el.querySelectorAll('[data-mode]').forEach((b) => (b.onclick = () => pickMode(b.dataset.mode)));
  el.querySelectorAll('[data-sq]').forEach((b) => (b.onclick = () => { sel = b.dataset.sq; renderPanel(); draw(); }));
  $('btPass')?.addEventListener('click', () => order({ kind: 'pass' }));
  $('btReady')?.addEventListener('click', () => { sound.sfx('ready'); order({ kind: 'ready' }); });
  $('btClose')?.addEventListener('click', () => { dismissed = `${v.title}#${v.seq}`; $('battle').classList.add('hidden'); st = null; sound.setScene('map'); });
  $('btAnim')?.addEventListener('change', (e) => { animate = e.target.checked; });
  renderHover();
}

function renderHover() {
  const el = $('btHover');
  if (!el || !st) return;
  if (!hover) { el.innerHTML = ''; return; }
  const v = st.view;
  const c = CELL[v.grid[hover[1]][hover[0]]];
  let t = `<b>${c.label}</b>${c.cover ? ` · cover saves ${c.cover}+` : ''}${c.hullDown ? ' · tanks hull-down' : ''}${c.blocks ? ' · blocks sight' : ''}${c.mines ? ' · mines' : ''}`;
  const there = squadAt(hover);
  if (there) t += `<br>${esc(there.unitName)}: ${esc(there.w)}, ${there.toe}/${there.toe0}${there.status !== 'ok' ? `, ${there.status}` : ''}${there.pins ? `, ${there.pins} pins` : ''}`;
  const s = mySquad();
  if (s && there && !there.own) {
    const b = pseudo();
    const o = shotOdds(b, b.squads.find((x) => x.id === s.id), b.squads.find((x) => x.id === there.id));
    t += o ? `<br>Shot: ${o.dice} dice, hit on ${o.need}+${o.save ? `, saves on ${o.save}+` : ''}${o.note.length ? ` (${o.note.join(', ')})` : ''}` : '<br>No shot from here.';
  }
  el.innerHTML = t;
}

// ---------- Sound ----------

// The gun report as a shot starts; the hit or miss sounds when it lands (in tick).
function soundFor(e) {
  const q = st.view.squads.find((x) => x.id === e.id);
  const kind = e.weapon || q?.kind;
  if (e.kind === 'fire') {
    sound.sfx({ inf: 'mg', tank: 'cannon', at: 'antitank', gun: e.indirect ? 'howitzer' : 'cannon' }[kind] || 'rifle');
    if (e.indirect) sound.sfx('whistle', 0.15);
  } else if (e.kind === 'assault') { sound.sfx('mg'); sound.sfx('rifle', 0.2); sound.sfx('mg', 0.35); }
  else if (e.kind === 'move') {
    const ms = Math.max(1, e.path.length - 1) * stepMs(e);
    if (kind === 'tank') sound.engine(ms, true);
    else if (kind === 'gun' || kind === 'at') { sound.engine(ms, false); }
    else sound.footsteps(ms);
  }
}

// ---------- Drawing ----------

function tick() {
  if (!st) return;
  const now = performance.now();
  if (!playing && queue.length) { playing = { e: queue.shift(), t0: now }; soundFor(playing.e); }
  if (playing) {
    const e = playing.e, el = now - playing.t0;
    const dur = e.kind === 'move' ? Math.max(1, e.path.length - 1) * stepMs(e) : e.kind === 'fire' || e.kind === 'assault' ? 520 : 250;
    if (el >= dur) {
      // A hit that does damage explodes; a miss or a saved hit kicks up sand.
      if ((e.kind === 'fire' || e.kind === 'assault') && e.to) sound.sfx(e.dmg ? 'explosion' : 'thud');
      if (e.kind === 'boom') sound.sfx('explosion');
      if ((e.kind === 'fire' || e.kind === 'assault') && e.to) fx.push({ kind: e.dmg ? 'fx-explosion' : 'fx-dust', at: e.to, t0: now, frames: e.dmg ? 6 : 4, ms: e.dmg ? 110 : 90 });
      if (e.kind === 'boom') fx.push({ kind: 'fx-explosion', at: e.at, t0: now, frames: 6, ms: 110 });
      playing = null;
    }
  }
  // Vehicles throw up dust behind them as they drive.
  if (playing?.e.kind === 'move' && !playing.e.rout) {
    const e = playing.e, q = st.view.squads.find((x) => x.id === e.id);
    const step = Math.floor((now - playing.t0) / stepMs(e));
    if (q && q.kind !== 'inf' && step > (playing.dust ?? -1) && step < e.path.length - 1) {
      playing.dust = step;
      fx.push({ kind: 'fx-dust', at: e.path[step], t0: now, frames: 4, ms: 140, small: true });
    }
  }
  fx = fx.filter((f) => now - f.t0 < f.frames * (f.ms || 80));
  if (playing || fx.length || (now - (tick.last || 0) > 400 && st.view.grid.some((r) => r.includes('water')))) { tick.last = now; draw(); }
}

// Where to draw a squad right now: along its path if it is moving, or where its next queued move starts.
// Time per cell when a squad moves: men walk, guns are manhandled, tanks drive; a rout is a run.
const KIND_OF = (id) => st?.view.squads.find((q) => q.id === id)?.kind;
export const stepMs = (e) => (e.rout ? 150 : { inf: 300, gun: 280, at: 260, tank: 170 }[KIND_OF(e.id)] || 200);
const FACE = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]];
const faceOf = (a, b) => FACE.findIndex(([dx, dy]) => dx === Math.sign(b[0] - a[0]) && dy === Math.sign(b[1] - a[1]));

// Where and how to draw a squad right now: along its path if it is moving (turned to face each step, with a walking bob or
// an engine's rock), or where its next queued move starts.
function drawPos(s) {
  if (playing?.e.kind === 'move' && playing.e.id === s.id) {
    const e = playing.e, p = e.path, el = performance.now() - playing.t0, t = el / stepMs(e);
    const i = Math.min(p.length - 1, Math.floor(t)), j = Math.min(p.length - 1, i + 1), f = Math.min(1, t - i);
    const face = i < p.length - 1 ? faceOf(p[i], p[j]) : -1;
    const moving = i < p.length - 1;
    const bob = !moving ? 0 : s.kind === 'inf' ? -Math.abs(Math.sin(el / 95)) * 1.4 : s.kind === 'tank' ? Math.sin(el / 45) * 0.35 : -Math.abs(Math.sin(el / 140)) * 0.6;
    const pos = [p[i][0] + (p[j][0] - p[i][0]) * f, p[i][1] + (p[j][1] - p[i][1]) * f];
    pos.anim = { facing: face >= 0 ? face : null, bob, step: Math.floor(el / 190) % 2 };
    return pos;
  }
  const pending = queue.find((e) => e.kind === 'move' && e.id === s.id);
  if (pending) { const p0 = [...pending.path[0]]; const f0 = pending.path[1] ? faceOf(pending.path[0], pending.path[1]) : -1; p0.anim = { facing: null, bob: 0, prevFacing: f0 }; return p0; }
  return s.pos;
}

function draw() {
  if (!st) return;
  const v = st.view;
  const c = $('battleCanvas');
  const x = c.getContext('2d');
  x.setTransform(K, 0, 0, K, 0, 0);
  x.imageSmoothingEnabled = true;
  x.imageSmoothingQuality = 'high';
  x.fillStyle = '#20180f'; x.fillRect(0, 0, W, H);
  // A sand-coloured board under the tiles hides hairline seams between them.
  x.fillStyle = '#c89c62'; x.beginPath();
  [[-0.5, -0.5], [v.w - 0.5, -0.5], [v.w - 0.5, v.h - 0.5], [-0.5, v.h - 0.5]].forEach(([a, b], i) => { const [px, py] = toScreen(a, b); i ? x.lineTo(px, py) : x.moveTo(px, py); });
  x.closePath(); x.fill();
  // Ground, back to front.
  for (let s = 0; s < v.w + v.h - 1; s++) for (let gx = 0; gx < v.w; gx++) {
    const gy = s - gx;
    if (gy < 0 || gy >= v.h) continue;
    const [sx, sy] = toScreen(gx, gy);
    const t = v.grid[gy][gx];
    blit(x, art(tileName(v, gx, gy), t === 'water' ? Math.floor(performance.now() / 400 + gx + gy) % 4 : 0), sx - 16, sy - 24);
  }
  // Deployment zone.
  if (v.phase === 'deploy' && myTurn() && v.zone) {
    for (let gy = v.zone[0]; gy <= v.zone[1]; gy++) for (let gx = 0; gx < v.w; gx++) if (!CELL[v.grid[gy][gx]].impassable && !CELL[v.grid[gy][gx]].mines) outline(x, [gx, gy], 'rgba(255,240,170,0.35)', 'rgba(255,240,170,0.12)');
  }
  // Movement and range overlays for the selected squad.
  const s = mySquad();
  if (s && myTurn() && v.phase !== 'deploy') {
    const b = pseudo();
    const me = b.squads.find((q) => q.id === s.id);
    if (mode === 'move' || mode === 'advance') for (const k of reach(b, me, budget(s, mode)).keys()) outline(x, k.split(',').map(Number), 'rgba(255,240,170,0.75)', 'rgba(255,240,170,0.18)');
    if (mode === 'fire' || mode === 'assault') {
      for (const t of b.squads.filter((q) => !q.own)) {
        const ok = mode === 'fire' ? shotOdds(b, me, t) : dist(me.pos, t.pos) <= Math.ceil(SPEED[s.kind] / 2) + 1;
        if (ok) outline(x, t.pos, '#ff5a3c', 'rgba(255,90,60,0.25)');
      }
    }
  }
  if (hover) outline(x, hover, '#ffffff', null);
  // Objectives and units, sorted for depth.
  const things = [
    ...propsFor(v).map((p) => ({ depth: p.cell[0] + p.cell[1] - 0.2, draw: () => { const [sx, sy] = toScreen(...p.cell); const a = art(p.name, p.f); blit(x, a, Math.round(sx + p.dx - a.lw / 2), Math.round(sy + p.dy - a.lh)); } })),
    ...v.objectives.map((o) => ({ depth: o.pos[0] + o.pos[1] - 0.1, draw: () => { const [sx, sy] = toScreen(...o.pos); const who = o.holder === 'att' ? v.attSide : o.holder === 'def' ? v.defSide : 'none'; blit(x, art(`obj-flag-${who}`), sx - 3, sy - 22); } })),
    ...v.squads.filter((q) => q.status !== 'fled').map((q) => {
      const p = drawPos(q);
      return { depth: p[0] + p[1], draw: () => drawSquad(x, q, p) };
    }),
  ];
  things.sort((a, b) => a.depth - b.depth).forEach((t) => t.draw());
  // Shots in flight.
  if (playing && (playing.e.kind === 'fire' || playing.e.kind === 'assault') && playing.e.to) {
    const e = playing.e, f = Math.min(1, (performance.now() - playing.t0) / 420);
    const [tx, ty] = toScreen(...e.to);
    if (e.from) {
      const [fx0, fy0] = toScreen(...e.from);
      if (f < 0.3 && !e.indirect) {
        // The flash points along the line of fire, its base at the gun's mouth.
        const a = art('fx-muzzle', Math.min(2, Math.floor(f * 10)));
        x.save(); x.translate(fx0, fy0 - 9); x.rotate(Math.atan2(ty - fy0, tx - fx0)); x.drawImage(a, 2, -a.lh / 2, a.lw, a.lh); x.restore();
      } else if (f < 0.3) blit(x, art('fx-explosion', 0), fx0 - 12, fy0 - 22); // a gun firing indirect: a flash on the spot
      const lift = e.indirect ? Math.sin(f * Math.PI) * 60 : 0;
      const px = fx0 + (tx - fx0) * f, py = fy0 - 8 + (ty - fy0) * f - lift;
      x.fillStyle = e.indirect ? '#2a2016' : '#fff2a0';
      x.fillRect(Math.round(px), Math.round(py), 2, 2);
      if (!e.indirect) { x.strokeStyle = 'rgba(255,230,140,0.5)'; x.beginPath(); x.moveTo(fx0, fy0 - 8); x.lineTo(px, py); x.stroke(); }
    }
  }
  for (const f of fx) {
    const [sx, sy] = toScreen(...f.at), fr = Math.min(f.frames - 1, Math.floor((performance.now() - f.t0) / (f.ms || 80)));
    const a = art(f.kind, fr), k = f.small ? 0.6 : 1;
    x.drawImage(a, sx - (a.lw * k) / 2, sy - a.lh * k + 4, a.lw * k, a.lh * k);
  }
}

// Which tile picture a cell uses: its terrain, or (when that art exists) a variant chosen by position, the same for every player.
const VARIANTS = { rough: ['rough', 'rough', 'rocks', 'rockpile'], scrub: ['scrub', 'bush', 'bush', 'bushlarge'], mines: ['mines', 'wire', 'wire', 'tanktrap'] };
function tileName(v, gx, gy) {
  const t = v.grid[gy][gx];
  const r = ((gx * 7919 + gy * 104729) >>> 0) % 997 / 997;
  if (t === 'sand' && r < 0.45 && ['water'].some((w) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => v.grid[gy + b]?.[gx + a] === w)) && hasArt('tile-palm') && !hasArt('prop-palm')) return 'tile-palm';
  const opts = (VARIANTS[t] || [t]).filter((n) => n === t || hasArt(`tile-${n}`));
  return `tile-${opts[Math.floor(r * opts.length)]}`;
}

// Scenery dressing, decided by each cell's terrain and position so every player sees the same field.
const propCache = new Map();
function propsFor(v) {
  const k = v.grid.map((r) => r.join('')).join('|') + hasArt('tile-wire') + hasArt('tile-palm') + hasArt('prop-bush');
  if (propCache.has(k)) return propCache.get(k);
  const out = [];
  const h = (a, b, n) => { let z = (a * 73856093) ^ (b * 19349663) ^ (n * 83492791); z = Math.imul(z ^ (z >>> 13), 0x5bd1e995); return ((z ^ (z >>> 15)) >>> 0) / 4294967296; };
  const near = (gx, gy, t) => [[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => v.grid[gy + b]?.[gx + a] === t);
  for (let gy = 0; gy < v.h; gy++) for (let gx = 0; gx < v.w; gx++) {
    const t = v.grid[gy][gx], r = h(gx, gy, 1), dx = Math.round((h(gx, gy, 2) - 0.5) * 12), dy = Math.round((h(gx, gy, 3) - 0.5) * 6);
    const add = (name, frames = 1) => out.push({ cell: [gx, gy], name, f: Math.floor(h(gx, gy, 4) * frames), dx, dy });
    // Scrub, rocks and ruins are in the tile art itself; props add a little extra on top.
    const realTiles = hasArt('tile-wire'), realProps = hasArt('prop-bush');
    if (realProps) {
      // Scattered scenery from the props sheet; ruins, rocks and bushes sit on top of the matching ground.
      if (t === 'sand' && near(gx, gy, 'water') && r < 0.5) add('prop-palm', 2);
      else if (t === 'sand' && r < 0.08) add('prop-bush', 3);
      else if (t === 'sand' && r > 0.95) add('prop-rock', 3);
      else if (t === 'scrub' && r < 0.45) add('prop-bush', 3);
      else if (t === 'rough' && r < 0.22) add('prop-boulders', 2);
      else if (t === 'rough' && r > 0.75) add('prop-rock', 3);
      else if (t === 'ruins' && r < 0.4) add('prop-ruin', 2);
      else if (t === 'dune' && r < 0.05) add('prop-bush', 3);
      else if (t === 'mines' && r < 0.4) add(r < 0.25 ? 'prop-wire' : 'prop-tanktrap');
      continue;
    }
    if (t === 'rough' && r < 0.2 && !realTiles) add('prop-boulders', 2);
    else if (t === 'mines' && !realTiles) add(r < 0.5 ? 'prop-wire' : 'prop-tanktrap');
    else if (t === 'sand' && near(gx, gy, 'water') && r < 0.5 && !hasArt('tile-palm')) add('prop-palm', 2);
    else if (t === 'sand' && r < 0.08 && !realTiles) add('prop-bush', 3);
    else if (t === 'sand' && r > 0.95 && !realTiles) add('prop-rock', 3);
  }
  // A fortified field (one with minefields) gets sandbag walls in front of each objective.
  if (v.grid.some((row) => row.includes('mines'))) {
    for (const o of v.objectives) {
      const [ox, oy] = o.pos;
      if (oy + 1 < v.h && v.grid[oy + 1][ox] !== 'water') out.push({ cell: [ox, oy + 1], name: 'prop-sandbags', f: 0, dx: 0, dy: 2 });
    }
  }
  propCache.set(k, out);
  return out;
}

function drawSquad(x, q, p) {
  const [sx, sy0] = toScreen(...p);
  const sy = sy0 + (p.anim?.bob || 0);
  const facing = p.anim?.facing ?? q.facing ?? 0;
  const rx = sx, ry = sy; // no rounding: the field is drawn smooth, and the bob is a fraction of a unit
  if (q.status === 'destroyed') { blit(x, art('unit-wreck', q.facing ?? 0), rx - 12, ry - 18); return; }
  if (q.id === sel) { outline(x, q.pos, '#ffe066', null); }
  if (q.dug) blit(x, art('prop-sandbags'), rx - 11, ry - 7);
  teamRing(x, rx, sy0, q.side); // the ring stays on the ground while the unit bobs
  blit(x, art(`unit-${q.kind}-${q.side}`, facing), rx - SPRITE / 2, ry - 18);
  // Strength bar, pins and status above the sprite.
  const frac = q.toe / Math.max(1, q.toe0);
  x.fillStyle = '#1a120a'; x.fillRect(rx - 7, ry - 21, 14, 3);
  x.fillStyle = frac > 0.6 ? '#7ccf5a' : frac > 0.3 ? '#e8c040' : '#e05a3a'; x.fillRect(rx - 6, ry - 20, Math.max(1, Math.round(12 * frac)), 1);
  for (let i = 0; i < Math.min(q.pins, 4); i++) blit(x, art('icon-pin'), rx - 7 + i * 4, ry - 27);
  if (q.status === 'routed') blit(x, art('icon-rout'), rx + 6, ry - 28);
  if (q.status === 'suppressed') { x.fillStyle = '#ffd040'; x.fillRect(rx + 8, ry - 27, 2, 4); x.fillRect(rx + 8, ry - 22, 2, 1); }
  if (q.own && q.done) { x.fillStyle = 'rgba(20,14,8,0.55)'; x.fillRect(rx + 6, ry - 18, 5, 5); x.fillStyle = '#c8c0a8'; x.fillRect(rx + 7, ry - 16, 3, 1); }
}

function outline(x, p, stroke, fill) {
  const [sx, sy] = toScreen(...p);
  x.beginPath();
  x.moveTo(sx, sy - 8); x.lineTo(sx + 16, sy); x.lineTo(sx, sy + 8); x.lineTo(sx - 16, sy); x.closePath();
  if (fill) { x.fillStyle = fill; x.fill(); }
  if (stroke) { x.strokeStyle = stroke; x.lineWidth = 1; x.stroke(); }
}
