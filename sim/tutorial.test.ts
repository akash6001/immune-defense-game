// Checks for the tutorials and the coach, with pretend players instead of a browser. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { DT, Sim } from '../src/core/sim';
import { LEVEL_BY_ID } from '../src/data/levels';
import type { CellType, GermType } from '../src/core/types';
import { Coach, frontGerm, Lesson, LESSON_IDS, lessonSteps, lossReason } from '../src/ui/lessons';

const newSim = (id: string, seed = 1) => new Sim(LEVEL_BY_ID[id], { difficulty: 'fever', seed, memory: [] });

function signal(sim: Sim, x: number, y: number) {
  if (sim.setSignal(x, y)) return;
  const p = { x: 0, y: 0 };
  sim.vessel.clamp(x, y, 14, p);
  assert.ok(sim.setSignal(p.x, p.y), `no signal can go near ${x},${y}`);
}

interface Seen {
  shown: number[];
  texts: string[];
}

/**
 * Plays a level's tutorial the way the game runs it. The player does what each paused step asks
 * and nothing else, except what `extra` adds. Fails if a paused step asks for something impossible,
 * since the game stands still until it's done.
 */
function follow(id: string, extra?: (sim: Sim, l: Lesson) => void, seed = 1, seconds = 240): { sim: Sim; l: Lesson } & Seen {
  const sim = newSim(id, seed);
  const l = new Lesson(sim, lessonSteps(id));
  const out: Seen = { shown: [], texts: [] };
  for (let tick = 0; tick < seconds * 60 && sim.state === 'playing' && l.phase !== 'done'; tick++) {
    for (let guard = 0; l.blocking; guard++) {
      assert.ok(guard < 30, `${id}: stuck on step ${l.i}`);
      const s = l.shown!;
      out.shown.push(l.i);
      out.texts.push(l.text());
      const spot = l.spot();
      if (s.mode === 'read') {
        l.press();
        continue;
      }
      assert.ok(spot, `${id} step ${l.i}: asks for something but points at nothing`);
      const cell = s.cell;
      if (s.act === 'signal') {
        assert.ok(spot.k === 'world');
        assert.ok(spot.x > 60 && spot.x < 1560 && spot.y > 110 && spot.y < 850, `${id} step ${l.i}: signal spot off screen at ${spot.x},${spot.y}`);
        signal(sim, spot.x, spot.y);
        l.did('signal');
      } else if (s.act === 'spawn') {
        assert.ok(sim.spawn(cell!), `${id} step ${l.i}: can't send ${cell}: ${sim.canSpawn(cell!)}`);
        l.did('spawn', cell);
      } else if (s.act === 'menu') {
        assert.equal(sim.canSpawn('bcell'), null, `${id} step ${l.i}: the B cell card doesn't work`);
        l.did('menu', 'bcell');
      } else if (s.act === 'choose') {
        const germ = (spot.k === 'ui' ? spot.sel.match(/data-germ=(\w+)/)?.[1] : null) as GermType;
        assert.ok(sim.spawn('bcell', germ), `${id} step ${l.i}: can't pick ${germ}`);
        l.did('choose', 'bcell');
      } else if (s.act === 'select') l.did('select');
      else {
        assert.ok(sim.upgrade(l.cellId), `${id} step ${l.i}: can't upgrade`);
        l.did('upgrade');
      }
    }
    extra?.(sim, l);
    sim.step();
    for (const e of sim.events) l.saw(e.k);
    sim.events.length = 0;
    l.update(DT);
  }
  return { sim, l, ...out };
}

const send = (sim: Sim, l: Lesson, type: CellType) => {
  if (l.blocking || sim.canSpawn(type) !== null) return;
  const g = sim.germs.reduce<(typeof sim.germs)[number] | null>((a, b) => (!a || b.x < a.x ? b : a), null);
  if (!g) return;
  signal(sim, Math.max(330, g.x - 150), g.y);
  if (sim.spawn(type)) l.did('spawn', type);
};

test('every tutorial can be followed without getting stuck, by players with different habits', () => {
  for (const id of LESSON_IDS) {
    assert.ok(LEVEL_BY_ID[id], `no level ${id}`);
    const roster = LEVEL_BY_ID[id].roster;
    for (const seed of [1, 2, 3]) {
      // only does what it's told
      assert.ok(follow(id, undefined, seed, 150).shown.length > 0, `${id}: nothing shown`);
      // spends everything on other cells the moment it can, so it's always short of ATP
      const cheap = roster.includes('neutrophil') ? 'neutrophil' : 'macrophage';
      follow(id, (sim, l) => send(sim, l, cheap), seed, 150);
      // never has any ATP: nothing may stop the game to ask for a cell
      follow(id, (sim) => (sim.atp = Math.min(sim.atp, 20)), seed, 60);
    }
  }
});

test('the first tutorials teach every step to a player who keeps up a basic defence', () => {
  for (const id of ['1-1', '1-2', '1-3', '1-4', '1-5', '2-1']) {
    const roster = LEVEL_BY_ID[id].roster;
    const basic: CellType = roster.includes('neutrophil') ? 'neutrophil' : 'macrophage';
    const r = follow(id, (sim, l) => {
      // leaves enough to follow the tutorial
      if (sim.atp > 160 && l.phase !== 'saving') send(sim, l, basic);
    });
    assert.equal(r.l.phase, 'done', `${id}: stopped at step ${r.l.i} of ${r.l.steps.length}`);
    for (const c of LEVEL_BY_ID[id].newCells) assert.ok(r.l.sentCount(c) > 0, `${id}: never sent the new ${c}`);
  }
});

test('1-1 shows a germ before it talks about one, and gets the player to send three cells', () => {
  const r = follow('1-1', (sim, l) => {
    if (l.shown?.mode === 'watch' && l.shown.cell === 'neutrophil') send(sim, l, 'neutrophil');
  });
  assert.ok(r.texts[1].includes('bacteria'));
  assert.equal(r.l.phase, 'done');
  assert.ok(r.l.sentCount('neutrophil') >= 3);
  assert.ok(r.sim.t < 60, `took ${r.sim.t} s of game time`);
  const l = new Lesson(newSim('1-1'), lessonSteps('1-1'));
  l.press();
  assert.equal(l.blocking, false, 'the germ step came up with no germ on screen');
});

test('a paused step only accepts what it asks for, and skipping frees everything', () => {
  const sim = newSim('1-4');
  const l = new Lesson(sim, lessonSteps('1-4'));
  while (!l.blocking && sim.t < 60) {
    sim.step();
    l.update(DT);
  }
  l.press();
  assert.equal(l.shown?.act, 'signal');
  assert.ok(l.allows('signal') && !l.allows('spawn', 'dendritic') && !l.allows('menu'));
  l.did('signal');
  assert.ok(l.allows('spawn', 'dendritic') && !l.allows('spawn', 'neutrophil'));
  l.skipAll();
  assert.ok(!l.blocking && l.phase === 'done' && l.allows('spawn', 'neutrophil'));
});

test('2-1 explains tiredness at the moment a killer T cell first looks tired', () => {
  const r = follow('2-1', (sim) => {
    const c = sim.cells.find((x) => x.type === 'killerT');
    if (c && c.age > 5) c.tired = Math.max(c.tired, 0.6);
  });
  const i = r.texts.findIndex((t) => /<b>tired<\/b>/.test(t));
  assert.ok(i > 0, 'never explained');
  assert.ok(r.texts.slice(0, i).some((t) => /killer T cell/.test(t)), 'explained before the cell was introduced');
});

test('a player who already sent the new cell is not told to send it', () => {
  const sim = newSim('1-3');
  const l = new Lesson(sim, lessonSteps('1-3'));
  sim.spawn('mast');
  l.did('spawn', 'mast');
  for (let i = 0; i < 25 * 60; i++) {
    sim.step();
    l.update(DT);
    assert.notEqual(l.shown?.act, 'signal');
    assert.notEqual(l.shown?.act, 'spawn');
  }
});

test('tutorial text is short and in everyday words', () => {
  for (const id of LESSON_IDS) {
    const l = new Lesson(newSim(id), lessonSteps(id));
    for (const s of l.steps) {
      const t = (typeof s.text === 'function' ? s.text(l) : s.text).replace(/<[^>]+>/g, '');
      assert.ok(t.split(/\s+/).length <= 34, `${id}: too long: ${t}`);
      assert.ok(!/phagocyt|chemokine|opsoni|encapsulated|MHC/i.test(t), `${id}: jargon: ${t}`);
    }
  }
});

test('the coach speaks up when a player stops, and says nothing to one who keeps sending', () => {
  const idle = newSim('1-1');
  const c = new Coach(idle);
  let first = 0;
  while (idle.state === 'playing' && !first) {
    idle.step();
    c.update(DT);
    if (c.advice) first = idle.t;
  }
  assert.ok(first > 0 && first < 40, `first hint at ${first} s`);
  assert.equal(c.advice!.card, 'neutrophil');
  // placing the signal moves the hint on to the card
  idle.setSignal(800, 490);
  idle.step();
  c.update(DT);
  assert.equal(c.advice!.key, 'card');

  const busy = newSim('1-1');
  const quiet = new Coach(busy);
  let hints = 0;
  while (busy.state === 'playing' && busy.t < 80) {
    if (busy.germs.length && busy.canSpawn('neutrophil') === null) {
      const g = busy.germs.reduce((a, b) => (b.x < a.x ? b : a));
      signal(busy, Math.max(330, g.x - 150), g.y);
      busy.spawn('neutrophil');
      quiet.sent();
    }
    busy.step();
    quiet.update(DT);
    if (quiet.advice) hints++;
  }
  assert.equal(hints, 0);
});

test('on 1-4 the coach points a stuck player to the scout, then the B cell', () => {
  const sim = newSim('1-4');
  const c = new Coach(sim);
  const keys: string[] = [];
  while (sim.state === 'playing' && sim.t < 150) {
    sim.step();
    c.update(DT);
    const a = c.advice;
    if (!a || keys[keys.length - 1] === a.key) continue;
    keys.push(a.key);
    if (a.key === 'scout' && a.spot?.k === 'world') {
      signal(sim, a.spot.x, a.spot.y);
      assert.ok(sim.spawn('dendritic'));
      c.sent();
    }
    if (a.key === 'bcell') break;
  }
  assert.ok(keys.includes('scout') && keys.includes('bcell'), keys.join(', '));
});

test('someone who does only what the coach says beats 1-1 most of the time', () => {
  let won = 0;
  const n = 20;
  for (let seed = 1; seed <= n; seed++) {
    const sim = newSim('1-1', seed);
    const c = new Coach(sim);
    let react = 0;
    while (sim.state === 'playing' && sim.t < 400) {
      sim.step();
      c.update(DT);
      const a = c.advice;
      react = a ? react + DT : 0;
      if (a?.card && react > 1.5 && sim.canSpawn(a.card) === null) {
        if (a.spot?.k === 'world') signal(sim, a.spot.x, a.spot.y);
        if (sim.spawn(a.card)) c.sent();
        react = 0;
      }
    }
    if (sim.state === 'won') won++;
  }
  // sending nothing loses every time
  assert.ok(won >= n * 0.6, `won only ${won} of ${n}`);
});

test('after a loss, the reason fits how the player played', () => {
  const sim = newSim('1-1');
  while (sim.state === 'playing') sim.step();
  assert.equal(sim.state, 'lost');
  assert.match(lossReason(sim, {}, sim.atp)!, /didn’t send any/);
  sim.stats.cellsSent = 9;
  assert.match(lossReason(sim, { neutrophil: 9 }, sim.atp)!, /ATP left over/);
  assert.equal(lossReason(sim, { neutrophil: 9 }, 10), null);
  const lungs = newSim('1-4');
  lungs.stats.cellsSent = 9;
  assert.match(lossReason(lungs, { neutrophil: 9 }, 10)!, /dendritic cell/);
  assert.match(lossReason(lungs, { neutrophil: 8, dendritic: 1 }, 10)!, /B cell/);
  const flu = newSim('2-5');
  flu.stats.cellsSent = 12;
  flu.stats.exhausted = 4;
  assert.match(lossReason(flu, { macrophage: 6, dendritic: 1, bcell: 1, killerT: 4 }, 10)!, /4 of your killers wore out.*helper T cell/);
});

test('circles to click hold still, stay ahead of the front germ, and are in line with it', () => {
  // the practice step of 1-1, for a player who hasn't clicked yet
  const sim = newSim('1-1');
  const l = new Lesson(sim, lessonSteps('1-1'));
  l.i = l.steps.findIndex((s) => s.mode === 'watch' && s.cell);
  l.phase = 'idle';
  sim.nextWaveAt = 0;
  let last: { x: number; y: number } | null = null;
  let moves = 0;
  let frames = 0;
  while (sim.t < 25) {
    sim.step();
    if (!frontGerm(sim)) continue;
    l.update(DT);
    const spot = l.spot();
    if (spot?.k !== 'world') continue;
    frames++;
    const f = frontGerm(sim)!;
    assert.ok(spot.x < f.x, `circle at ${spot.x} is behind the germ at ${f.x}`);
    if (!last || last.x !== spot.x || last.y !== spot.y) {
      moves++;
      const across = Math.abs(sim.vessel.project(spot.x, spot.y).d - f.d);
      assert.ok(across < 45, `new circle is ${across} to the side of the germ`);
    }
    last = { x: spot.x, y: spot.y };
  }
  assert.ok(frames > 600 && moves < 8, `${moves} moves in ${frames} frames`);

  // the coach's hints: ahead of the front germ, or right on the germ they talk about
  for (const id of ['1-1', '1-4']) {
    const s = newSim(id);
    const c = new Coach(s);
    let checked = 0;
    while (s.state === 'playing' && s.t < 80) {
      s.step();
      c.update(DT);
      const a = c.advice;
      if (a?.spot?.k !== 'world') continue;
      checked++;
      if (a.germ) assert.equal(a.spot.x, s.germById.get(a.germ)!.x);
      else if (a.key === 'idle') assert.ok(a.spot.x < frontGerm(s)!.x, `${id}: hint behind the germs`);
    }
    assert.ok(checked > 0, `${id}: no hints with a circle`);
  }
});

test('the tutorial styles don’t share a class name with the menus', () => {
  // a shared name restyles the menu: the "Click here" label once turned the home screen's tagline yellow
  const src = (f: string) => readFileSync(new URL(`../src/ui/${f}`, import.meta.url), 'utf8');
  const classes = (t: string) => new Set([...t.matchAll(/class: [`']([^`']+)[`']/g)].flatMap((m) => m[1].split(/\s+/)).filter((c) => /^[a-z][\w-]*$/.test(c)));
  const shared = new Set(['btn', 'small', 'ghost', 'spacer']); // general building blocks, meant to be shared
  const menus = classes(src('screens.ts'));
  const both = [...classes(src('tutorial.ts'))].filter((c) => menus.has(c) && !shared.has(c));
  assert.deepEqual(both, []);
});
