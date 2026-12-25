// Scripted players used by the balance simulations.
import { CELLS, CELL_TUNING, GERMS } from '../src/data/content';
import { tiredStage, type Cell, type Germ, type Sim } from '../src/core/sim';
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
  return sim.cells.filter((c) => c.type === type && !c.dead && !c.resident);
}

/**
 * When the average and expert bots send a fresh killer: "early" as soon as one looks tired, "late"
 * (the normal habit) once it is exhausted, or "never" (they don't notice tiredness at all).
 */
export type RelayHabit = 'early' | 'late' | 'never';
let habit: RelayHabit = 'late';
export function setRelayHabit(h: RelayHabit = 'late') {
  habit = h;
}

/** Cells of this type that still have fight in them, as this player sees it. */
function fit(sim: Sim, type: CellType): Cell[] {
  const limit = habit === 'early' ? 1 : habit === 'never' ? 3 : 2;
  return alive(sim, type).filter((c) => tiredStage(c) < limit);
}

// ------------------------------------------------------------------ what counters what

/** Germs whose antigen is worth B cells: the advice the levels give. */
const AB_TYPES: GermType[] = ['encapsulated', 'toxin', 'virus', 'flu', 'fluDrift', 'herpes', 'hiv', 'merozoite', 'fluke'];

const probes = new Map<CellType, Cell>();
/** Can a cell of this type hurt this germ? (Asks the sim with a stand-in cell.) */
function canHit(sim: Sim, type: CellType, g: Germ): boolean {
  let p = probes.get(type);
  if (!p) {
    p = { type, state: 'go', antigen: null } as unknown as Cell;
    probes.set(type, p);
  }
  return sim.canAffect(p, g);
}

function isWorm(g: Germ) {
  return GERMS[g.type].kind === 'parasite' && !!GERMS[g.type].big;
}

/** The specialist cells' targets. */
function killerTargets(sim: Sim, list: Germ[]) {
  return list.filter((g) => sim.killerSees(g) > 0);
}
function nkTargets(list: Germ[]) {
  return list.filter((g) => g.type === 'hidden' || g.type === 'stealthTumor');
}

/** Do the eosinophils out there have enough granules left for the worms? */
function eosShort(sim: Sim, worms: Germ[], margin = 1.1) {
  const need = worms.reduce((a, g) => a + g.hp, 0);
  const cap = alive(sim, 'eosinophil').reduce((a, c) => a + c.charges, 0) * CELL_TUNING.eosinophil.damage * sim.hpMul * 1.3;
  return cap < need * margin;
}

/** Where to send a cell to deal with this germ: right at it if it is stuck to the wall. */
function aimAt(sim: Sim, g: Germ, speed: number) {
  return g.wall ? { x: g.x, y: g.y } : meetingPoint(sim, g, speed);
}

/** The germ in `list` with the most others of `list` around it, nearer the organ breaking ties. */
function densest(sim: Sim, list: Germ[], r = 220): Germ {
  let best = list[0];
  let bs = -Infinity;
  for (const g of list.slice(0, 12)) {
    const sc = countNear(list, g.x, g.y, r) + progress(sim, g);
    if (sc > bs) {
      bs = sc;
      best = g;
    }
  }
  return best;
}

/** Is there a regulatory T cell whose glow already covers (x, y)? */
function tregCovers(sim: Sim, x: number, y: number, k = 0.8) {
  return sim.cells.some((c) => {
    if (c.type !== 'treg' || c.dead) return false;
    const R = sim.tregRadius(c) * k;
    return (c.ax - x) ** 2 + (c.ay - y) ** 2 < R * R || (c.x - x) ** 2 + (c.y - y) ** 2 < R * R;
  });
}

/** Where a regulatory T cell is needed most, if anywhere: uncovered sensitised mast cells, rogue T cells, inflamed fighting. */
function tregSpot(sim: Sim, sorted: Germ[]): { x: number; y: number } | null {
  if (sorted.some((g) => g.type === 'pollen')) {
    // the uncovered mast cell the allergen will reach first
    const masts = sim.cells.filter((c) => c.resident && c.type === 'mast' && !c.dead).sort((a, b) => b.x - a.x);
    for (const m of masts) if (!tregCovers(sim, m.x, m.y)) return { x: m.x, y: m.y };
  }
  const autos = sorted.filter((g) => g.type === 'autoT' && g.suppressed <= 0);
  if (autos.length) {
    const m = meetingPoint(sim, autos[0], CELLS.treg.speed);
    if (!tregCovers(sim, m.x, m.y, 0.9)) return m;
  }
  if (sim.inflamOn && sim.inflam > 35) {
    const hot = sim.cells.filter((c) => !c.dead && !c.resident && (c.type === 'neutrophil' || c.type === 'mast' || c.type === 'eosinophil'));
    if (hot.length) {
      const x = hot.reduce((a, c) => a + c.x, 0) / hot.length;
      const y = hot.reduce((a, c) => a + c.y, 0) / hot.length;
      if (!tregCovers(sim, x, y)) return { x, y };
    }
  }
  return null;
}

/** How much of the front of the infection this cell type can do something about (0..1). */
function usefulness(sim: Sim, t: CellType, front: Germ[]): number {
  if (!front.length) return 1;
  if (t === 'mast' || t === 'helperT' || t === 'dendritic') return 1;
  if (t === 'treg') return tregSpot(sim, front) ? 1 : 0.1;
  let n = 0;
  for (const g of front) if (canHit(sim, t, g)) n++;
  return Math.max(0.1, n / front.length);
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
      const newLevel = sim.level.world > 1;
      // the tutorial's advice for antigens, followed late and not every time
      if (roster.includes('dendritic') && (roster.includes('bcell') || roster.includes('killerT')) && rng.chance(0.6)) {
        const types = newLevel ? [...AB_TYPES, ...sim.mhcAntigens.filter((a) => !AB_TYPES.includes(a))] : (['encapsulated', 'toxin'] as GermType[]);
        for (const t of types) {
          const ofType = free.filter((g) => sim.agOf(g) === t);
          if (ofType.length < (newLevel ? 1 : 2) || !sim.antigens.includes(t)) continue;
          if (sim.antigen[t] + sim.pending[t] < 1) {
            const g = rng.pick(ofType);
            if (trySpawn(sim, 'dendritic', g.x + rng.range(-80, 80), g.y + rng.range(-80, 80))) return;
            continue;
          }
          if (roster.includes('bcell') && AB_TYPES.includes(t) && sim.antigen[t] >= 1 && alive(sim, 'bcell').filter((b) => b.antigen === t).length < 1) {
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
      // the new cells, each when the level's advice points at it
      // sends it, or sometimes waits for it rather than spending the ATP elsewhere
      const sendOrSave = (type: CellType, x: number, y: number, wait: number): boolean => {
        if (trySpawn(sim, type, x, y)) return true;
        const b = sim.canSpawn(type);
        return (b === 'atp' || b === 'recharging') && rng.chance(wait);
      };
      if (newLevel && rng.chance(0.5)) {
        const kt = roster.includes('killerT') && sim.killerReady() ? killerTargets(sim, free) : [];
        if (kt.length && alive(sim, 'killerT').length < Math.ceil(kt.length / 3)) {
          const g = rng.pick(kt.slice(0, 4));
          if (sendOrSave('killerT', g.x + rng.range(-60, 60), g.y + rng.range(-60, 60), 0.5)) return;
        }
        const nk = roster.includes('nk') ? nkTargets(free) : [];
        if (nk.length && alive(sim, 'nk').length < Math.ceil(nk.length / 3)) {
          const g = rng.pick(nk.slice(0, 4));
          if (sendOrSave('nk', g.x + rng.range(-60, 60), g.y + rng.range(-60, 60), 0.5)) return;
        }
        const worms = roster.includes('eosinophil') ? free.filter(isWorm) : [];
        if (worms.length && eosShort(sim, worms, 0.9)) {
          const g = rng.pick(worms);
          if (sendOrSave('eosinophil', g.x - rng.range(0, 140), g.y + rng.range(-60, 60), 0.4)) return;
        }
        if (roster.includes('treg') && rng.chance(0.7)) {
          const spot = tregSpot(sim, free);
          if (spot && sendOrSave('treg', spot.x + rng.range(-70, 70), spot.y + rng.range(-50, 50), 0.4)) return;
        }
      }
      const front = newLevel ? free.slice(0, 6) : [];
      const options: [CellType, number][] = [];
      for (const t of roster) {
        if (t === 'bcell' || t === 'dendritic' || t === 'helperT') continue;
        if (t === 'mast' && free.length < 5) continue;
        if (t === 'mast' && sim.inflamOn) continue;
        const w = t === 'neutrophil' ? 3 : t === 'macrophage' ? 2 : 1;
        options.push([t, newLevel ? w * usefulness(sim, t, front) : w]);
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
      if (rng.chance(newLevel ? 0.6 : 0.35)) return;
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
            const ag = sim.antigens.find((g) => sim.antigen[g] > 0);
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
        const newLevel = sim.level.world > 1;
        const adaptive = roster.includes('dendritic') && roster.includes('bcell');
        const killerLevel = roster.includes('dendritic') && roster.includes('killerT');
        // in the later worlds, the specialist a decent player would be saving up for right now
        const want = new Set<CellType>();
        if (newLevel) {
          if (adaptive)
            for (const t of AB_TYPES)
              if (sim.antigens.includes(t) && sim.antigen[t] >= 1 && free.some((g) => sim.agOf(g) === t) && !alive(sim, 'bcell').some((b) => b.antigen === t)) want.add('bcell');
          if (roster.includes('killerT') && sim.killerReady()) {
            const kt = killerTargets(sim, free);
            if (kt.length && fit(sim, 'killerT').length < Math.min(4, Math.ceil(kt.length / 3))) want.add('killerT');
          }
          if (roster.includes('nk')) {
            const nk = nkTargets(free);
            if (nk.length && fit(sim, 'nk').length < Math.min(3, Math.ceil(nk.length / 3))) want.add('nk');
          }
          if (roster.includes('eosinophil')) {
            const worms = free.filter(isWorm);
            if (worms.length && eosShort(sim, worms)) want.add('eosinophil');
          }
        }
        const wantCost = Math.max(0, ...[...want].map((t) => CELLS[t].cost));
        const urgent = progress(sim, free[0]) > 0.8;
        // the tutorial's advice: antigen first, then B cells (and killer T cells)
        if ((adaptive || killerLevel) && rng.chance(0.5)) {
          const types = newLevel ? [...AB_TYPES, ...sim.mhcAntigens.filter((a) => !AB_TYPES.includes(a))] : (['encapsulated', 'toxin'] as GermType[]);
          for (const t of types) {
            const ofType = free.filter((g) => sim.agOf(g) === t);
            if (!ofType.length || !sim.antigens.includes(t)) continue;
            if (sim.antigen[t] + sim.pending[t] < 1) {
              const g = rng.pick(ofType);
              if (trySpawn(sim, 'dendritic', g.x + rng.range(-60, 60), g.y + rng.range(-60, 60))) return;
              continue;
            }
            if (!adaptive || !AB_TYPES.includes(t)) continue;
            const want = 1 + (ofType.length > 8 ? 1 : 0);
            if (sim.antigen[t] >= 1 && alive(sim, 'bcell').filter((b) => b.antigen === t).length < want) {
              const g = ofType[0];
              if (trySpawn(sim, 'bcell', g.x - rng.range(80, 220), g.y + rng.range(-60, 60), t)) return;
              // usually saves up for it rather than spending the ATP elsewhere
              if (sim.atp < CELLS.bcell.cost && (sim.cooldown.bcell ?? 0) < 6 && rng.chance(0.7)) return;
            }
          }
        }
        // the new cells, when the level's advice points at them
        // sends it, or usually waits for it rather than spending the ATP elsewhere
        const sendOrSave = (type: CellType, x: number, y: number, wait = 0.6): boolean => {
          if (trySpawn(sim, type, x, y)) return true;
          const b = sim.canSpawn(type);
          return (b === 'atp' || b === 'recharging') && rng.chance(wait);
        };
        if (newLevel && rng.chance(0.65)) {
          const kt = roster.includes('killerT') && sim.killerReady() ? killerTargets(sim, free) : [];
          if (kt.length && fit(sim, 'killerT').length < Math.min(4, Math.ceil(kt.length / 3))) {
            const g = densest(sim, kt);
            const m = aimAt(sim, g, CELLS.killerT.speed);
            if (sendOrSave('killerT', m.x + rng.range(-50, 50), m.y + rng.range(-50, 50))) return;
          }
          const nk = roster.includes('nk') ? nkTargets(free) : [];
          if (nk.length && fit(sim, 'nk').length < Math.min(3, Math.ceil(nk.length / 3))) {
            const g = densest(sim, nk);
            const m = aimAt(sim, g, CELLS.nk.speed);
            if (sendOrSave('nk', m.x + rng.range(-50, 50), m.y + rng.range(-50, 50))) return;
          }
          const worms = roster.includes('eosinophil') ? free.filter(isWorm) : [];
          if (worms.length && eosShort(sim, worms)) {
            const m = meetingPoint(sim, worms[0], CELLS.eosinophil.speed);
            if (sendOrSave('eosinophil', m.x + rng.range(-60, 60), m.y + rng.range(-50, 50), 0.5)) return;
          }
          if (roster.includes('treg')) {
            const spot = tregSpot(sim, free);
            if (spot && sendOrSave('treg', spot.x + rng.range(-50, 50), spot.y + rng.range(-40, 40), 0.5)) return;
          }
        }
        // a helper T cell or two beside the cells it boosts, as the tutorial suggests
        if (newLevel && roster.includes('helperT') && rng.chance(0.4)) {
          const helped = sim.cells.filter((c) => !c.dead && !c.resident && (c.type === 'bcell' || c.type === 'killerT' || c.type === 'eosinophil'));
          if (helped.length && alive(sim, 'helperT').length < (helped.length >= 3 ? 2 : 1)) {
            const c = rng.pick(helped);
            if (trySpawn(sim, 'helperT', c.x + rng.range(-60, 60), c.y + rng.range(-60, 60))) return;
          }
        }
        // otherwise react to whatever is closest to the organ
        const g = free[Math.min(free.length - 1, rng.int(0, 2))];
        const aimX = g.x - rng.range(0, 160);
        const aimY = g.y + rng.range(-90, 90);
        const front = newLevel ? free.slice(0, 6) : [];
        const options: [CellType, number][] = [];
        for (const t of roster) {
          if (t === 'bcell' || (t === 'dendritic' && (adaptive || (newLevel && killerLevel)))) continue;
          if (newLevel && t === 'helperT') continue;
          const b = sim.canSpawn(t);
          if (newLevel ? b !== null && b !== 'atp' && b !== 'recharging' : b !== null) continue;
          if (newLevel && t === 'mast' && sim.inflamOn) continue;
          const w = t === 'neutrophil' ? 4 : t === 'macrophage' ? 2 : 1;
          options.push([t, newLevel ? w * usefulness(sim, t, front) : w]);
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
        // in the later worlds it keeps the ATP for a specialist it is waiting on, unless a germ is close
        if (newLevel && wantCost && !want.has(pick) && !urgent && sim.atp - CELLS[pick].cost < wantCost && rng.chance(0.7)) return;
        // and saves up for the card it wants rather than tapping another
        if (newLevel && sim.canSpawn(pick) !== null) return;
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
      const newLevel = sim.level.world > 1;
      const phagos = sim.cells.filter((c) => (c.type === 'neutrophil' || c.type === 'macrophage') && c.life - c.age > 4);
      const sorted = [...free].sort((a, b) => progress(sim, b) - progress(sim, a));
      let reserve = 0;
      const emergencyNow = () => sorted.length > 0 && progress(sim, sorted[0]) > 0.72;
      const spendableNow = (cost: number) => emergencyNow() || sim.atp - cost >= reserve;

      // 1. adaptive response: antigen first, then B cells (and killer T cells)
      if (roster.includes('dendritic') && (roster.includes('bcell') || roster.includes('killerT'))) {
        const types = newLevel ? [...AB_TYPES, ...sim.mhcAntigens.filter((a) => !AB_TYPES.includes(a))] : (['encapsulated', 'toxin'] as GermType[]);
        for (const t of types) {
          const ofType = sorted.filter((g) => sim.agOf(g) === t);
          const n = ofType.length;
          if (n < (newLevel ? 1 : 2) || !sim.antigens.includes(t)) continue;
          if (sim.antigen[t] + sim.pending[t] < 1) {
            if (sim.canSpawn('dendritic') === null) {
              const g = ofType[0];
              if (trySpawn(sim, 'dendritic', g.x, g.y)) return;
            }
            reserve = Math.max(reserve, CELLS.dendritic.cost);
            continue;
          }
          if (sim.antigen[t] < 1 || !roster.includes('bcell') || !AB_TYPES.includes(t)) continue;
          const targets = newLevel ? ofType.filter((g) => sim.abMatch(t, g) > 0) : ofType;
          if (targets.length < (newLevel ? 1 : 0)) continue;
          const have = alive(sim, 'bcell').filter((b) => b.antigen === t).length;
          const desired = Math.min(3, 1 + Math.floor(targets.length / 7));
          if (have < desired) {
            if (sim.canSpawn('bcell', t) === null) {
              // stand where the antibodies can reach the most germs of this type
              let bx = 0;
              let by = 0;
              let bestN = -1;
              for (const g of targets.slice(0, 12)) {
                const path = sim.vessel.paths[g.path];
                sim.vessel.point(g.path, Math.min(path.endS - 170, g.s + 120), 0, tmp);
                const n = countNear(targets, tmp.x, tmp.y, 290) + progress(sim, g);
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
          const g = sorted.find((x) => {
            const a = sim.agOf(x);
            return !!a && a !== 'bacteria' && a !== 'yeast' && a !== 'spore' && sim.antigen[a] + sim.pending[a] < 3;
          });
          if (g && trySpawn(sim, 'dendritic', g.x, g.y)) return;
        }
      }

      // 1b. the specialists: killer T and NK cells, eosinophils, regulatory T cells
      if (newLevel) {
        const special = (type: CellType, targets: Germ[], want: number, save = true): boolean => {
          if (!targets.length || fit(sim, type).length >= want) return false;
          if (sim.canSpawn(type) === null && spendableNow(CELLS[type].cost)) {
            const m = type === 'eosinophil' ? meetingPoint(sim, targets[0], CELLS[type].speed) : aimAt(sim, densest(sim, targets), CELLS[type].speed);
            if (trySpawn(sim, type, m.x, m.y)) return true;
          }
          if (save && (sim.cooldown[type] ?? 0) < 5) reserve = Math.max(reserve, CELLS[type].cost);
          return false;
        };
        if (roster.includes('killerT') && sim.killerReady()) {
          const kt = killerTargets(sim, sorted);
          if (special('killerT', kt, Math.min(4, Math.ceil(kt.length / 3)))) return;
        }
        if (roster.includes('nk')) {
          const nk = nkTargets(sorted);
          if (special('nk', nk, Math.min(3, Math.ceil(nk.length / 3)))) return;
        }
        if (roster.includes('eosinophil')) {
          const worms = sorted.filter(isWorm);
          if (worms.length && eosShort(sim, worms) && special('eosinophil', worms, 99, eosShort(sim, worms, 0.5))) return;
        }
        if (roster.includes('treg') && sim.canSpawn('treg') === null && spendableNow(CELLS.treg.cost)) {
          const spot = tregSpot(sim, sorted);
          if (spot && trySpawn(sim, 'treg', spot.x, spot.y)) return;
        }
      }
      const emergency = emergencyNow();
      const spendable = (cost: number) => emergency || sim.atp - cost >= reserve;

      // 2. one helper T near the fighters (well away from HIV, which infects it)
      if (roster.includes('helperT') && sim.canSpawn('helperT') === null && alive(sim, 'helperT').length === 0 && spendable(CELLS.helperT.cost)) {
        // the helper T finds the fighters itself once it is near them: send it to the B cells
        const bs = sim.cells.filter((c) => (c.type === 'bcell' || (newLevel && (c.type === 'killerT' || c.type === 'eosinophil'))) && !c.resident && c.life - c.age > 25);
        if (bs.length >= +(process.env.HT_N ?? 1)) {
          const hx = bs.reduce((a, c) => a + c.ax, 0) / bs.length;
          const hy = bs.reduce((a, c) => a + c.ay, 0) / bs.length;
          const hivNear = newLevel && free.some((g) => g.type === 'hiv' && g.neutralized <= 0 && (g.x - hx) ** 2 + (g.y - hy) ** 2 < 450 * 450);
          if (!hivNear && trySpawn(sim, 'helperT', hx, hy)) return;
        }
      }
      if (!free.length) return;
      // 3. mast cell on big crowds (not while inflammation is a danger)
      if (roster.includes('mast') && !(sim.inflamOn && sim.inflam > 25) && sim.canSpawn('mast') === null && spendable(CELLS.mast.cost)) {
        for (const g of sorted.slice(0, 8)) {
          if (g.wall) continue;
          if (countNear(free, g.x, g.y, 150) >= +(process.env.MAST_N ?? 6)) {
            const m = meetingPoint(sim, g, CELLS.mast.speed);
            if (countNear(alive(sim, 'mast'), m.x, m.y, 220) === 0 && trySpawn(sim, 'mast', m.x, m.y)) return;
          }
        }
      }
      // 4. phagocytes: hit the front clusters that have the fewest defenders
      const phRoster = roster.includes('neutrophil') || roster.includes('macrophage');
      // (worms are the eosinophils' job when there are eosinophils)
      const phFree = newLevel
        ? free.filter((g) => (canHit(sim, 'neutrophil', g) || canHit(sim, 'macrophage', g)) && !(isWorm(g) && roster.includes('eosinophil')))
        : free;
      const phSorted = newLevel ? sorted.filter((g) => phFree.includes(g)) : sorted;
      if (phRoster && phFree.length) {
        let best: Germ | null = null;
        let bestScore = -Infinity;
        let bestAttackers = 0;
        let bestToxic = false;
        let bestMacOnly = false;
        let bestNoNeut = false;
        for (const g of phSorted.slice(0, 8)) {
          const near = phFree.filter((o) => (o.x - g.x) ** 2 + (o.y - g.y) ** 2 <= 170 * 170);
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
            bestMacOnly = newLevel && near.some((o) => !canHit(sim, 'neutrophil', o) && canHit(sim, 'macrophage', o));
            bestNoNeut = newLevel && sim.inflamOn && near.some((o) => o.type === 'pollen');
          }
        }
        if (process.env.MAST_RES && roster.includes('mast') && (sim.cooldown.mast ?? 0) < 4) reserve = Math.max(reserve, CELLS.mast.cost);
        const surplus = sim.atp - reserve > 170;
        if (best && (bestScore > 0 || surplus)) {
          const path = sim.vessel.paths[best.path];
          if (best.wall) {
            tmp.x = best.x;
            tmp.y = best.y;
          } else sim.vessel.point(best.path, Math.min(path.endS - 60, best.s + 90), best.d * 0.7, tmp);
          const ax = tmp.x;
          const ay = tmp.y;
          const wantMac = roster.includes('macrophage') && (bestAttackers >= 4 || bestToxic || bestMacOnly || bestNoNeut);
          if (wantMac && spendable(CELLS.macrophage.cost) && trySpawn(sim, 'macrophage', ax, ay)) return;
          if (!(bestToxic && wantMac) && !bestMacOnly && !bestNoNeut && spendable(CELLS.neutrophil.cost) && trySpawn(sim, 'neutrophil', ax, ay)) return;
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
