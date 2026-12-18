// Behaviour tests for cell targeting and positioning. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Sim, type Cell } from '../src/core/sim';
import { LEVEL_BY_ID } from '../src/data/levels';
import type { CellType, GermType } from '../src/core/types';

/** A level with no waves: the test places every germ itself. */
function quietSim(levelId: string): Sim {
  const sim = new Sim(LEVEL_BY_ID[levelId], { difficulty: 'fever', seed: 1, memory: [] });
  sim.nextWaveAt = Infinity;
  sim.atp = 99999;
  return sim;
}

/** Point on the main path at a fraction of its length, shifted sideways by d. */
function at(sim: Sim, frac: number, d = 0) {
  const out = { x: 0, y: 0 };
  sim.vessel.point(0, sim.vessel.paths[0].endS * frac, d, out);
  return out;
}

/** Sends a cell to (x, y) and puts it there straight away. */
function place(sim: Sim, type: CellType, x: number, y: number): Cell {
  sim.cooldown[type] = 0;
  sim.setSignal(x, y);
  const c = sim.spawn(type)!;
  assert.ok(c, `could not send ${type}`);
  c.x = c.ax;
  c.y = c.ay;
  c.vx = 0;
  c.vy = 0;
  c.arrived = true;
  return c;
}

function germAt(sim: Sim, type: GermType, frac: number, d = 0) {
  const g = sim.spawnGerm(type, 0, sim.vessel.paths[0].endS * frac, d)!;
  assert.ok(g, `could not spawn ${type}`);
  return g;
}

function run(sim: Sim, seconds: number) {
  for (let i = 0; i < seconds * 60 && sim.state === 'playing'; i++) sim.step();
}

test('macrophages go for bacteria before a fluke that is closer', () => {
  const sim = quietSim('3-5');
  const p = at(sim, 0.5);
  const mac = place(sim, 'macrophage', p.x, p.y);
  const fluke = germAt(sim, 'fluke', 0.5, 30);
  const bact = germAt(sim, 'bacteria', 0.42, -60);
  run(sim, 0.5);
  assert.notEqual(mac.latch, fluke.id, 'latched onto the fluke');
  assert.ok(mac.target === bact.id || mac.held.includes(bact.id), 'not going for the bacterium');
});

test('a macrophage on a fluke breaks off when a bacterium comes within reach', () => {
  const sim = quietSim('3-5');
  const p = at(sim, 0.5);
  const mac = place(sim, 'macrophage', p.x, p.y);
  const fluke = germAt(sim, 'fluke', 0.5, 30);
  run(sim, 2);
  assert.equal(mac.latch, fluke.id, 'should cling to the fluke while nothing else is around');
  const bact = germAt(sim, 'bacteria', 0.46, -40);
  run(sim, 1);
  assert.notEqual(mac.latch, fluke.id, 'still clinging to the fluke');
  assert.ok(mac.target === bact.id || mac.held.includes(bact.id) || bact.dead, 'not going for the bacterium');
});

test('dendritic cells pick the germ whose antigen nobody has brought in yet', () => {
  const sim = quietSim('1-6');
  sim.antigen.encapsulated = 1;
  const p = at(sim, 0.5);
  germAt(sim, 'encapsulated', 0.5, 0);
  germAt(sim, 'toxin', 0.46, 40);
  sim.setSignal(p.x, p.y);
  assert.equal(sim.chooseDcType(sim.signal), 'toxin');
  const dc = place(sim, 'dendritic', p.x, p.y);
  run(sim, 0.5);
  const tg = sim.germById.get(dc.target);
  assert.equal(tg?.type, 'toxin');
});

test('two dendritic cells spread over two antigens', () => {
  const sim = quietSim('1-6');
  const p = at(sim, 0.5);
  germAt(sim, 'encapsulated', 0.5, 0);
  germAt(sim, 'toxin', 0.47, 40);
  const a = place(sim, 'dendritic', p.x, p.y);
  const b = place(sim, 'dendritic', p.x + 10, p.y);
  run(sim, 4);
  assert.notEqual(a.antigen, b.antigen);
});

test('an eosinophil clinging to a fluke loses HP', () => {
  const sim = quietSim('3-3');
  const p = at(sim, 0.5);
  const eo = place(sim, 'eosinophil', p.x, p.y);
  germAt(sim, 'fluke', 0.5, 0);
  run(sim, 4);
  assert.ok(eo.latch, 'never latched');
  assert.ok(eo.hp < eo.maxHp, `HP stayed at ${eo.hp}`);
});

test('a regulatory T cell holds a fixed offset from its signal', () => {
  const sim = quietSim('4-1');
  const mast = sim.cells.find((c) => c.resident && c.type === 'mast')!;
  sim.cooldown.treg = 0;
  sim.setSignal(mast.x, mast.y);
  const treg = sim.spawn('treg')!;
  const post = { x: treg.ax, y: treg.ay };
  treg.x = post.x;
  treg.y = post.y;
  const off = Math.hypot(post.x - mast.x, post.y - mast.y);
  assert.ok(off > 40 && off < sim.tregRadius(treg) * 0.8, `offset ${off}`);
  // allergens drifting past the other mast cells used to pull it from one to the next
  for (let k = 0; k < 6; k++) germAt(sim, 'pollen', 0.1 + k * 0.03, (k % 3) * 30 - 30);
  let far = 0;
  for (let i = 0; i < 60 * 30; i++) {
    sim.step();
    assert.equal(treg.ax, post.x);
    assert.equal(treg.ay, post.y);
    far = Math.max(far, Math.hypot(treg.x - post.x, treg.y - post.y));
  }
  // it only drifts gently around its post
  assert.ok(far < 40, `wandered ${far.toFixed(0)} from its post`);
});

test('a regulatory T cell sent with no signal settles by a sensitised mast cell', () => {
  const sim = quietSim('4-1');
  sim.cooldown.treg = 0;
  const treg = sim.spawn('treg')!;
  const masts = sim.cells.filter((c) => c.resident && c.type === 'mast');
  const R = sim.tregRadius(treg);
  assert.ok(masts.some((m) => Math.hypot(m.x - treg.ax, m.y - treg.ay) < R * 0.8), 'its glow covers no mast cell');
  // a second one goes to a mast cell the first doesn't cover, if there is one
  sim.cooldown.treg = 0;
  const t2 = sim.spawn('treg')!;
  const uncovered = masts.filter((m) => Math.hypot(m.x - treg.ax, m.y - treg.ay) >= R * 0.8);
  if (uncovered.length) assert.ok(uncovered.some((m) => Math.hypot(m.x - t2.ax, m.y - t2.ay) < R * 0.8), 'second one doubled up');
});
