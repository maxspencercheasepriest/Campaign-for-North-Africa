// Tactical battle layer: an optional, zoomed-in, turn-based fight for one campaign combat.
// Either commander can call "Fight it" instead of letting the combat tables resolve the attack. The hex opens into a
// 24 x 16 square grid, units come in with their real weapon ratings, ammunition and fuel, and the result is written back
// to the campaign map. See docs/BATTLES.md for the rules in plain English.
//
// This module is pure: no server state, no DOM. Randomness comes from the `d6` function passed in, so the host stays
// authoritative and games replay from their seed. Shared with the client for terrain and range helpers.

import { WEAPONS } from './weapons.js';

export const BATTLE_W = 24;
export const BATTLE_H = 16;
export const BATTLE_ROUNDS = 6;
export const BATTLES_PER_TURN = 2; // live battles each side may call per Game-Turn
export const MAX_SQUADS = 14; // per side, so big formations stay playable

// Cell terrain. cost = movement points to enter (vehicles / foot), cover = armour-less save on a d6 (0 = none),
// blocks = blocks line of sight when it lies between shooter and target.
export const CELL = {
  sand: { label: 'Open sand', veh: 1, foot: 1, cover: 0 },
  scrub: { label: 'Camel scrub', veh: 1, foot: 1, cover: 6 },
  rough: { label: 'Rocky ground', veh: 2, foot: 1, cover: 5 },
  ridge: { label: 'Ridge', veh: 2, foot: 1, cover: 5, blocks: true, hullDown: true },
  wadi: { label: 'Wadi', veh: 2, foot: 1, cover: 5, hidden: true },
  town: { label: 'Buildings', veh: 2, foot: 1, cover: 4, blocks: true },
  marsh: { label: 'Salt marsh', veh: 3, foot: 2, cover: 0 },
  mines: { label: 'Minefield', veh: 1, foot: 1, cover: 0, mines: true },
  track: { label: 'Track', veh: 0.5, foot: 1, cover: 0 },
  dune: { label: 'Dunes', veh: 3, foot: 2, cover: 6, blocks: true, hullDown: true },
  ruins: { label: 'Ruins', veh: 2, foot: 1, cover: 4, blocks: true },
  water: { label: 'Sea', veh: 99, foot: 99, cover: 0, impassable: true },
};

// Squad kinds come from the weapon chart. AA guns stay out of the ground fight.
const SPEED = { tank: 6, inf: 3, gun: 2, at: 2 };
const RANGE = { tank: 8, inf: 4, gun: 10, at: 8 };
const SPOT = 6; // cells; 3 against a unit in cover that has not fired this round
const cap = (n) => Math.max(0, Math.min(10, n));

export const ORDERS = ['move', 'advance', 'fire', 'assault', 'rally', 'dig'];

// ---------- Small helpers ----------

export const cellKey = (x, y) => `${x},${y}`;
export const inBounds = (x, y) => x >= 0 && y >= 0 && x < BATTLE_W && y < BATTLE_H;
export const dist = (a, b) => Math.max(Math.abs(a[0] - b[0]), Math.abs(a[1] - b[1]));
const around = (x, y) => [[1, 0], [-1, 0], [0, 1], [0, -1], [1, 1], [1, -1], [-1, 1], [-1, -1]].map(([dx, dy]) => [x + dx, y + dy]).filter(([a, b]) => inBounds(a, b));
const cellAt = (b, p) => CELL[b.grid[p[1]][p[0]]];
const alive = (s) => s.status !== 'destroyed' && s.status !== 'fled';
const onBoard = (b, side) => b.squads.filter((s) => s.side === side && alive(s));
const other = (side) => (side === 'axis' ? 'cw' : 'axis');
const say = (b, t) => { b.log.push({ round: b.round, text: t }); if (b.log.length > 200) b.log.splice(0, b.log.length - 200); };
const event = (b, e) => { b.seq += 1; b.events.push({ seq: b.seq, round: b.round, ...e }); if (b.events.length > 40) b.events.splice(0, b.events.length - 40); };

// ---------- The field ----------

// Builds the grid from the campaign hex: its terrain, the hexside the attackers cross, and any fortification.
// The defender holds the top rows (y = 0) and the attacker comes in from the bottom edge.
export function makeField({ terrain = 'clear', crossing = null, fort = 0, coast = false, road = false }, d6) {
  const grid = Array.from({ length: BATTLE_H }, () => Array(BATTLE_W).fill('sand'));
  const r = (n) => Math.floor(((d6() - 1) * 6 + (d6() - 1)) / 36 * n); // 0..n-1
  const put = (x, y, t) => { if (inBounds(x, y)) grid[y][x] = t; };
  const blob = (t, n, x0, y0, x1, y1) => {
    for (let i = 0; i < n; i++) {
      let x = x0 + r(x1 - x0), y = y0 + r(y1 - y0);
      for (let k = 0; k < 3 + r(4); k++) { put(x, y, t); [x, y] = [x + r(3) - 1, y + r(3) - 1]; }
    }
  };
  // A line across the field, wandering a little: ridges and wadis.
  const line = (t, y, from = 0, to = BATTLE_W) => { for (let x = from; x < to; x++) { put(x, y, t); if (r(4) === 0) y = Math.max(1, Math.min(BATTLE_H - 2, y + (r(2) ? 1 : -1))); } };

  const base = { gravel: 'sand', clear: 'sand', heavyveg: 'scrub', saltmarsh: 'marsh', delta: 'scrub', desert: 'sand' }[terrain] || 'sand';
  for (const row of grid) row.fill(base);
  blob('scrub', 5, 0, 0, BATTLE_W, BATTLE_H);
  if (terrain === 'rough' || terrain === 'mountain') blob('rough', terrain === 'mountain' ? 14 : 9, 0, 0, BATTLE_W, BATTLE_H);
  else blob('rough', 3, 0, 0, BATTLE_W, BATTLE_H);
  if (terrain === 'mountain') { line('ridge', 3 + r(3)); line('ridge', 9 + r(3)); }
  // One low ridge somewhere is normal in the desert.
  if (r(3) > 0) line('ridge', 2 + r(BATTLE_H - 6), r(8), BATTLE_W - r(8));
  // The hexside the attack crosses becomes a feature between the two armies.
  if (crossing === 'ridge' || crossing === 'upSlope') line('ridge', 5 + r(2));
  if (crossing === 'upEscarpment' || crossing === 'downEscarpment') { line('ridge', 6); line('ridge', 7); }
  if (crossing === 'wadi' || crossing === 'minorRiver') line('wadi', 8 + r(2));
  if (r(2)) line('wadi', 4 + r(BATTLE_H - 8), r(6), BATTLE_W - r(6));
  if (terrain === 'desert') blob('dune', 10, 0, 0, BATTLE_W, BATTLE_H);
  if (terrain === 'majorcity' || fort >= 2) { blob('town', 6, 6, 1, 18, 5); blob('ruins', 3, 2, 5, 22, 10); }
  else if (r(4) === 0) blob('ruins', 1, 2, 3, 22, 12);
  // A road or track through the hex runs from the attacker's edge to the defender's.
  if (road) { let x = 6 + r(12); for (let y = BATTLE_H - 1; y >= 0; y--) { put(x, y, 'track'); if (r(3) === 0) { x = Math.max(1, Math.min(BATTLE_W - 2, x + (r(2) ? 1 : -1))); put(x, y, 'track'); } } }
  // On the coast, the sea takes one flank, edged with rocks.
  if (coast) {
    let w = 2 + r(2);
    for (let y = 0; y < BATTLE_H; y++) {
      for (let x = 0; x < w; x++) put(x, y, 'water');
      put(w, y, r(2) ? 'rough' : 'sand');
      if (r(3) === 0) w = Math.max(1, Math.min(4, w + (r(2) ? 1 : -1)));
    }
  }
  if (fort >= 1) for (let x = 3; x < BATTLE_W - 3; x++) if (r(3)) put(x, 7, 'mines');
  // Keep the deployment rows passable.
  for (const y of [0, BATTLE_H - 1]) for (let x = 0; x < BATTLE_W; x++) if (grid[y][x] === 'marsh') grid[y][x] = 'sand';

  // Three objectives in the defender's half, on the best ground in each third of the field.
  const score = (t) => (t === 'water' ? -99 : { town: 4, ruins: 4, ridge: 3, dune: 2, rough: 2, wadi: 1 }[t] || 0);
  const objectives = [0, 1, 2].map((i) => {
    let best = null;
    for (let y = 2; y <= 6; y++) for (let x = i * 8 + 1; x < i * 8 + 7; x++) {
      const s = score(grid[y][x]) * 10 + r(10);
      if (!best || s > best.s) best = { s, pos: [x, y] };
    }
    return { pos: best.pos, holder: 'def' };
  });
  return { grid, objectives };
}

// ---------- Forces ----------

// Turns campaign formations into squads. Each weapon element of each formation becomes one or more squads, sized so a side
// has at most MAX_SQUADS on the field. `supplyOf(u)` gives { ammo, fuel } tokens for each formation.
export function makeSquads(units, side, role, supplyOf) {
  const els = units.flatMap((u) => (u.elements || []).filter((e) => e.toe > 0 && WEAPONS[e.w] && WEAPONS[e.w].kind !== 'aa').map((e) => ({ u, e })));
  const total = els.reduce((n, x) => n + x.e.toe, 0);
  const per = Math.max(1, Math.ceil(total / MAX_SQUADS));
  const out = [];
  for (const { u, e } of els) {
    const w = WEAPONS[e.w];
    const n = Math.max(1, Math.round(e.toe / per));
    const sup = supplyOf(u);
    for (let i = 0; i < n; i++) {
      const toe = Math.floor(e.toe / n) + (i < e.toe % n ? 1 : 0);
      if (!toe) continue;
      out.push({
        id: `${side}${out.length + 1}`, side, role, unitId: u.id, unitName: u.name, w: e.w, kind: w.kind,
        toe, toe0: toe, pos: null, facing: role === 'att' ? 6 : 2, pins: 0, status: 'ok', dug: false, done: false,
        ammo: sup.ammo, ammo0: sup.ammo, fuel: w.kind === 'tank' ? sup.fuel : null, fuel0: w.kind === 'tank' ? sup.fuel : null,
        morale: (u.morale ?? 0) + Math.trunc((u.cohesion ?? 0) / 6), hit: false, revealed: -1,
      });
    }
  }
  return out;
}

// Automatic deployment: the defender spreads over the objectives and into cover, the attacker lines up on the bottom edge.
function deploy(b) {
  const taken = new Set();
  const free = (x, y) => inBounds(x, y) && !taken.has(cellKey(x, y)) && b.grid[y][x] !== 'mines' && b.grid[y][x] !== 'water';
  const place = (s, x, y) => { s.pos = [x, y]; taken.add(cellKey(x, y)); };
  const def = b.squads.filter((s) => s.role === 'def');
  const att = b.squads.filter((s) => s.role === 'att');
  // Defenders: infantry and guns on and around the objectives first, in the best cover; tanks behind them.
  const order = [...def.filter((s) => s.kind !== 'tank'), ...def.filter((s) => s.kind === 'tank')];
  order.forEach((s, i) => {
    const obj = b.objectives[i % 3].pos;
    let best = null;
    for (let y = 0; y <= 7; y++) for (let x = 0; x < BATTLE_W; x++) {
      if (!free(x, y)) continue;
      const c = CELL[b.grid[y][x]];
      const sc = -dist([x, y], obj) * 2 + (c.cover ? 7 - c.cover : 0) + (s.kind === 'gun' ? -Math.abs(y - 1) : 0) + (s.kind === 'tank' && c.hullDown ? 3 : 0);
      if (!best || sc > best.sc) best = { sc, x, y };
    }
    if (best) place(s, best.x, best.y);
  });
  // Attackers: tanks in front, then infantry, guns at the back, centred.
  const rows = { tank: BATTLE_H - 3, at: BATTLE_H - 2, inf: BATTLE_H - 2, gun: BATTLE_H - 1 };
  att.forEach((s, i) => {
    let y = rows[s.kind] ?? BATTLE_H - 2;
    let x = Math.floor(BATTLE_W / 2) + ((i % 2 ? 1 : -1) * Math.ceil(i / 2)) * 2;
    for (let tries = 0; !free(x, y) && tries < 200; tries++) { x = (x + 1) % BATTLE_W; if (tries % BATTLE_W === BATTLE_W - 1) y = Math.max(BATTLE_H - 4, y - 1); }
    place(s, x, y);
  });
}

/**
 * Starts a battle.
 * opts: { attackers, defenders (campaign units), attSide, field: { terrain, crossing, fort }, supplyOf(u), title, hex }
 */
export function createBattle(opts, d6) {
  const { grid, objectives } = makeField(opts.field || {}, d6);
  const defSide = other(opts.attSide);
  const b = {
    v: 1, title: opts.title || 'Battle', hex: opts.hex || null,
    attSide: opts.attSide, defSide, round: 0, active: null, first: null,
    grid, objectives,
    squads: [
      ...makeSquads(opts.attackers, opts.attSide, 'att', opts.supplyOf),
      ...makeSquads(opts.defenders, defSide, 'def', opts.supplyOf),
    ],
    start: {}, broken: null, over: false, winner: null, log: [], events: [], seq: 0,
  };
  for (const sd of [b.attSide, b.defSide]) b.start[sd] = b.squads.filter((s) => s.side === sd).reduce((n, s) => n + s.toe, 0);
  deploy(b);
  say(b, `${b.title}. The battle opens: ${b.squads.filter((s) => s.role === 'att').length} attacking squads against ${b.squads.filter((s) => s.role === 'def').length} defending.`);
  if (opts.deploy === false) { startRound(b, d6); return b; }
  // Deployment: the defender places its squads first, then the attacker. The automatic positions are the starting point.
  b.phase = 'deploy';
  b.active = b.defSide;
  say(b, `Deployment. The ${SIDE(b.defSide)} sets up first, in the top half of the field.`);
  return b;
}

// ---------- Line of sight and spotting ----------

export function lineOfSight(b, a, t) {
  const n = dist(a, t);
  const fromRidge = cellAt(b, a).hullDown, toRidge = cellAt(b, t).hullDown;
  for (let i = 1; i < n; i++) {
    const x = Math.round(a[0] + (t[0] - a[0]) * i / n), y = Math.round(a[1] + (t[1] - a[1]) * i / n);
    const c = CELL[b.grid[y][x]];
    if (c.blocks && !(c.hullDown && (fromRidge || toRidge))) return false;
  }
  return true;
}

// Can `side` see squad `s`?
export function spotted(b, side, s) {
  if (s.side === side) return true;
  if (!alive(s)) return false;
  const c = cellAt(b, s.pos);
  const range = s.revealed === b.round ? SPOT + 2 : c.cover && (c.hidden || s.dug || c.cover <= 5) ? 3 : SPOT;
  return onBoard(b, side).some((o) => dist(o.pos, s.pos) <= range && lineOfSight(b, o.pos, s.pos));
}

// ---------- Movement ----------

const occupied = (b, p, except) => b.squads.some((s) => s !== except && alive(s) && s.pos[0] === p[0] && s.pos[1] === p[1]);

// Cells a squad can reach with `budget` movement points: Map key -> { cost, path }.
export function reach(b, s, budget = SPEED[s.kind]) {
  const foot = s.kind !== 'tank';
  const best = new Map([[cellKey(...s.pos), { cost: 0, path: [s.pos] }]]);
  const q = [s.pos];
  while (q.length) {
    const p = q.shift();
    const here = best.get(cellKey(...p));
    for (const n of around(...p)) {
      if (occupied(b, n, s)) continue;
      const c = cellAt(b, n);
      if (c.impassable) continue;
      const cost = here.cost + (foot ? c.foot : c.veh);
      if (cost > budget) continue;
      const k = cellKey(...n);
      if (best.has(k) && best.get(k).cost <= cost) continue;
      best.set(k, { cost, path: [...here.path, n] });
      q.push(n);
    }
  }
  best.delete(cellKey(...s.pos));
  return best;
}

const facingOf = (from, to) => {
  const dx = Math.sign(to[0] - from[0]), dy = Math.sign(to[1] - from[1]);
  return [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]].findIndex(([a, c]) => a === dx && c === dy);
};

function moveAlong(b, s, path, d6) {
  for (const p of path.slice(1)) {
    s.facing = facingOf(s.pos, p) >= 0 ? facingOf(s.pos, p) : s.facing;
    s.pos = p;
    if (cellAt(b, p).mines) {
      // Each minefield cell entered: a 4+ costs the squad a strength point and stops it there.
      const roll = d6();
      if (roll >= 4) {
        s.toe -= 1; s.pins += 1; s.hit = true;
        event(b, { kind: 'boom', side: s.side, id: s.id, at: p });
        say(b, `${label(s)} hits a mine (${roll}).`);
        if (s.toe <= 0) { s.status = 'destroyed'; say(b, `${label(s)} is destroyed.`); }
        return path.slice(0, path.indexOf(p) + 1);
      }
    }
  }
  s.dug = false;
  if (s.fuel != null) s.fuel = Math.max(0, s.fuel - 1);
  return path;
}

// ---------- Fire ----------

export const label = (s) => `${s.unitName} ${s.w}`;

export function rangeOf(s) { return RANGE[s.kind] ?? 4; }

// What a shot needs: dice, the number to hit, and the save the target gets. null if it can't fire at that target.
export function shotOdds(b, s, t, { moved = false } = {}) {
  if (!alive(t) || t.side === s.side) return null;
  const w = WEAPONS[s.w], tw = WEAPONS[t.w];
  const d = dist(s.pos, t.pos);
  const los = lineOfSight(b, s.pos, t.pos);
  const indirect = s.kind === 'gun' && (!los || d > rangeOf(s)) && d <= 16 && !moved;
  if (!indirect && (!los || d > rangeOf(s))) return null;
  if (!spotted(b, s.side, t)) return null;
  const armoured = (tw.ap || 0) > 0;
  const frac = s.toe;
  let dice, need = 4, save = 0, note = [];
  if (indirect) {
    dice = cap(Math.ceil((w.bar || 0) * frac / 6)); need = 5; note.push('indirect fire');
    if (armoured) { need = 6; note.push('against armour'); }
  } else if (armoured) {
    const arm = w.arm || w.paren?.arm || 0;
    if (arm > 0) dice = cap(Math.ceil(arm * frac / 3));
    else { dice = cap(Math.ceil(frac / 3)); need = 6; note.push('small arms against armour'); }
    save = Math.max(2, 7 - tw.ap); if (tw.ap <= 0) save = 0;
  } else {
    const he = s.kind === 'gun' ? Math.ceil((w.bar || 0) / 2) : (w.off || w.paren?.off || 0);
    dice = cap(Math.ceil(Math.max(1, he) * frac / 3));
    const c = cellAt(b, t.pos);
    save = c.cover || 0;
    if (t.dug) save = save ? Math.max(2, save - 1) : 6;
  }
  if (!dice) return null;
  if (moved) { need += 1; note.push('on the move'); }
  if (s.status === 'suppressed') { need += 1; note.push('suppressed'); }
  if (armoured && cellAt(b, t.pos).hullDown && !indirect) { need += 1; note.push('hull-down'); }
  if (!indirect && d > Math.ceil(rangeOf(s) / 2)) { need += 1; note.push('long range'); }
  return { dice, need: Math.min(6, need), save, indirect, note };
}

function resolveShot(b, s, t, d6, opts = {}) {
  const o = shotOdds(b, s, t, opts);
  if (!o) return null;
  s.ammo -= 1;
  s.revealed = b.round;
  s.facing = facingOf(s.pos, t.pos) >= 0 ? facingOf(s.pos, t.pos) : s.facing;
  const rolls = Array.from({ length: o.dice }, d6);
  const hits = rolls.filter((r) => r >= o.need).length;
  const saves = o.save ? Array.from({ length: hits }, d6).filter((r) => r >= o.save).length : 0;
  const dmg = Math.min(t.toe, hits - saves);
  t.toe -= dmg;
  if (hits) { t.pins += 1; t.hit = true; }
  event(b, { kind: 'fire', side: s.side, id: s.id, target: t.id, from: s.pos, to: t.pos, hits, dmg, indirect: o.indirect, weapon: s.kind });
  say(b, `${label(s)} fires at ${label(t)}${o.note.length ? ` (${o.note.join(', ')})` : ''}: ${o.dice} dice needing ${o.need}+ [${rolls.join(' ')}] = ${hits} hit${hits === 1 ? '' : 's'}${o.save ? `, ${saves} saved on ${o.save}+` : ''}. ${dmg ? `${dmg} strength lost.` : 'No damage.'}`);
  if (t.toe <= 0) { t.status = 'destroyed'; say(b, `${label(t)} is destroyed.`); }
  return { hits, dmg };
}

// ---------- Close assault ----------

function assault(b, s, t, d6) {
  const ws = WEAPONS[s.w], wt = WEAPONS[t.w];
  const tc = cellAt(b, t.pos);
  const aDice = cap(Math.ceil(Math.max(1, ws.off || 0) * s.toe / 3));
  const dDice = cap(Math.ceil(Math.max(0, wt.def || 0) * t.toe / 3) + (t.dug ? 1 : 0));
  const aNeed = Math.min(6, 4 + (tc.cover && tc.cover <= 5 ? 1 : 0) + (s.kind === 'tank' && (tc.cover && tc.cover <= 5) ? 1 : 0) + (s.status === 'suppressed' ? 1 : 0));
  const dNeed = Math.min(6, 4 + (t.status === 'suppressed' ? 1 : 0) + (t.kind === 'tank' ? 0 : 0));
  const aRolls = Array.from({ length: aDice }, d6), dRolls = Array.from({ length: dDice }, d6);
  const aHits = aRolls.filter((r) => r >= aNeed).length, dHits = dRolls.filter((r) => r >= dNeed).length;
  const tLoss = Math.min(t.toe, aHits), sLoss = Math.min(s.toe, dHits);
  t.toe -= tLoss; s.toe -= sLoss;
  if (aHits) { t.pins += 1; t.hit = true; }
  if (dHits) { s.pins += 1; s.hit = true; }
  s.ammo -= 1; t.ammo = Math.max(0, t.ammo - 1); s.revealed = b.round; t.revealed = b.round;
  say(b, `${label(s)} assaults ${label(t)}: attacker ${aDice} dice needing ${aNeed}+ [${aRolls.join(' ')}] = ${aHits}, defender ${dDice} dice needing ${dNeed}+ [${dRolls.join(' ')}] = ${dHits}.`);
  if (s.toe <= 0) { s.status = 'destroyed'; say(b, `${label(s)} is wiped out in the assault.`); }
  if (t.toe <= 0) { t.status = 'destroyed'; say(b, `${label(t)} is overrun.`); }
  let result = 'held';
  if (alive(t) && alive(s) && aHits > dHits) {
    // The loser falls back two cells towards its own edge, or loses another point if it can't.
    const back = fallBack(b, t, 2);
    if (back) { result = 'pushed'; say(b, `${label(t)} is thrown back.`); } else { t.toe -= 1; say(b, `${label(t)} has nowhere to go and loses another point.`); if (t.toe <= 0) t.status = 'destroyed'; }
  }
  if (!alive(t) || result === 'pushed') {
    const old = t.pos; if (!occupied(b, old, s)) { s.facing = facingOf(s.pos, old); s.pos = old; result = 'taken'; }
  }
  event(b, { kind: 'assault', side: s.side, id: s.id, target: t.id, from: s.pos, to: t.pos, hits: aHits, dmg: tLoss, back: dHits });
  return result;
}

function fallBack(b, s, n) {
  const homeY = s.role === 'def' ? 0 : BATTLE_H - 1;
  const step = Math.sign(homeY - s.pos[1]) || (s.role === 'def' ? -1 : 1);
  const path = [s.pos];
  let p = s.pos;
  for (let i = 0; i < n; i++) {
    const opts = around(...p).filter((c) => !occupied(b, c, s) && !cellAt(b, c).impassable && Math.sign(c[1] - p[1]) === step && !path.some((q) => q[0] === c[0] && q[1] === c[1]));
    if (!opts.length) break;
    opts.sort((a, c) => Math.abs(a[0] - p[0]) - Math.abs(c[0] - p[0]));
    p = opts[0]; path.push(p);
  }
  if (path.length === 1) {
    if (s.pos[1] === homeY) return 'off';
    return null;
  }
  s.pos = p;
  event(b, { kind: 'move', side: s.side, id: s.id, path, rout: true });
  return 'back';
}

// ---------- Rounds, activation and morale ----------

function canAct(s) { return alive(s) && !s.done && s.status !== 'routed'; }

function startRound(b, d6) {
  b.round += 1;
  for (const s of b.squads) { s.done = false; s.hit = false; }
  // Routed squads run first: three cells towards their own edge; off the edge, they are gone from the fight (not destroyed).
  for (const s of b.squads.filter((x) => alive(x) && x.status === 'routed')) {
    const r = fallBack(b, s, 3);
    if (r === 'off' || s.pos[1] === (s.role === 'def' ? 0 : BATTLE_H - 1)) { s.status = 'fled'; say(b, `${label(s)} streams off the field.`); event(b, { kind: 'flee', side: s.side, id: s.id }); }
    s.done = true;
  }
  const a = d6() + avgMorale(b, b.attSide), dfd = d6() + avgMorale(b, b.defSide);
  b.first = a > dfd ? b.attSide : a < dfd ? b.defSide : b.defSide;
  b.active = b.first;
  say(b, `Round ${b.round}. Initiative: ${b.attSide === 'axis' ? 'Axis' : 'Commonwealth'} ${a}, ${b.defSide === 'axis' ? 'Axis' : 'Commonwealth'} ${dfd}. ${b.first === 'axis' ? 'Axis' : 'Commonwealth'} moves first.`);
  if (!onBoard(b, b.active).some(canAct)) nextActive(b, d6);
}

function avgMorale(b, side) {
  const xs = onBoard(b, side);
  return xs.length ? Math.round(xs.reduce((n, s) => n + s.morale, 0) / xs.length) : 0;
}

function nextActive(b, d6) {
  if (b.over) return;
  const o = other(b.active);
  if (onBoard(b, o).some(canAct)) { b.active = o; return; }
  if (onBoard(b, b.active).some(canAct)) return;
  endRound(b, d6);
}

const SIDE = (s) => (s === 'axis' ? 'Axis' : 'Commonwealth');

function endRound(b, d6) {
  // Morale tests for every squad hit this round: 2d6 against 7 + morale, -1 per pin, +1 dug in.
  for (const s of b.squads.filter((x) => alive(x) && x.hit)) {
    const target = 7 + s.morale - s.pins + (s.dug ? 1 : 0);
    const roll = d6() + d6();
    if (roll <= target) continue;
    if (roll - target >= 4 || s.status === 'suppressed') { s.status = 'routed'; say(b, `${label(s)} breaks and runs (morale ${roll} against ${target}).`); event(b, { kind: 'rout', side: s.side, id: s.id }); }
    else { s.status = 'suppressed'; say(b, `${label(s)} is suppressed (morale ${roll} against ${target}).`); }
  }
  updateObjectives(b);
  // Army morale: a side that has lost half its strength tests to keep fighting.
  for (const sd of [b.attSide, b.defSide]) {
    const left = onBoard(b, sd).filter((s) => s.status !== 'routed').reduce((n, s) => n + s.toe, 0);
    if (!left) { b.broken = sd; say(b, `The ${SIDE(sd)} force has nothing left on the field.`); break; }
    if (left * 2 <= b.start[sd]) {
      const roll = d6() + d6(), target = 7 + avgMorale(b, sd) - 2;
      if (roll > target) { b.broken = sd; say(b, `The ${SIDE(sd)} force has lost half its strength and breaks (${roll} against ${target}).`); break; }
      say(b, `The ${SIDE(sd)} force has lost half its strength but holds (${roll} against ${target}).`);
    }
  }
  if (b.broken || b.round >= BATTLE_ROUNDS) return finish(b);
  startRound(b, d6);
}

function updateObjectives(b) {
  for (const o of b.objectives) {
    const near = (role) => b.squads.some((s) => s.role === role && alive(s) && s.status !== 'routed' && dist(s.pos, o.pos) <= 1);
    const a = near('att'), d = near('def');
    if (a && !d) o.holder = 'att';
    else if (d && !a) o.holder = 'def';
  }
}

function finish(b) {
  updateObjectives(b);
  const held = b.objectives.filter((o) => o.holder === 'att').length;
  if (b.broken) b.winner = other(b.broken);
  else b.winner = held >= 2 ? b.attSide : b.defSide;
  b.over = true; b.active = null;
  say(b, `The battle is over. ${SIDE(b.winner)} victory${b.broken ? '' : `: the attackers hold ${held} of 3 objectives`}.`);
}

// ---------- Orders ----------

/**
 * One activation. order: { squadId, kind: move|advance|fire|assault|rally|dig|pass, to: [x,y], targetId }.
 * 'pass' ends the side's activations for the round. Returns null or an error string.
 */
// Where a side may set up: the defender in the top half, the attacker on the bottom four rows.
export function deployZone(b, role) {
  return role === 'def' ? [0, Math.floor(BATTLE_H / 2) - 1] : [BATTLE_H - 4, BATTLE_H - 1];
}

function deployOrder(b, side, order, d6) {
  if (order?.kind === 'ready') {
    say(b, `${SIDE(side)} deployment complete.`);
    if (side === b.defSide) { b.active = b.attSide; say(b, `The ${SIDE(b.attSide)} now sets up on the bottom edge.`); return null; }
    b.phase = null;
    startRound(b, d6);
    return null;
  }
  if (order?.kind !== 'place') return 'Place your squads, then press Ready.';
  const s = b.squads.find((x) => x.id === order.squadId && x.side === side);
  if (!s) return 'Pick one of your squads.';
  const to = order.to || [];
  const [y0, y1] = deployZone(b, s.role);
  if (!inBounds(to[0], to[1]) || to[1] < y0 || to[1] > y1) return 'Squads must set up in your deployment zone.';
  const c = CELL[b.grid[to[1]][to[0]]];
  if (c.impassable || c.mines) return 'You cannot set up there.';
  const there = b.squads.find((x) => x !== s && alive(x) && x.pos[0] === to[0] && x.pos[1] === to[1]);
  if (there && there.side !== side) return 'That cell is taken.';
  if (there) there.pos = s.pos; // swap two of your own squads
  s.pos = [to[0], to[1]];
  return null;
}

export function battleOrder(b, side, order, d6) {
  if (b.over) return 'The battle is over.';
  if (b.phase === 'deploy') {
    if (b.active !== side) return 'The other side is deploying.';
    return deployOrder(b, side, order, d6);
  }
  if (b.active !== side) return 'It is the other side\'s activation.';
  if (order?.kind === 'pass') {
    for (const s of onBoard(b, side)) s.done = true;
    say(b, `${SIDE(side)} holds its remaining units this round.`);
    nextActive(b, d6);
    return null;
  }
  const s = b.squads.find((x) => x.id === order?.squadId && x.side === side);
  if (!s || !alive(s)) return 'Pick one of your squads.';
  if (s.done) return 'That squad has already acted this round.';
  if (s.status === 'routed') return 'That squad is running and cannot take orders.';
  const t = order.targetId ? b.squads.find((x) => x.id === order.targetId) : null;
  const err = doOrder(b, s, order, t, d6);
  if (err) return err;
  s.done = true;
  updateObjectives(b);
  nextActive(b, d6);
  return null;
}

function doOrder(b, s, order, t, d6) {
  const sup = s.status === 'suppressed';
  switch (order.kind) {
    case 'move': case 'advance': {
      if (sup) return 'Suppressed squads can only fire, rally or dig in.';
      if (s.fuel === 0) return 'Out of fuel: this tank can no longer move.';
      const budget = order.kind === 'advance' ? Math.ceil(SPEED[s.kind] / 2) : SPEED[s.kind];
      const r = reach(b, s, budget).get(cellKey(...(order.to || [])));
      if (!r) return 'That cell is out of reach.';
      const path = moveAlong(b, s, r.path, d6);
      event(b, { kind: 'move', side: s.side, id: s.id, path });
      if (order.kind === 'advance' && alive(s)) {
        const target = t && shotOdds(b, s, t, { moved: true }) ? t : bestTarget(b, s, { moved: true });
        if (target && s.ammo > 0) resolveShot(b, s, target, d6, { moved: true });
        else say(b, `${label(s)} advances.`);
      }
      return null;
    }
    case 'fire': {
      if (s.ammo <= 0) return 'Out of ammunition.';
      if (!t) return 'Pick a target.';
      if (!shotOdds(b, s, t)) return 'No shot: the target is out of range, out of sight or not spotted.';
      resolveShot(b, s, t, d6);
      return null;
    }
    case 'assault': {
      if (sup) return 'Suppressed squads cannot assault.';
      if (s.ammo <= 0) return 'Out of ammunition.';
      if (s.kind === 'gun') return 'Guns cannot assault.';
      if (!t || t.side === s.side || !alive(t) || !spotted(b, s.side, t)) return 'Pick a spotted enemy squad.';
      if (dist(s.pos, t.pos) > 1) {
        if (s.fuel === 0) return 'Out of fuel.';
        const cells = [...reach(b, s, Math.ceil(SPEED[s.kind] / 2)).values()].filter((r) => dist(r.path.at(-1), t.pos) === 1);
        if (!cells.length) return 'Too far to assault: it must be within half a move.';
        cells.sort((a, c) => a.cost - c.cost);
        const path = moveAlong(b, s, cells[0].path, d6);
        event(b, { kind: 'move', side: s.side, id: s.id, path });
        if (!alive(s) || dist(s.pos, t.pos) > 1) return null;
      }
      assault(b, s, t, d6);
      return null;
    }
    case 'rally': {
      const before = s.pins;
      const rolls = Array.from({ length: Math.max(1, s.pins) }, d6);
      s.pins = Math.max(0, s.pins - rolls.filter((r) => r >= 4).length);
      if (s.pins === 0 && s.status === 'suppressed') s.status = 'ok';
      say(b, `${label(s)} rallies [${rolls.join(' ')}]: pins ${before} → ${s.pins}${s.status === 'ok' ? '' : ', still suppressed'}.`);
      return null;
    }
    case 'dig': {
      if (s.kind === 'tank') return 'Tanks cannot dig in; find a ridge to go hull-down.';
      s.dug = true;
      say(b, `${label(s)} digs in.`);
      return null;
    }
    default: return 'Unknown order.';
  }
}

// ---------- Simple AI (empty seats, or the host forcing the battle along) ----------

export function bestTarget(b, s, opts = {}) {
  let best = null;
  for (const t of b.squads) {
    const o = shotOdds(b, s, t, opts);
    if (!o) continue;
    const p = Math.max(0, (7 - o.need) / 6) * (o.save ? Math.max(0, (o.save - 1) / 6) : 1) * o.dice;
    const val = p * (t.kind === 'tank' ? 1.5 : 1) + (t.status === 'suppressed' ? 0.3 : 0);
    if (!best || val > best.val) best = { t, val };
  }
  return best && best.val > 0.2 ? best.t : null;
}

export function autoOrder(b, side) {
  if (b.phase === 'deploy') return { kind: 'ready' }; // keep the automatic positions
  const mine = onBoard(b, side).filter(canAct);
  if (!mine.length) return { kind: 'pass' };
  const s = mine[0];
  if (s.status === 'suppressed') {
    const t = s.ammo > 0 ? bestTarget(b, s) : null;
    return t ? { squadId: s.id, kind: 'fire', targetId: t.id } : { squadId: s.id, kind: 'rally' };
  }
  const t = s.ammo > 0 ? bestTarget(b, s) : null;
  if (t) return { squadId: s.id, kind: 'fire', targetId: t.id };
  if (s.kind === 'gun') return { squadId: s.id, kind: s.dug ? 'rally' : 'dig' };
  if (s.role === 'def') {
    // Defenders hold: dig in, or step towards the nearest objective the enemy holds.
    const lost = b.objectives.filter((o) => o.holder === 'att').sort((a, c) => dist(a.pos, s.pos) - dist(c.pos, s.pos))[0];
    if (lost && s.fuel !== 0) {
      const to = closestCell(b, s, lost.pos, SPEED[s.kind]);
      if (to) return { squadId: s.id, kind: 'move', to };
    }
    return s.kind === 'tank' ? { squadId: s.id, kind: 'rally' } : { squadId: s.id, kind: s.dug ? 'rally' : 'dig' };
  }
  // Attackers head for the nearest objective they don't hold.
  if (s.fuel === 0) return { squadId: s.id, kind: 'rally' };
  const goal = b.objectives.filter((o) => o.holder !== 'att').sort((a, c) => dist(a.pos, s.pos) - dist(c.pos, s.pos))[0] || b.objectives[0];
  // Advance (half move and fire) once enemies are close; otherwise move at full speed.
  const close = b.squads.some((t) => t.side !== side && alive(t) && spotted(b, side, t) && dist(t.pos, s.pos) <= rangeOf(s) + SPEED[s.kind]);
  const kind = close ? 'advance' : 'move';
  const to = closestCell(b, s, goal.pos, kind === 'advance' ? Math.ceil(SPEED[s.kind] / 2) : SPEED[s.kind]);
  return to ? { squadId: s.id, kind, to } : { squadId: s.id, kind: 'rally' };
}

function closestCell(b, s, goal, budget) {
  let best = null;
  for (const r of reach(b, s, budget).values()) {
    const p = r.path.at(-1);
    const sc = dist(p, goal) * 10 - (CELL[b.grid[p[1]][p[0]]].cover ? 3 : 0) + r.cost;
    if (!best || sc < best.sc) best = { sc, p };
  }
  return best && dist(best.p, goal) < dist(s.pos, goal) ? best.p : null;
}

export function autoPlay(b, side, d6) {
  const o = autoOrder(b, side);
  const err = battleOrder(b, side, o, d6);
  if (err) battleOrder(b, side, { squadId: o.squadId, kind: 'rally' }, d6) && battleOrder(b, side, { kind: 'pass' }, d6);
}

// ---------- Results for the campaign map ----------

// Losses per formation and weapon, plus supplies used. Fled squads return to their formation intact.
export function battleResult(b) {
  const units = {};
  for (const s of b.squads) {
    const u = (units[s.unitId] ||= { side: s.side, role: s.role, lost: {}, ammoUsed: 0, fuelUsed: 0, fled: 0 });
    const lost = s.toe0 - Math.max(0, s.toe);
    if (lost) u.lost[s.w] = (u.lost[s.w] || 0) + lost;
    u.ammoUsed += Math.max(0, s.ammo0 - Math.max(0, s.ammo));
    if (s.fuel0 != null) u.fuelUsed += Math.max(0, s.fuel0 - s.fuel);
    if (s.status === 'fled') u.fled += 1;
  }
  const lostOf = (sd) => b.start[sd] - b.squads.filter((s) => s.side === sd).reduce((n, s) => n + Math.max(0, s.toe), 0);
  return {
    winner: b.winner, attSide: b.attSide, defSide: b.defSide, units,
    held: b.objectives.filter((o) => o.holder === 'att').length,
    lost: { [b.attSide]: lostOf(b.attSide), [b.defSide]: lostOf(b.defSide) },
    rounds: b.round, broken: b.broken,
  };
}

// ---------- What each side sees ----------

export function battleView(b, side) {
  const vis = new Set(b.squads.filter((s) => s.side === side || (alive(s) && spotted(b, side, s))).map((s) => s.id));
  const squads = b.squads.filter((s) => vis.has(s.id) && (s.side === side || alive(s))).map((s) => {
    const base = { id: s.id, side: s.side, role: s.role, kind: s.kind, w: s.w, unitName: s.unitName, pos: s.pos, facing: s.facing, toe: s.toe, toe0: s.toe0, status: s.status, pins: s.pins, dug: s.dug };
    return s.side === side ? { ...base, own: true, done: s.done, ammo: s.ammo, fuel: s.fuel, unitId: s.unitId } : base;
  });
  const events = b.events.filter((e) => e.side === side || vis.has(e.id) || (e.kind === 'fire' && vis.has(e.target)) || (e.kind === 'assault' && vis.has(e.target)))
    .map((e) => (e.side === side || vis.has(e.id) ? e : { ...e, from: null, id: null }));
  return {
    title: b.title, hex: b.hex, w: BATTLE_W, h: BATTLE_H, rounds: BATTLE_ROUNDS,
    phase: b.phase || null, zone: side === b.attSide ? deployZone(b, 'att') : side === b.defSide ? deployZone(b, 'def') : null,
    round: b.round, active: b.active, mine: b.active === side, myRole: side === b.attSide ? 'att' : side === b.defSide ? 'def' : null,
    attSide: b.attSide, defSide: b.defSide, grid: b.grid, objectives: b.objectives, squads, events, seq: b.seq,
    log: b.log.slice(-40), over: b.over, winner: b.winner,
  };
}
