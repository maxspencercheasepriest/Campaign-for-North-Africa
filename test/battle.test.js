// Tactical battle layer: the field, squads from CNA ratings, orders, fog of war, and writing results back to the campaign.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, battleOrder, autoPlay, battleResult, battleView, shotOdds, reach, BATTLE_W, BATTLE_H, BATTLE_ROUNDS, MAX_SQUADS, BATTLES_PER_TURN } from '../src/shared/battle.js';
import { initialUnits } from '../src/shared/scenario.js';
import { createGame, submitOrders, act, gameMap, autoDecide, autoBattleStep, viewFor } from '../src/server/engine.js';
import { key, neighbours } from '../src/shared/hex.js';
import { hexFromName } from '../src/shared/hexnames.js';

const dice = (seed) => () => { seed ^= seed << 13; seed ^= seed >>> 17; seed ^= seed << 5; seed >>>= 0; return 1 + Math.floor(seed / 4294967296 * 6); };
const units = () => initialUnits();
function battle(seed = 7, field = { terrain: 'clear' }) {
  const us = units();
  return createBattle({
    attackers: us.filter((u) => u.id === 'cw-7arm'), defenders: us.filter((u) => u.id === 'it-63'), attSide: 'cw', field,
    supplyOf: () => ({ ammo: 4, fuel: 6 }), title: 'Test', deploy: false,
  }, dice(seed));
}

test('the field is 24 x 16 with three objectives in the defender half', () => {
  const b = battle();
  assert.equal(b.grid.length, BATTLE_H);
  assert.equal(b.grid[0].length, BATTLE_W);
  assert.equal(b.objectives.length, 3);
  for (const o of b.objectives) assert.ok(o.pos[1] <= 6);
});

test('squads come from the weapon elements, capped per side, AA guns stay out', () => {
  const b = battle();
  const axis = b.squads.filter((s) => s.side === 'axis');
  assert.ok(axis.length <= MAX_SQUADS + 6, `${axis.length} squads`); // rounding can add a few
  assert.ok(!axis.some((s) => s.w === '75/46 AA'));
  assert.ok(b.squads.some((s) => s.kind === 'tank' && s.side === 'cw'));
  assert.ok(b.squads.every((s) => s.pos && s.toe > 0));
  assert.ok(b.squads.filter((s) => s.role === 'att').every((s) => s.pos[1] >= BATTLE_H - 4), 'attackers enter from the bottom edge');
});

test('only the active side may give orders, and a squad acts once per round', () => {
  const b = battle();
  const idle = b.active === 'axis' ? 'cw' : 'axis';
  assert.match(battleOrder(b, idle, { kind: 'pass' }, dice(1)), /other side/);
  if (b.active === 'cw') assert.equal(battleOrder(b, 'cw', { kind: 'pass' }, dice(1)), null);
  const side = 'axis';
  assert.equal(b.active, side);
  const s = b.squads.find((x) => x.side === side && x.kind !== 'tank');
  assert.equal(battleOrder(b, side, { squadId: s.id, kind: 'dig' }, dice(1)), null);
  assert.ok(s.dug && s.done);
  if (b.active === side) assert.match(battleOrder(b, side, { squadId: s.id, kind: 'rally' }, dice(1)), /already acted/);
});

test('movement respects speed, and tanks burn fuel', () => {
  const b = battle();
  const tank = b.squads.find((s) => s.kind === 'tank' && s.side === 'cw');
  const cells = [...reach(b, tank).values()];
  assert.ok(cells.length > 0 && cells.every((r) => r.cost <= 6));
  if (b.active !== 'cw') battleOrder(b, b.active, { kind: 'pass' }, dice(2));
  const to = cells.sort((a, c) => a.path.at(-1)[1] - c.path.at(-1)[1])[0].path.at(-1);
  assert.equal(battleOrder(b, 'cw', { squadId: tank.id, kind: 'move', to }, dice(2)), null);
  assert.deepEqual(tank.pos.slice(0, 2), to);
  assert.equal(tank.fuel, 5);
});

test('fire needs range and sight; hidden enemies are not in the view', () => {
  const b = battle();
  const tank = b.squads.find((s) => s.kind === 'tank' && s.side === 'cw');
  const far = b.squads.find((s) => s.side === 'axis');
  // At the start the armies are too far apart to shoot most targets directly.
  const v = battleView(b, 'cw');
  for (const s of v.squads.filter((x) => !x.own)) assert.ok(b.squads.find((x) => x.id === s.id));
  assert.ok(v.squads.filter((x) => x.own).every((x) => x.ammo != null));
  assert.ok(v.squads.filter((x) => !x.own).every((x) => x.ammo === undefined), 'enemy supplies are hidden');
  if (!v.squads.some((x) => x.id === far.id)) assert.equal(shotOdds(b, tank, far), null);
});

test('battles always end within the round limit, with a winner and results', () => {
  for (let seed = 1; seed <= 30; seed++) {
    const b = battle(seed * 7919, { terrain: seed % 3 ? 'clear' : 'rough', crossing: seed % 2 ? 'ridge' : null, fort: seed % 5 === 0 ? 1 : 0 });
    const d6 = dice(seed);
    for (let n = 0; !b.over && n < 5000; n++) autoPlay(b, b.active, d6);
    assert.ok(b.over, `seed ${seed} did not finish`);
    assert.ok(b.round <= BATTLE_ROUNDS);
    assert.ok(['axis', 'cw'].includes(b.winner));
    const r = battleResult(b);
    for (const u of Object.values(r.units)) for (const n of Object.values(u.lost)) assert.ok(n > 0);
  }
});

function campaign(seed) {
  const g = createGame({ seed: 1 });
  g.seed = seed;
  submitOrders(g, 'axis', {}); submitOrders(g, 'cw', {});
  submitOrders(g, 'axis', { goFirst: true });
  const att = g.units.find((u) => u.id === 'it-63');
  const def = g.units.find((u) => u.id === 'cw-4ind');
  att.pos = hexFromName('C2010'); def.pos = neighbours(...att.pos)[1];
  for (const h of [att.pos, def.pos, ...neighbours(...def.pos)]) gameMap().tiles[key(...h)] = { t: 'clear' };
  g.supply.units.push({ id: 'T-att', side: 'axis', pos: [...att.pos], ammo: 40, fuel: 60 });
  g.supply.units.push({ id: 'T-def', side: 'cw', pos: [...def.pos], ammo: 40, fuel: 60 });
  g.seg.mode = 'combat';
  return { g, att, def };
}

test('"Fight it" opens a battle, both sides take turns, and the result is written back to the campaign', () => {
  for (let seed = 1; seed <= 8; seed++) {
    const { g, att, def } = campaign(seed * 104729);
    const before = { att: att.str, def: def.str, pos: key(...def.pos) };
    assert.equal(act(g, 'axis', { action: 'attack', targetId: def.id, attackerIds: [att.id], fight: true }), null);
    assert.equal(act(g, 'cw', { action: 'defend' }), null);
    assert.equal(g.decision.kind, 'battle');
    assert.ok(viewFor(g, 'axis').battle && viewFor(g, 'cw').battle);
    const idle = g.decision.side === 'axis' ? 'cw' : 'axis';
    assert.match(act(g, idle, { action: 'battle', order: { kind: 'pass' } }), /Waiting/);
    assert.equal(g.decision.side, 'cw', 'the defender deploys first');
    assert.equal(act(g, 'cw', { action: 'battle', order: { kind: 'ready' } }), null);
    assert.equal(g.decision.side, 'axis');
    assert.equal(act(g, 'axis', { action: 'battle', order: { kind: 'ready' } }), null);
    assert.equal(act(g, g.decision.side, { action: 'battle', order: { kind: 'pass' } }), null);
    autoDecide(g); // the host forces the rest
    assert.equal(g.battle, null);
    assert.equal(g.decision, null);
    assert.ok(g.lastCombat.battle);
    assert.equal(att.cpUsed, 5);
    assert.ok(att.str <= before.att);
    if (g.units.includes(def)) assert.ok(def.str <= before.def);
    if (g.lastCombat.winner === 'axis' && g.units.includes(def)) assert.notEqual(key(...def.pos), before.pos, 'beaten defenders give up the hex');
    if (g.lastCombat.winner === 'cw') assert.ok(att.cohesion <= -3, 'the beaten attacker loses cohesion');
    assert.ok(viewFor(g, 'axis').lastBattle?.over);
  }
});

test(`each side may call ${BATTLES_PER_TURN} battles per Game-Turn`, () => {
  const { g, att, def } = campaign(5);
  g.battleCalls = { turn: g.turn, axis: BATTLES_PER_TURN, cw: 0 };
  assert.match(act(g, 'axis', { action: 'attack', targetId: def.id, attackerIds: [att.id], fight: true }), /already fought/);
  assert.match(act(g, 'axis', { action: 'attack', targetId: def.id, attackerIds: [att.id], fight: true, probe: true }), /probe/);
});

test('the computer plays only the empty side of a battle, one activation at a time', () => {
  for (let seed = 1; seed <= 6; seed++) {
    const { g, att, def } = campaign(seed * 31337);
    act(g, 'axis', { action: 'attack', targetId: def.id, attackerIds: [att.id], fight: true });
    act(g, 'cw', { action: 'defend' });
    // The Commonwealth seat is empty: the server steps it until it is the Axis player's turn.
    for (let n = 0; g.battle && g.decision.side === 'cw' && n < 500; n++) autoBattleStep(g);
    assert.ok(g.battle, 'the battle waits for the seated Axis player instead of finishing itself');
    assert.equal(g.decision.side, 'axis');
    assert.equal(g.battle.active, 'axis');
  }
});

test('deployment: the defender sets up first, then the attacker, inside their zones', () => {
  const us = units();
  const d6 = dice(3);
  const b = createBattle({ attackers: us.filter((u) => u.id === 'cw-7arm'), defenders: us.filter((u) => u.id === 'it-63'), attSide: 'cw', supplyOf: () => ({ ammo: 4, fuel: 6 }) }, d6);
  assert.equal(b.phase, 'deploy');
  assert.equal(b.active, 'axis');
  const s = b.squads.find((x) => x.side === 'axis');
  assert.match(battleOrder(b, 'axis', { kind: 'place', squadId: s.id, to: [5, BATTLE_H - 1] }, d6), /zone/);
  const free = [...Array(BATTLE_W).keys()].map((x) => [x, 2]).find(([x, y]) => !b.squads.some((q) => q.pos[0] === x && q.pos[1] === y) && b.grid[y][x] !== 'water' && b.grid[y][x] !== 'mines');
  assert.equal(battleOrder(b, 'axis', { kind: 'place', squadId: s.id, to: free }, d6), null);
  assert.deepEqual(s.pos, free);
  // Swapping with another of your own squads.
  const t = b.squads.find((x) => x.side === 'axis' && x !== s);
  const old = t.pos;
  assert.equal(battleOrder(b, 'axis', { kind: 'place', squadId: s.id, to: old }, d6), null);
  assert.deepEqual(t.pos, free);
  assert.match(battleOrder(b, 'cw', { kind: 'ready' }, d6), /deploying/);
  assert.equal(battleOrder(b, 'axis', { kind: 'ready' }, d6), null);
  assert.equal(b.active, 'cw');
  assert.equal(battleOrder(b, 'cw', { kind: 'ready' }, d6), null);
  assert.equal(b.phase, null);
  assert.equal(b.round, 1);
});
