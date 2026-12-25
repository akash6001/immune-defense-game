// Random players: press anything, at random, on every level and difficulty, and check after every
// step that nothing impossible has happened. Usage: npx tsx sim/chaos.ts [--games 3]
import { DT, Sim, tiredStage } from '../src/core/sim';
import { Rng } from '../src/core/rng';
import { EXHAUSTION as EX } from '../src/data/content';
import { LEVELS } from '../src/data/levels';
import type { DifficultyId } from '../src/core/types';

const i = process.argv.indexOf('--games');
const games = i >= 0 ? +process.argv[i + 1] : 3;
let played = 0, steps = 0, exhausted = 0, diedExhausted = 0, dismissedTired = 0, recovered = 0, longest = 0;
const bad = new Map<string, number>();
const check = (ok: boolean, what: string) => { if (!ok) bad.set(what, (bad.get(what) ?? 0) + 1); };

for (const lv of LEVELS)
  for (const difficulty of ['booster', 'fever', 'storm'] as DifficultyId[])
    for (let n = 0; n < games; n++) {
      const rng = new Rng(n * 7717 + LEVELS.indexOf(lv) * 31 + difficulty.length);
      const sim = new Sim(lv, { difficulty, seed: 40000 + n, memory: n % 2 ? [...lv.germs] : [] });
      // every other game nobody can lose, so fights go on far longer than real ones
      const endless = n % 3 === 2;
      // and half of them start with every sample and plenty of ATP, so all the cells get used
      const rich = n % 2 === 0;
      if (rich) for (const a of sim.antigens) sim.antigen[a] = 3;
      const before = new Map<number, { tired: number; scarred: boolean }>();
      for (let k = 0; sim.state === 'playing' && k < 60 * 420; k++) {
        if (endless) sim.organHp = sim.organMax;
        if (rich) sim.atp = Math.max(sim.atp, 400);
        if (rng.chance(0.03)) {
          const r = rng.range(0, 1);
          const c = sim.cells.length ? rng.pick(sim.cells) : null;
          if (r < 0.65) {
            if (rng.chance(0.7)) sim.setSignal(rng.range(-50, 1650), rng.range(-50, 950));
            const ag = sim.antigens.length ? rng.pick(sim.antigens) : null;
            sim.spawn(rng.pick(lv.roster), ag);
          } else if (r < 0.75 && c) sim.upgrade(c.id);
          else if (r < 0.8 && c) { if (tiredStage(c)) dismissedTired++; sim.dismiss(c.id); }
          else if (r < 0.9 && sim.germs.length) sim.focus(rng.pick(sim.germs).id);
          else if (r < 0.95) sim.callNextWave();
          else sim.dismiss(-1);
        }
        sim.step();
        steps++;
        for (const e of sim.events) {
          if (e.k === 'exhausted') { exhausted++; check(e.type === 'killerT' || e.type === 'nk', 'another cell type exhausted'); }
        }
        sim.events.length = 0;
        check(Number.isFinite(sim.atp) && sim.atp >= -1e-9, 'ATP below zero or not a number');
        for (const c of sim.cells) {
          const b = before.get(c.id);
          check(Number.isFinite(c.x + c.y + c.hp + c.tired), 'cell value is not a number');
          check(c.tired >= 0 && c.tired <= 1, 'tiredness outside 0 to 1');
          check(!!EX.work[c.type] || c.tired === 0, 'a cell that should not tire did');
          check(!c.scarred || c.tired >= EX.scar - 1e-9, 'an exhausted cell recovered too far');
          check(sim.stamina(c) >= EX.slowest - 1e-9 && sim.stamina(c) <= 1, 'killing speed out of range');
          if (b) {
            check(Math.abs(c.tired - b.tired) <= DT / Math.min(EX.rest, 16) + 1e-9, 'tiredness jumped');
            check(!b.scarred || c.scarred, 'a cell forgot it was exhausted');
            if (c.scarred && c.tired <= EX.scar && b.tired > EX.scar) recovered++;
          }
          before.set(c.id, { tired: c.tired, scarred: c.scarred });
        }
        for (const [id, b] of before) if (!sim.cellById.has(id)) { if (b.tired > 0.85) diedExhausted++; before.delete(id); }
        for (const g of sim.germs) {
          check(Number.isFinite(g.x + g.y + g.hp), 'germ value is not a number');
          if (g.heldBy) check(sim.cellById.has(g.heldBy), 'a germ is held by a cell that is gone');
        }
      }
      longest = Math.max(longest, sim.t);
      played++;
    }
console.log(`${played} random games, ${steps} steps checked, longest ${longest.toFixed(0)} s`);
console.log(`${exhausted} cells became exhausted, ${recovered} rested back to half, ${diedExhausted} died while exhausted, ${dismissedTired} were dismissed while tired`);
console.log(bad.size ? [...bad].map(([k, v]) => `PROBLEM: ${k} (${v} times)`).join('\n') : 'No problems found');
if (bad.size) process.exit(1);
