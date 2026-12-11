// Scripted players used by the balance simulations.
import { CELLS } from '../src/data/content';
import type { Cell, Germ, Sim } from '../src/core/sim';
import { Rng } from '../src/core/rng';
import type { CellType, GermType } from '../src/core/types';

export type BotKind = 'expert' | 'average' | 'casual' | 'spammer';

export interface Bot {
  kind: BotKind;
  /** Seconds of game time between decisions. */
  every: number;
  act(sim: Sim): void;
}

const tmp = { x: 0, y: 0 };

function progress(sim: Sim, g: Germ) {
  return g.s / sim.vessel.paths[g.path].endS;
}

/** Where a cell sent now would meet this germ (germ swims left, cell swims right). */
function meetingPoint(sim: Sim, g: Germ, cellSpeed: number) {
  const v = sim.vessel;
  const path = v.paths[g.path];
  const main = v.paths[0];
  v.point(0, main.endS - 30, 0, tmp);
  const ox = tmp.x;
  const oy = tmp.y;
  for (let s = g.s; s < path.endS - 40; s += 20) {
    const tg = (s - g.s) / Math.max(10, g.speed);
    v.point(g.path, s, g.d * 0.6, tmp);
    const tc = Math.hypot(tmp.x - ox, tmp.y - oy) / cellSpeed + 0.6;
    if (tc <= tg) return { x: tmp.x, y: tmp.y };
  }
  v.point(g.path, Math.max(0, path.endS - 120), 0, tmp);
  return { x: tmp.x, y: tmp.y };
}

function alive(sim: Sim, type: CellType): Cell[] {
  return sim.cells.filter((c) => c.type === type && !c.dead);
}

function trySpawn(sim: Sim, type: CellType, x: number | null, y: number | null, antigen?: GermType): boolean {
  if (sim.canSpawn(type, antigen) !== null) return false;
  if (x !== null && y !== null) {
    if (!sim.setSignal(x, y)) {
      sim.vessel.clamp(x, y, 30, tmp);
      if (!sim.setSignal(tmp.x, tmp.y)) sim.clearSignal();
    }
  } else sim.clearSignal();
  return !!sim.spawn(type, antigen);
}

function countNear(list: { x: number; y: number }[], x: number, y: number, r: number) {
  let n = 0;
  for (const o of list) if ((o.x - x) ** 2 + (o.y - y) ** 2 <= r * r) n++;
  return n;
}

/**
 * A first-time human, modelled pessimistically. Every few seconds (and sometimes much
 * longer, while reading a popup or the guide) it places a signal and taps a card. It aims
 * roughly at the germs closest to the organ, often falls back to guarding the organ itself,
 * sometimes just taps a card without a signal, picks cards loosely, saves up only now and
 * then, never upgrades and never focuses a germ. It follows the tutorial's advice about
 * dendritic cells and B cells, but late and not every time.
 */
function makeCasual(seed: number): Bot {
  const rng = new Rng(seed * 104729 + 3);
  let nextAt = 3 + rng.range(0, 3);
  return {
    kind: 'casual',
    every: 0.5,
    act(sim) {
      if (sim.t < nextAt) return;
      nextAt = sim.t + rng.range(2, 4.5) + (rng.chance(0.1) ? rng.range(6, 10) : 0);
      const free = sim.germs.filter((g) => !g.heldBy);
      if (!free.length) return;
      free.sort((a, b) => progress(sim, b) - progress(sim, a));
      const roster = sim.level.roster;
      const main = sim.vessel.paths[0];
      // where to send the next cell
      const where = (): [number | null, number | null] => {
        const r = rng.range(0, 1);
        if (r < 0.55) {
          const g = free[Math.min(free.length - 1, rng.int(0, 3))];
          return [g.x - rng.range(0, 120), g.y + rng.range(-80, 80)];
        }
        if (r < 0.85) {
          // guard the organ
          const s = main.endS - rng.range(250, 500);
          sim.vessel.point(0, s, rng.range(-0.6, 0.6) * main.hw[sim.vessel.index(0, s)], tmp);
          return [tmp.x, tmp.y];
        }
        return [null, null];
      };
      // the tutorial's advice for capsules and toxins, followed late and not every time
      if (roster.includes('dendritic') && roster.includes('bcell') && rng.chance(0.6)) {
        for (const t of ['encapsulated', 'toxin'] as GermType[]) {
          const ofType = free.filter((g) => g.type === t);
          if (ofType.length < 2 || !sim.level.germs.includes(t)) continue;
          if (sim.antigen[t] + sim.pending[t] < 1) {
            const g = rng.pick(ofType);
            if (trySpawn(sim, 'dendritic', g.x + rng.range(-80, 80), g.y + rng.range(-80, 80))) return;
            continue;
          }
          if (sim.antigen[t] >= 1 && alive(sim, 'bcell').filter((b) => b.antigen === t).length < 1) {
            const [x, y] = where();
            if (trySpawn(sim, 'bcell', x, y, t)) return;
            if (sim.atp < CELLS.bcell.cost && rng.chance(0.5)) return; // saving up for it
          }
        }
        if (roster.includes('helperT') && alive(sim, 'bcell').length && !alive(sim, 'helperT').length && rng.chance(0.3)) {
          const b = rng.pick(alive(sim, 'bcell'));
          if (trySpawn(sim, 'helperT', b.ax, b.ay)) return;
        }
      }
      const options: [CellType, number][] = [];
      for (const t of roster) {
        if (t === 'bcell' || t === 'dendritic' || t === 'helperT') continue;
        if (t === 'mast' && free.length < 5) continue;
        const w = t === 'neutrophil' ? 3 : t === 'macrophage' ? 2 : 1;
        options.push([t, w]);
      }
      if (!options.length) return;
      const tot = options.reduce((a, o) => a + o[1], 0);
      let r = rng.range(0, tot);
      let pick = options[0][0];
      for (const [t, wgt] of options) {
        r -= wgt;
        if (r <= 0) {
          pick = t;
          break;
        }
      }
      const [x, y] = where();
      if (trySpawn(sim, pick, x, y)) return;
      // the card it wanted isn't ready: usually it taps whatever is, sometimes it waits
      if (rng.chance(0.35)) return;
      for (const [t] of options) if (t !== pick && trySpawn(sim, t, x, y)) return;
    },
  };
}

export function makeBot(kind: BotKind, seed: number): Bot {
  const rng = new Rng(seed * 7919 + 17);
  if (kind === 'casual') return makeCasual(seed);
  if (kind === 'spammer') {
    return {
      kind,
      every: 0.5,
      act(sim) {
        const order = [...sim.level.roster].sort((a, b) => CELLS[a].cost - CELLS[b].cost);
        for (const t of order) {
          if (t === 'bcell') {
            const ag = sim.level.germs.find((g) => sim.antigen[g] > 0);
            if (ag && trySpawn(sim, t, null, null, ag)) return;
            continue;
          }
          if (trySpawn(sim, t, null, null)) return;
        }
      },
    };
  }
  if (kind === 'average') {
    // A novice who follows the game's advice, slowly and with sloppy aim.
    return {
      kind,
      every: 1.0,
      act(sim) {
        if (rng.chance(0.3)) return;
        const free = sim.germs.filter((g) => !g.heldBy);
        if (!free.length) return;
        free.sort((a, b) => progress(sim, b) - progress(sim, a));
        const roster = sim.level.roster;
        const adaptive = roster.includes('dendritic') && roster.includes('bcell');
        // the tutorial's advice for capsules and toxins: antigen first, then B cells
        if (adaptive && rng.chance(0.5)) {
          for (const t of ['encapsulated', 'toxin'] as GermType[]) {
            const ofType = free.filter((g) => g.type === t);
            if (!ofType.length || !sim.level.germs.includes(t)) continue;
            if (sim.antigen[t] + sim.pending[t] < 1) {
              const g = rng.pick(ofType);
              if (trySpawn(sim, 'dendritic', g.x + rng.range(-60, 60), g.y + rng.range(-60, 60))) return;
              continue;
            }
            const want = 1 + (ofType.length > 8 ? 1 : 0);
            if (sim.antigen[t] >= 1 && alive(sim, 'bcell').filter((b) => b.antigen === t).length < want) {
              const g = ofType[0];
              if (trySpawn(sim, 'bcell', g.x - rng.range(80, 220), g.y + rng.range(-60, 60), t)) return;
              // usually saves up for it rather than spending the ATP elsewhere
              if (sim.atp < CELLS.bcell.cost && (sim.cooldown.bcell ?? 0) < 6 && rng.chance(0.7)) return;
            }
          }
        }
        // otherwise react to whatever is closest to the organ
        const g = free[Math.min(free.length - 1, rng.int(0, 2))];
        const aimX = g.x - rng.range(0, 160);
        const aimY = g.y + rng.range(-90, 90);
        const options: [CellType, number][] = [];
        for (const t of roster) {
          if (t === 'bcell' || (t === 'dendritic' && adaptive)) continue;
          if (sim.canSpawn(t) !== null) continue;
          const w = t === 'neutrophil' ? 4 : t === 'macrophage' ? 2 : 1;
          options.push([t, w]);
        }
        if (!options.length) return;
        const tot = options.reduce((a, o) => a + o[1], 0);
        let r = rng.range(0, tot);
        let pick = options[0][0];
        for (const [t, wgt] of options) {
          r -= wgt;
          if (r <= 0) {
            pick = t;
            break;
          }
        }
        trySpawn(sim, pick, aimX, aimY);
        if (sim.atp > 260 && rng.chance(0.1)) {
          const ups = sim.cells.filter((c) => sim.upgradeCost(c) !== null);
          if (ups.length) sim.upgrade(rng.pick(ups).id);
        }
      },
    };
  }
  // expert
  return {
    kind,
    every: +(process.env.EXP_EVERY ?? 0.25),
    act(sim) {
      const free = sim.germs.filter((g) => !g.heldBy);
      const roster = sim.level.roster;
      const phagos = sim.cells.filter((c) => (c.type === 'neutrophil' || c.type === 'macrophage') && c.life - c.age > 4);
      const sorted = [...free].sort((a, b) => progress(sim, b) - progress(sim, a));
      let reserve = 0;

      // 1. adaptive response against capsules and toxins: antigen first, then B cells
      if (roster.includes('dendritic') && roster.includes('bcell')) {
        for (const t of ['encapsulated', 'toxin'] as GermType[]) {
          const ofType = sorted.filter((g) => g.type === t);
          const n = ofType.length;
          if (n < 2) continue;
          if (sim.antigen[t] + sim.pending[t] < 1) {
            if (sim.canSpawn('dendritic') === null) {
              const g = ofType[0];
              if (trySpawn(sim, 'dendritic', g.x, g.y)) return;
            }
            reserve = Math.max(reserve, CELLS.dendritic.cost);
            continue;
          }
          if (sim.antigen[t] < 1) continue;
          const have = alive(sim, 'bcell').filter((b) => b.antigen === t).length;
          const desired = Math.min(3, 1 + Math.floor(n / 7));
          if (have < desired) {
            if (sim.canSpawn('bcell', t) === null) {
              // stand where the antibodies can reach the most germs of this type
              let bx = 0;
              let by = 0;
              let bestN = -1;
              for (const g of ofType.slice(0, 12)) {
                const path = sim.vessel.paths[g.path];
                sim.vessel.point(g.path, Math.min(path.endS - 170, g.s + 120), 0, tmp);
                const n = countNear(ofType, tmp.x, tmp.y, 290) + progress(sim, g);
                if (n > bestN) {
                  bestN = n;
                  bx = tmp.x;
                  by = tmp.y;
                }
              }
              if (trySpawn(sim, 'bcell', bx, by, t)) return;
            }
            if ((sim.cooldown.bcell ?? 0) < 8) reserve = Math.max(reserve, CELLS.bcell.cost);
          }
        }
        // spare energy: raise antigen levels further
        if (sim.atp - reserve > 260 && sim.canSpawn('dendritic') === null) {
          const g = sorted.find((x) => x.type !== 'bacteria' && sim.antigen[x.type] + sim.pending[x.type] < 3);
          if (g && trySpawn(sim, 'dendritic', g.x, g.y)) return;
        }
      }
      const emergency = sorted.length > 0 && progress(sim, sorted[0]) > 0.72;
      const spendable = (cost: number) => emergency || sim.atp - cost >= reserve;

      // 2. one helper T near the fighters
      if (roster.includes('helperT') && sim.canSpawn('helperT') === null && alive(sim, 'helperT').length === 0 && spendable(CELLS.helperT.cost)) {
        // the helper T finds the fighters itself once it is near them: send it to the B cells
        const bs = sim.cells.filter((c) => c.type === 'bcell' && c.life - c.age > 25);
        if (bs.length >= +(process.env.HT_N ?? 1)) {
          const hx = bs.reduce((a, c) => a + c.ax, 0) / bs.length;
          const hy = bs.reduce((a, c) => a + c.ay, 0) / bs.length;
          if (trySpawn(sim, 'helperT', hx, hy)) return;
        }
      }
      if (!free.length) return;
      // 3. mast cell on big crowds
      if (roster.includes('mast') && sim.canSpawn('mast') === null && spendable(CELLS.mast.cost)) {
        for (const g of sorted.slice(0, 8)) {
          if (countNear(free, g.x, g.y, 150) >= +(process.env.MAST_N ?? 6)) {
            const m = meetingPoint(sim, g, CELLS.mast.speed);
            if (countNear(alive(sim, 'mast'), m.x, m.y, 220) === 0 && trySpawn(sim, 'mast', m.x, m.y)) return;
          }
        }
      }
      // 4. phagocytes: hit the front clusters that have the fewest defenders
      {
        let best: Germ | null = null;
        let bestScore = -Infinity;
        let bestAttackers = 0;
        let bestToxic = false;
        for (const g of sorted.slice(0, 8)) {
          const near = free.filter((o) => (o.x - g.x) ** 2 + (o.y - g.y) ** 2 <= 170 * 170);
          let defense = 0;
          for (const c of phagos) {
            const close = (c.x - g.x) ** 2 + (c.y - g.y) ** 2 < 200 * 200 || (c.ax - g.x) ** 2 + (c.ay - g.y) ** 2 < 200 * 200;
            if (close) defense += c.type === 'macrophage' ? 2 : 1;
          }
          // bacteria about to divide are worth twice as much now
          const ripe = near.filter((o) => o.gen < 1 && o.divideT < 9).length;
          const score = near.length + ripe * 0.8 - defense * 2 + progress(sim, g) * 3;
          if (score > bestScore) {
            bestScore = score;
            best = g;
            bestAttackers = near.length;
            bestToxic = near.some((o) => o.type === 'toxin' && o.neutralized <= 0);
          }
        }
        if (process.env.MAST_RES && roster.includes('mast') && (sim.cooldown.mast ?? 0) < 4) reserve = Math.max(reserve, CELLS.mast.cost);
        const surplus = sim.atp - reserve > 170;
        if (best && (bestScore > 0 || surplus)) {
          const path = sim.vessel.paths[best.path];
          sim.vessel.point(best.path, Math.min(path.endS - 60, best.s + 90), best.d * 0.7, tmp);
          const ax = tmp.x;
          const ay = tmp.y;
          const wantMac = roster.includes('macrophage') && (bestAttackers >= 4 || bestToxic);
          if (wantMac && spendable(CELLS.macrophage.cost) && trySpawn(sim, 'macrophage', ax, ay)) return;
          if (!(bestToxic && wantMac) && spendable(CELLS.neutrophil.cost) && trySpawn(sim, 'neutrophil', ax, ay)) return;
          if (roster.includes('macrophage') && spendable(CELLS.macrophage.cost) && trySpawn(sim, 'macrophage', ax, ay)) return;
        }
      }
      // 5. spend surplus on upgrades
      if (sim.atp - reserve > 320) {
        const ups = sim.cells
          .filter((c) => sim.upgradeCost(c) !== null && c.life - c.age > 25 && c.type !== 'dendritic')
          .sort((a, b) => (a.type === 'bcell' ? -1 : 0) - (b.type === 'bcell' ? -1 : 0));
        if (ups.length) sim.upgrade(ups[0].id);
      }
    },
  };
}
