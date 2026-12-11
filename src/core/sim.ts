import { CELLS, CELL_TUNING as CT, DIFFICULTIES, GERMS, GERM_TUNING as GT } from '../data/content';
import { clamp, splitIntensity } from './math';
import { Rng } from './rng';
import type { CellType, DifficultyDef, DifficultyId, GermType, LevelDef } from './types';
import { Vessel } from './vessel';

export const DT = 1 / 60;
export const MAX_ANTIGEN = 3;
export const MEMORY_TAGS = 10;
const MAX_GERMS = 150;
const MAX_CELLS = 44;

export interface Germ {
  id: number;
  type: GermType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  path: number;
  s: number;
  d: number;
  dTarget: number;
  dTimer: number;
  speed: number;
  hp: number;
  maxHp: number;
  r: number;
  heldBy: number;
  opsonized: number;
  neutralized: number;
  slowT: number;
  slowF: number;
  trapT: number;
  netDmgT: number;
  divideT: number;
  gen: number;
  toxinT: number;
  flash: number;
  phase: number;
  dead: boolean;
}

export type CellState = 'go' | 'sample' | 'migrate';

export interface Cell {
  id: number;
  type: CellType;
  x: number;
  y: number;
  vx: number;
  vy: number;
  hp: number;
  maxHp: number;
  r: number;
  age: number;
  life: number;
  level: number;
  invested: number;
  ax: number;
  ay: number;
  arrived: boolean;
  target: number;
  retargetT: number;
  actT: number;
  biteT: number;
  netCheckT: number;
  held: number[];
  antigen: GermType | null;
  state: CellState;
  stateT: number;
  carryAmount: number;
  recruited: boolean;
  memory: boolean;
  buffB: number;
  buffPhago: number;
  /** Histamine bursts left (mast cells). */
  charges: number;
  /** Where a helper T is heading within its post. */
  tx: number;
  ty: number;
  flash: number;
  phase: number;
  dead: boolean;
}

export interface Antibody {
  id: number;
  x0: number;
  y0: number;
  x: number;
  y: number;
  tx: number;
  ty: number;
  target: number;
  type: GermType;
  t: number;
  dur: number;
  bulge: number;
  dmg: number;
  retargets: number;
  dead: boolean;
}

export interface Net {
  id: number;
  x: number;
  y: number;
  r: number;
  age: number;
  life: number;
  seed: number;
}

export type SimEvent =
  | { k: 'spawn'; type: CellType; x: number; y: number; recruited: boolean }
  | { k: 'cellDeath'; type: CellType; x: number; y: number; r: number; cause: 'age' | 'killed' | 'netosis' | 'dismiss' }
  | { k: 'leave'; type: CellType; x: number; y: number }
  | { k: 'germDeath'; type: GermType; x: number; y: number; r: number }
  | { k: 'engulf'; x: number; y: number }
  | { k: 'slip'; x: number; y: number }
  | { k: 'pop'; x: number; y: number; nx: number; ny: number }
  | { k: 'netosis'; x: number; y: number; r: number }
  | { k: 'histamine'; x: number; y: number; r: number }
  | { k: 'toxin'; x: number; y: number; r: number }
  | { k: 'organHit'; dmg: number; x: number; y: number }
  | { k: 'divide'; x: number; y: number }
  | { k: 'antigen'; germ: GermType; level: number }
  | { k: 'memory'; germ: GermType }
  | { k: 'wave'; index: number; big: boolean }
  | { k: 'bonus'; amount: number }
  | { k: 'upgrade'; x: number; y: number }
  | { k: 'win' }
  | { k: 'lose' };

export interface SimOptions {
  difficulty: DifficultyId;
  seed: number;
  /** Germ types the player built lasting memory against in earlier levels. */
  memory?: GermType[];
}

export type SpawnBlock = 'locked' | 'recharging' | 'atp' | 'antigen' | 'useless' | 'crowded' | null;

export type Pick = { kind: 'germ'; id: number } | { kind: 'cell'; id: number } | { kind: 'vessel' } | null;

interface QueuedSpawn {
  t: number;
  germ: GermType;
  path: number;
}

const tmp = { x: 0, y: 0 };
const way = { x: 0, y: 0 };
const aim = { x: 0, y: 0 };

export class Sim {
  level: LevelDef;
  diff: DifficultyDef;
  vessel: Vessel;
  rng: Rng;
  t = 0;
  atp: number;
  income: number;
  organHp: number;
  organMax: number;
  germs: Germ[] = [];
  cells: Cell[] = [];
  antibodies: Antibody[] = [];
  nets: Net[] = [];
  germById = new Map<number, Germ>();
  cellById = new Map<number, Cell>();
  cooldown: Partial<Record<CellType, number>> = {};
  cooldownMax: Partial<Record<CellType, number>> = {};
  antigen: Record<GermType, number> = { bacteria: 0, encapsulated: 0, toxin: 0 };
  pending: Record<GermType, number> = { bacteria: 0, encapsulated: 0, toxin: 0 };
  /** Memory star per germ type (faster, stronger B cell response). */
  star: Record<GermType, boolean> = { bacteria: false, encapsulated: false, toxin: false };
  carried: GermType[] = [];
  tags: Record<GermType, number> = { bacteria: 0, encapsulated: 0, toxin: 0 };
  signal: { x: number; y: number } | null = null;
  focusId = 0;
  waveIdx = -1;
  nextWaveAt: number;
  queue: QueuedSpawn[] = [];
  state: 'playing' | 'won' | 'lost' = 'playing';
  events: SimEvent[] = [];
  recordEvents = true;
  stats = { kills: 0, leaks: 0, cellsSent: 0, atpSpent: 0, netosis: 0, antibodies: 0, divisions: 0, spawnedGerms: 0 };
  private nextId = 1;
  private buffT = 0;
  private targetCount = new Map<number, number>();
  private hpMul: number;
  private countMul: number;

  constructor(level: LevelDef, opts: SimOptions) {
    this.level = level;
    this.diff = DIFFICULTIES[opts.difficulty];
    this.rng = new Rng(opts.seed);
    this.vessel = Vessel.forLevel(level.id, level.paths);
    this.atp = Math.round(level.startAtp * this.diff.startAtp);
    this.income = level.income * this.diff.income;
    this.organMax = Math.round(100 * this.diff.organ);
    this.organHp = this.organMax;
    this.nextWaveAt = level.firstDelay;
    const extra = splitIntensity(level.diffScale?.[opts.difficulty] ?? 1);
    this.hpMul = this.diff.hp * level.toughness * extra.toughness;
    this.countMul = this.diff.count * level.pressure * extra.pressure;
    for (const c of level.roster) {
      this.cooldown[c] = 0;
      this.cooldownMax[c] = 1;
    }
    if (level.roster.includes('bcell') && opts.memory) {
      for (const gt of level.germs) {
        if (opts.memory.includes(gt)) {
          // Memory does not skip antigen presentation: a dendritic cell still has to bring
          // the antigen back, but each trip counts double (see `recall`).
          this.carried.push(gt);
          if (this.diff.fullMemory) this.star[gt] = true;
        }
      }
    }
  }

  get mainEndS() {
    return this.vessel.paths[0].endS;
  }

  private emit(e: SimEvent) {
    if (this.recordEvents) this.events.push(e);
  }

  // ---------------------------------------------------------------- commands

  setSignal(x: number, y: number): boolean {
    if (!this.vessel.isInside(x, y, 8)) return false;
    this.signal = { x, y };
    return true;
  }

  clearSignal() {
    this.signal = null;
  }

  dcUseful(): boolean {
    return this.level.germs.some((g) => this.antigen[g] + this.pending[g] < MAX_ANTIGEN);
  }

  anyAntigen(): boolean {
    return this.level.germs.some((g) => this.antigen[g] > 0);
  }

  cost(type: CellType): number {
    return CELLS[type].cost;
  }

  canSpawn(type: CellType, antigen?: GermType | null): SpawnBlock {
    if (!this.level.roster.includes(type)) return 'locked';
    if (type === 'dendritic' && !this.dcUseful()) return 'useless';
    if ((type === 'bcell' || type === 'helperT') && !this.anyAntigen()) return 'antigen';
    if (type === 'bcell' && antigen && this.antigen[antigen] < 1) return 'antigen';
    if ((this.cooldown[type] ?? 0) > 0) return 'recharging';
    if (this.atp < this.cost(type)) return 'atp';
    if (this.cells.length >= MAX_CELLS) return 'crowded';
    return null;
  }

  spawn(type: CellType, antigen?: GermType | null): Cell | null {
    if (this.state !== 'playing') return null;
    if (type === 'bcell') {
      if (!antigen) return null;
    }
    if (this.canSpawn(type, antigen) !== null) return null;
    const def = CELLS[type];
    this.atp -= def.cost;
    this.stats.atpSpent += def.cost;
    this.stats.cellsSent++;
    let recharge = def.recharge * this.diff.recharge;
    const memory = type === 'bcell' && !!antigen && this.star[antigen];
    if (memory) recharge *= 0.6;
    this.cooldown[type] = recharge;
    this.cooldownMax[type] = recharge;
    const g = this.vessel.paths[0];
    const hw = g.hw[this.vessel.index(0, g.endS - 30)];
    this.vessel.point(0, g.endS - 30, this.rng.range(-0.5, 0.5) * hw, tmp);
    const sx = tmp.x;
    const sy = tmp.y;
    let ax: number;
    let ay: number;
    const focus = this.focusId ? this.germById.get(this.focusId) : undefined;
    if (this.signal) {
      ax = this.signal.x;
      ay = this.signal.y;
    } else if (focus && !focus.dead) {
      // no signal placed, but the player has tapped a germ: head for that germ
      ax = focus.x;
      ay = focus.y;
    } else {
      const s = g.endS - 290 - this.rng.range(0, 90);
      const h = g.hw[this.vessel.index(0, s)];
      this.vessel.point(0, s, this.rng.range(-0.55, 0.55) * h, tmp);
      ax = tmp.x;
      ay = tmp.y;
    }
    const dcType = type === 'dendritic' ? this.chooseDcType(this.signal) : null;
    this.signal = null;
    const c = this.makeCell(type, sx, sy, ax, ay);
    if (dcType) c.antigen = dcType;
    c.invested = def.cost;
    if (type === 'bcell') {
      c.antigen = antigen!;
      if (memory) {
        c.memory = true;
        c.level = 2;
      }
    }
    return c;
  }

  private makeCell(type: CellType, x: number, y: number, ax: number, ay: number, recruited = false): Cell {
    const def = CELLS[type];
    const dx = ax - x;
    const dy = ay - y;
    const l = Math.hypot(dx, dy) || 1;
    const c: Cell = {
      id: this.nextId++,
      type,
      x,
      y,
      vx: (dx / l) * def.speed,
      vy: (dy / l) * def.speed,
      hp: def.hp,
      maxHp: def.hp,
      r: def.radius,
      age: 0,
      life: def.lifetime,
      level: 1,
      invested: 0,
      ax,
      ay,
      arrived: false,
      target: 0,
      retargetT: 0,
      actT: type === 'mast' ? 0.5 : 0,
      biteT: 0.5,
      netCheckT: 0.25,
      held: [],
      antigen: null,
      state: 'go',
      stateT: 0,
      carryAmount: 0,
      recruited,
      memory: false,
      buffB: 1,
      buffPhago: 1,
      charges: type === 'mast' ? CT.mast.granules : 0,
      tx: ax,
      ty: ay,
      flash: 0,
      phase: this.rng.range(0, 1000),
      dead: false,
    };
    this.cells.push(c);
    this.cellById.set(c.id, c);
    this.emit({ k: 'spawn', type, x, y, recruited });
    return c;
  }

  upgradeCost(c: Cell): number | null {
    const ups = CELLS[c.type].upgrades;
    if (c.level - 1 >= ups.length) return null;
    return ups[c.level - 1].cost;
  }

  upgrade(id: number): boolean {
    const c = this.cellById.get(id);
    if (!c || c.dead || this.state !== 'playing') return false;
    if (c.type === 'dendritic' && c.state !== 'go') return false;
    const cost = this.upgradeCost(c);
    if (cost === null || this.atp < cost) return false;
    this.atp -= cost;
    this.stats.atpSpent += cost;
    c.invested += cost;
    c.level++;
    if (c.type === 'mast' && c.level === 2 && c.charges > 0) c.charges++;
    if (c.type === 'macrophage' && c.level === 3) {
      c.maxHp *= 1.5;
      c.hp += c.maxHp / 3;
    }
    this.emit({ k: 'upgrade', x: c.x, y: c.y });
    return true;
  }

  refund(c: Cell): number {
    return Math.floor(0.5 * c.invested * Math.max(0, 1 - c.age / c.life));
  }

  dismiss(id: number): boolean {
    const c = this.cellById.get(id);
    if (!c || c.dead) return false;
    this.atp += this.refund(c);
    this.killCell(c, 'dismiss');
    return true;
  }

  focus(id: number) {
    this.focusId = this.focusId === id ? 0 : id;
  }

  waveCountdown(): number | null {
    if (this.queue.length || this.waveIdx >= this.level.waves.length - 1) return null;
    return Math.max(0, this.nextWaveAt - this.t);
  }

  callNextWave(): number {
    const cd = this.waveCountdown();
    if (cd === null || this.state !== 'playing') return 0;
    const bonus = Math.floor(cd * 1.5);
    this.atp += bonus;
    this.nextWaveAt = this.t;
    if (bonus > 0) this.emit({ k: 'bonus', amount: bonus });
    return bonus;
  }

  /**
   * What is under a click. A click on a cell's body selects the cell, even when germs are
   * drawn inside it (germs being digested can't be picked at all). Elsewhere germs win over
   * nearby cells, so a germ swimming past a cell can still be focused.
   */
  pickAt(x: number, y: number): Pick {
    let bc: Cell | null = null;
    let bd = Infinity;
    for (const c of this.cells) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - x, c.y - y) - c.r;
      if (d <= 6 && d < bd) {
        bd = d;
        bc = c;
      }
    }
    if (bc) return { kind: 'cell', id: bc.id };
    let best: Germ | null = null;
    bd = Infinity;
    for (const g of this.germs) {
      if (g.dead || g.heldBy) continue;
      const d = Math.hypot(g.x - x, g.y - y);
      if (d <= g.r + 14 && d < bd) {
        bd = d;
        best = g;
      }
    }
    if (best) return { kind: 'germ', id: best.id };
    bd = Infinity;
    for (const c of this.cells) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - x, c.y - y) - c.r;
      if (d <= 14 && d < bd) {
        bd = d;
        bc = c;
      }
    }
    if (bc) return { kind: 'cell', id: bc.id };
    if (this.vessel.isInside(x, y, 8)) return { kind: 'vessel' };
    return null;
  }

  totalWaves() {
    return this.level.waves.length;
  }

  stars(): number {
    const f = this.organHp / this.organMax;
    return f >= 0.8 ? 3 : f >= 0.45 ? 2 : 1;
  }

  // ---------------------------------------------------------------- simulation

  step() {
    if (this.state !== 'playing') return;
    const dt = DT;
    this.t += dt;
    this.atp += this.income * dt;
    for (const k in this.cooldown) {
      const key = k as CellType;
      if (this.cooldown[key]! > 0) this.cooldown[key] = Math.max(0, this.cooldown[key]! - dt);
    }
    this.updateWaves();
    this.buffT -= dt;
    if (this.buffT <= 0) {
      this.buffT = 0.25;
      this.computeBuffs();
    }
    for (const g of this.germs) if (!g.dead) this.updateGerm(g, dt);
    this.targetCount.clear();
    for (const c of this.cells) if (c.target) this.targetCount.set(c.target, (this.targetCount.get(c.target) ?? 0) + 1);
    for (const c of this.cells) if (!c.dead) this.updateCell(c, dt);
    this.separateCells();
    for (const a of this.antibodies) if (!a.dead) this.updateAntibody(a, dt);
    for (const n of this.nets) this.updateNet(n, dt);
    this.cleanup();
    if (this.focusId && !this.germById.has(this.focusId)) this.focusId = 0;
    if (this.organHp <= 0) {
      this.organHp = 0;
      this.state = 'lost';
      this.emit({ k: 'lose' });
    } else if (this.waveIdx >= this.level.waves.length - 1 && this.queue.length === 0 && this.germs.length === 0) {
      this.state = 'won';
      this.emit({ k: 'win' });
    }
  }

  private updateWaves() {
    const waves = this.level.waves;
    if (this.queue.length === 0 && this.waveIdx < waves.length - 1) {
      if (this.waveIdx >= 0 && this.germs.length === 0) this.nextWaveAt = Math.min(this.nextWaveAt, this.t + 3);
      if (this.t >= this.nextWaveAt) this.startWave(this.waveIdx + 1);
    }
    while (this.queue.length && this.queue[0].t <= this.t) {
      const q = this.queue.shift()!;
      this.spawnGerm(q.germ, q.path);
    }
  }

  private startWave(i: number) {
    this.waveIdx = i;
    const wave = this.level.waves[i];
    const m = this.countMul;
    let last = this.t;
    for (const gr of wave.groups) {
      // Round the scaled count up or down at random, weighted by the fraction, so the
      // expected wave size changes smoothly with difficulty instead of in whole-germ jumps.
      const raw = gr.count * m;
      const base = Math.floor(raw);
      const count = Math.max(1, base + (this.rng.chance(raw - base) ? 1 : 0));
      const interval = gr.interval / m;
      for (let k = 0; k < count; k++) {
        const t = this.t + (gr.at ?? 0) + k * interval + this.rng.range(-0.15, 0.15) * interval;
        this.queue.push({ t, germ: gr.germ, path: gr.path ?? 0 });
        if (t > last) last = t;
      }
    }
    this.queue.sort((a, b) => a.t - b.t);
    this.nextWaveAt = last + wave.gap;
    this.emit({ k: 'wave', index: i, big: !!wave.big });
  }

  spawnGerm(type: GermType, path: number, s = 0, d?: number, gen = 0, hp?: number): Germ | null {
    if (this.germs.length >= MAX_GERMS) return null;
    const def = GERMS[type];
    const hw = this.vessel.paths[path].hw[this.vessel.index(path, s)];
    const lim = hw - def.radius - 8;
    const dd = d ?? this.rng.range(-0.75, 0.75) * lim;
    const sp = clamp(this.rng.normal(def.speed, def.speedSd), def.speed * 0.65, def.speed * 1.35) * this.diff.speed;
    const maxHp = def.hp * this.hpMul;
    const gm: Germ = {
      id: this.nextId++,
      type,
      x: 0,
      y: 0,
      vx: -sp,
      vy: 0,
      path,
      s,
      d: dd,
      dTarget: dd,
      dTimer: this.rng.range(0.5, 2.5),
      speed: sp,
      hp: hp ?? maxHp,
      maxHp,
      r: def.radius,
      heldBy: 0,
      opsonized: 0,
      neutralized: 0,
      slowT: 0,
      slowF: 1,
      trapT: 0,
      netDmgT: 0.5,
      divideT: (def.divideTime ?? 0) * this.rng.range(0.85, 1.15),
      gen,
      toxinT: def.toxin ? def.toxin.interval * this.rng.range(0.3, 1) : 0,
      flash: 0,
      phase: this.rng.range(0, 1000),
      dead: false,
    };
    this.vessel.point(path, s, dd, tmp);
    gm.x = tmp.x;
    gm.y = tmp.y;
    this.germs.push(gm);
    this.germById.set(gm.id, gm);
    this.stats.spawnedGerms++;
    return gm;
  }

  private updateGerm(g: Germ, dt: number) {
    const def = GERMS[g.type];
    if (g.flash > 0) g.flash -= dt;
    if (g.opsonized > 0) g.opsonized -= dt;
    if (g.neutralized > 0) g.neutralized -= dt;
    if (g.slowT > 0) {
      g.slowT -= dt;
      if (g.slowT <= 0) g.slowF = 1;
    }
    // a slippery capsule also lets bacteria wriggle through NETs, until antibodies coat it
    const slippery = !!def.capsule && g.opsonized <= 0;
    if (g.trapT > 0) {
      g.trapT -= dt;
      // NETs wear germs down continuously; the germ flashes every half second
      g.netDmgT -= dt;
      const flash = g.netDmgT <= 0;
      if (flash) g.netDmgT = 0.5;
      this.damageGerm(g, CT.neutrophil.net.dps * dt * (slippery ? 0.5 : 1), flash);
      if (g.dead) return;
    }
    if (def.toxin && g.neutralized <= 0) {
      // toxins in the blood slowly damage the organ until antibodies neutralise them
      this.organHp -= GT.toxin.organDrain * dt;
      g.toxinT -= dt;
      if (g.toxinT <= 0) {
        g.toxinT = def.toxin.interval;
        const r2 = def.toxin.radius * def.toxin.radius;
        for (const c of this.cells) {
          if (c.dead) continue;
          const dx = c.x - g.x;
          const dy = c.y - g.y;
          if (dx * dx + dy * dy <= r2) this.hurtCell(c, def.toxin.damage);
        }
        this.emit({ k: 'toxin', x: g.x, y: g.y, r: def.toxin.radius });
      }
    }
    if (g.heldBy) return;

    let sp = g.speed;
    if (g.slowT > 0) sp *= g.slowF;
    if (g.trapT > 0) sp *= slippery ? 0.6 : CT.neutrophil.net.slow;
    if (g.opsonized > 0) sp *= 0.8;
    g.s += sp * dt;
    const path = this.vessel.paths[g.path];
    const hw = path.hw[this.vessel.index(g.path, g.s)];
    const lim = Math.max(4, hw - g.r - 8);
    g.dTimer -= dt;
    if (g.dTimer <= 0) {
      g.dTimer = this.rng.range(1.5, 3.5);
      g.dTarget = this.rng.range(-0.85, 0.85) * lim;
    }
    const lat = 16 * dt * (g.trapT > 0 ? 0.2 : 1);
    g.d += clamp(g.dTarget - g.d, -lat, lat);
    if (g.d > lim) g.d = lim;
    if (g.d < -lim) g.d = -lim;
    const ox = g.x;
    const oy = g.y;
    this.vessel.point(g.path, g.s, g.d, tmp);
    g.x = tmp.x;
    g.y = tmp.y;
    g.vx = (g.x - ox) / dt;
    g.vy = (g.y - oy) / dt;

    if (g.s >= path.endS) {
      const dmg = def.organDamage;
      this.organHp -= dmg;
      this.stats.leaks++;
      this.emit({ k: 'organHit', dmg, x: g.x, y: g.y });
      this.removeGerm(g);
      return;
    }
    if (def.divideTime && g.gen < 1 && g.trapT <= 0) {
      g.divideT -= dt;
      if (g.divideT <= 0) {
        g.gen++;
        const side = g.d > 0 ? -1 : 1;
        const child = this.spawnGerm(g.type, g.path, g.s, clamp(g.d + side * 16, -lim, lim), g.gen, g.hp);
        if (child) {
          child.dTarget = child.d;
          this.stats.divisions++;
          this.emit({ k: 'divide', x: g.x, y: g.y });
        }
      }
    }
  }

  damageGerm(g: Germ, dmg: number, flash = true) {
    if (g.dead) return;
    g.hp -= dmg;
    if (flash) g.flash = 0.14;
    if (g.hp <= 0) {
      this.stats.kills++;
      this.emit({ k: 'germDeath', type: g.type, x: g.x, y: g.y, r: g.r });
      this.removeGerm(g);
    }
  }

  private removeGerm(g: Germ) {
    g.dead = true;
    if (g.heldBy) {
      const c = this.cellById.get(g.heldBy);
      if (c) c.held = c.held.filter((id) => id !== g.id);
      g.heldBy = 0;
    }
  }

  private hurtCell(c: Cell, dmg: number) {
    c.hp -= dmg;
    c.flash = 0.15;
  }

  private computeBuffs() {
    for (const c of this.cells) {
      c.buffB = 1;
      c.buffPhago = 1;
    }
    for (const h of this.cells) {
      if (h.dead || h.type !== 'helperT') continue;
      const R = this.auraRadius(h);
      const bB = h.level >= 3 ? 2.5 : CT.helperT.bBoost;
      const bP = h.level >= 3 ? 2 : CT.helperT.phagoBoost;
      for (const c of this.cells) {
        if (c.dead || c === h) continue;
        const dx = c.x - h.x;
        const dy = c.y - h.y;
        if (dx * dx + dy * dy > R * R) continue;
        if (c.type === 'bcell') c.buffB = Math.max(c.buffB, bB);
        if (c.type === 'neutrophil' || c.type === 'macrophage') c.buffPhago = Math.max(c.buffPhago, bP);
      }
    }
  }

  auraRadius(h: Cell) {
    return CT.helperT.range * (h.level >= 2 ? 1.3 : 1);
  }

  mastRadius(c: Cell) {
    return CT.mast.range * (c.level >= 2 ? 1.25 : 1);
  }

  capacity(c: Cell) {
    if (c.type === 'neutrophil') return CT.neutrophil.capacity;
    return CT.macrophage.capacity + (c.level - 1);
  }

  private updateCell(c: Cell, dt: number) {
    if (c.flash > 0) c.flash -= dt;
    c.age += dt;
    // Held germs fight back.
    if (c.held.length) {
      let res = 0;
      for (const id of c.held) {
        const g = this.germById.get(id);
        // live toxin bacteria poison the cell eating them (leukocidins kill white blood cells)
        if (g && !g.dead) res += GERMS[g.type].toxin && g.neutralized <= 0 ? GT.toxin.leukocidin : GERMS[g.type].resist;
      }
      c.hp -= res * dt;
    }
    if (c.type === 'neutrophil') {
      c.netCheckT -= dt;
      if (c.netCheckT <= 0 || c.hp <= 0 || c.age >= c.life) {
        c.netCheckT = 0.25;
        if (this.tryNetosis(c)) return;
      }
    }
    if (c.hp <= 0) {
      this.killCell(c, 'killed');
      return;
    }
    if (c.age >= c.life) {
      this.killCell(c, 'age');
      return;
    }
    switch (c.type) {
      case 'neutrophil':
      case 'macrophage':
        this.phagocyte(c, dt);
        break;
      case 'mast':
        this.mast(c, dt);
        break;
      case 'dendritic':
        this.dendritic(c, dt);
        break;
      case 'bcell':
        this.bcell(c, dt);
        break;
      case 'helperT':
        this.helperT(c, dt);
        break;
    }
    // keep held germs inside the cell
    if (c.held.length) {
      const n = c.held.length;
      for (let i = 0; i < n; i++) {
        const g = this.germById.get(c.held[i]);
        if (!g) continue;
        const a = c.age * 0.9 + (i * Math.PI * 2) / Math.max(n, 2);
        const rr = c.r * (n > 1 ? 0.42 : 0.15);
        g.x = c.x + Math.cos(a) * rr;
        g.y = c.y + Math.sin(a) * rr;
      }
    }
  }

  // Steering: seek at full speed when chasing, ease in ("arrive") when heading for a point.
  // "approach" also eases in, but for a point other than the cell's post (no idle drift).
  private moveTo(c: Cell, tx: number, ty: number, dt: number, arrive: boolean, speedMul = 1, approach = false) {
    const def = CELLS[c.type];
    let max = def.speed * speedMul;
    if (c.held.length) max *= 0.65;
    // far targets are reached by following the vessel round its bends
    const routed = this.vessel.waypoint(c.x, c.y, tx, ty, 110, c.r + 6, way);
    let dx = (routed ? way.x : tx) - c.x;
    let dy = (routed ? way.y : ty) - c.y;
    if (arrive && !approach && c.arrived && !routed) {
      // gentle idle drift around the anchor
      dx += Math.sin(c.age * 0.6 + c.phase) * 14;
      dy += Math.cos(c.age * 0.45 + c.phase * 1.3) * 10;
    }
    const d = Math.hypot(dx, dy);
    let want = max;
    if (arrive && !routed) {
      const slowR = approach ? 70 : 130;
      want = d < slowR ? max * (d / slowR) : max;
      if (d < 18 && !approach) c.arrived = true;
    }
    let dvx = 0;
    let dvy = 0;
    if (d > 0.001) {
      dvx = (dx / d) * want;
      dvy = (dy / d) * want;
    }
    let sx = dvx - c.vx;
    let sy = dvy - c.vy;
    const maxF = max * 4 * dt;
    const sl = Math.hypot(sx, sy);
    if (sl > maxF) {
      sx = (sx / sl) * maxF;
      sy = (sy / sl) * maxF;
    }
    c.vx += sx;
    c.vy += sy;
    c.x += c.vx * dt;
    c.y += c.vy * dt;
    this.vessel.clamp(c.x, c.y, c.r + 4, tmp);
    if (tmp.x !== c.x || tmp.y !== c.y) {
      c.x = tmp.x;
      c.y = tmp.y;
      c.vx *= 0.7;
      c.vy *= 0.7;
    }
  }

  private separateCells() {
    const cs = this.cells;
    for (let i = 0; i < cs.length; i++) {
      const a = cs[i];
      if (a.dead) continue;
      for (let j = i + 1; j < cs.length; j++) {
        const b = cs[j];
        if (b.dead) continue;
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const min = a.r + b.r + 2;
        const d2 = dx * dx + dy * dy;
        if (d2 >= min * min || d2 < 0.0001) continue;
        const d = Math.sqrt(d2);
        const push = (min - d) * 0.5;
        const ux = dx / d;
        const uy = dy / d;
        a.x -= ux * push;
        a.y -= uy * push;
        b.x += ux * push;
        b.y += uy * push;
      }
    }
  }

  /** Can this cell type actually hurt or use this germ? */
  canAffect(c: Cell, g: Germ): boolean {
    switch (c.type) {
      case 'neutrophil':
      case 'macrophage':
        return true;
      case 'dendritic': {
        const need = (t: GermType) => this.antigen[t] + this.pending[t] < MAX_ANTIGEN;
        if (c.state !== 'go') return false;
        return c.antigen && need(c.antigen) ? g.type === c.antigen : need(g.type);
      }
      case 'bcell':
        return g.type === c.antigen;
      default:
        return false;
    }
  }

  /** Where a cell moving at `speed` would meet this germ (it leads moving germs). Returns the time. */
  private lead(c: Cell, g: Germ, speed: number, out: { x: number; y: number }): number {
    let t = Math.hypot(g.x - c.x, g.y - c.y) / speed;
    for (let k = 0; k < 2; k++) {
      const tt = Math.min(t, 2.5);
      t = Math.hypot(g.x + g.vx * tt - c.x, g.y + g.vy * tt - c.y) / speed;
    }
    const tt = Math.min(t, 2.5);
    out.x = g.x + g.vx * tt;
    out.y = g.y + g.vy * tt;
    return t;
  }

  private progress(g: Germ) {
    return g.s / this.vessel.paths[g.path].endS;
  }

  /**
   * Phagocyte targeting. A cell guards the area around its post, notices germs close to
   * itself (and near its path on the way there), and chases germs that have slipped past it
   * if it can still catch them before they reach the organ. It prefers germs it can reach
   * soonest, germs nearer the organ, and germs nobody else is chasing.
   */
  private findPhagoTarget(c: Cell, speed: number): Germ | null {
    const def = CELLS[c.type];
    const sense = c.arrived ? def.aggro * 1.15 : def.aggro * 0.8;
    const zone = def.aggro + 90;
    const pursue = def.aggro * 2.2;
    const cp = this.vessel.project(c.x, c.y);
    const cProg = cp.s / this.vessel.paths[cp.path].endS;
    const focus = this.focusId ? this.germById.get(this.focusId) : undefined;
    if (focus && !focus.dead && !focus.heldBy) {
      const d = Math.hypot(focus.x - c.x, focus.y - c.y);
      if (d <= def.aggro * 1.4) return focus;
    }
    let best: Germ | null = null;
    let bs = Infinity;
    for (const g of this.germs) {
      if (g.dead || g.heldBy) continue;
      const dx = g.x - c.x;
      const dy = g.y - c.y;
      const d2 = dx * dx + dy * dy;
      if (d2 > pursue * pursue) continue;
      const d = Math.sqrt(d2);
      const path = this.vessel.paths[g.path];
      const prog = g.s / path.endS;
      const past = prog > cProg + 0.015;
      const da = Math.hypot(g.x - c.ax, g.y - c.ay);
      let ok = d <= sense || (c.arrived ? da <= zone : da <= 190);
      if (!ok && past) {
        // it slipped past: give chase if it can be caught before it reaches the organ
        // (but not on a long, hopeless chase that leaves its post unguarded)
        const left = (path.endS - g.s) / Math.max(5, g.speed);
        ok = d / Math.max(10, speed - g.speed * 0.8) < Math.min(left - 0.5, 4);
      }
      if (!ok) continue;
      const t = this.lead(c, g, speed, aim);
      let score = t * speed - prog * 140 + (past ? -30 : 0);
      if (g.opsonized > 0) score -= 70;
      else if (GERMS[g.type].capsule) score += 60;
      // live toxin bacteria are dangerous to eat: prefer anything else nearby, and never
      // swallow one that would kill the cell before it is digested
      if (GERMS[g.type].toxin && g.neutralized <= 0) {
        const T = c.type === 'neutrophil' ? CT.neutrophil : CT.macrophage;
        const digest = g.hp / (T.dps * c.buffPhago * (c.type === 'macrophage' && c.level >= 2 ? 1.4 : 1));
        if (c.hp - GT.toxin.leukocidin * digest * (1 + c.held.length) < c.maxHp * 0.25) continue;
        score += 50;
      }
      // spread out: avoid piling onto a germ someone else is chasing
      const others = (this.targetCount.get(g.id) ?? 0) - (c.target === g.id ? 1 : 0);
      if (others > 0) score += 55 * others;
      // stick with the current target unless something is clearly better
      if (g.id === c.target) score -= 25;
      // don't wander far from the post, except to stop a germ that got past
      if (c.arrived && !past) score += Math.max(0, da - zone) * 0.4;
      if (score < bs) {
        bs = score;
        best = g;
      }
    }
    return best;
  }

  private phagocyte(c: Cell, dt: number) {
    const cap = this.capacity(c);
    const T = c.type === 'neutrophil' ? CT.neutrophil : CT.macrophage;
    const speed = CELLS[c.type].speed * (c.held.length ? 0.65 : 1);
    // digest held germs in bites
    if (c.held.length) {
      // digestion is continuous; the germ flashes with each half-second "bite"
      c.biteT -= dt;
      const flash = c.biteT <= 0;
      if (flash) c.biteT = 0.5;
      let mul = c.buffPhago;
      if (c.type === 'macrophage' && c.level >= 2) mul *= 1.4;
      for (const id of [...c.held]) {
        const g = this.germById.get(id);
        if (!g || g.dead) continue;
        const m = mul * (g.opsonized > 0 ? 1.6 : GERMS[g.type].capsule ? GT.encapsulated.capsuleDigest : 1);
        this.damageGerm(g, T.dps * dt * m, flash);
      }
    }
    const full = c.held.length >= cap;
    c.retargetT -= dt;
    const search = c.retargetT <= 0;
    if (search) c.retargetT = full ? 0.4 : 0.25;
    if (!full) {
      let tg = c.target ? this.germById.get(c.target) : undefined;
      if (tg && (tg.dead || tg.heldBy)) tg = undefined;
      // look again on a timer, or at once when the germ it was chasing is gone
      if (search || (!tg && c.target)) {
        const nt = this.findPhagoTarget(c, speed);
        if (nt) tg = nt;
      }
      c.target = tg ? tg.id : 0;
      if (tg) {
        // head for where the germ will be, not where it is
        if (Math.hypot(tg.x - c.x, tg.y - c.y) < 45) this.moveTo(c, tg.x, tg.y, dt, false);
        else {
          this.lead(c, tg, speed, aim);
          this.moveTo(c, aim.x, aim.y, dt, false);
        }
        const reach = c.r + tg.r + T.range;
        const dx = tg.x - c.x;
        const dy = tg.y - c.y;
        c.actT -= dt;
        if (dx * dx + dy * dy <= reach * reach && c.actT <= 0) {
          c.actT = T.grabInterval;
          const capsule = GERMS[tg.type].capsule && tg.opsonized <= 0;
          if (!capsule || this.rng.chance(GT.encapsulated.grabChance)) {
            tg.heldBy = c.id;
            c.held.push(tg.id);
            tg.flash = 0.14;
            c.target = 0;
            c.biteT = Math.min(c.biteT, 0.25);
            this.emit({ k: 'engulf', x: tg.x, y: tg.y });
          } else {
            // slid off the capsule
            tg.d += this.rng.sign() * 10;
            this.emit({ k: 'slip', x: tg.x, y: tg.y });
          }
        }
        return;
      }
    } else c.target = 0;
    // Full (busy digesting) or nothing to chase: head for the post, then wait there.
    if (!c.arrived) {
      this.moveTo(c, c.ax, c.ay, dt, true);
      return;
    }
    // While waiting it leans towards the nearest germ, ready to meet it.
    if (search) {
      c.tx = c.ax;
      c.ty = c.ay;
      let bd = 520;
      for (const g of this.germs) {
        if (g.dead || g.heldBy) continue;
        const d = Math.hypot(g.x - c.ax, g.y - c.ay);
        if (d < bd) {
          bd = d;
          const k = d > 1 ? Math.min(55, d * 0.2) / d : 0;
          c.tx = c.ax + (g.x - c.ax) * k;
          c.ty = c.ay + (g.y - c.ay) * k;
        }
      }
    }
    if (c.tx === c.ax && c.ty === c.ay) this.moveTo(c, c.ax, c.ay, dt, true);
    else this.moveTo(c, c.tx, c.ty, dt, true, 1, true);
  }

  private tryNetosis(c: Cell): boolean {
    const R = CT.neutrophil.net.radius;
    let n = 0;
    for (const g of this.germs) {
      if (g.dead || (g.heldBy && g.heldBy !== c.id)) continue;
      const dx = g.x - c.x;
      const dy = g.y - c.y;
      if (dx * dx + dy * dy <= R * R) n++;
    }
    const lifeLeft = c.life - c.age;
    const trigger = n >= 8 || (n >= 3 && c.hp < c.maxHp * 0.3) || (n >= 2 && lifeLeft < 2);
    if (!trigger) return false;
    this.nets.push({ id: this.nextId++, x: c.x, y: c.y, r: R, age: 0, life: CT.neutrophil.net.duration, seed: this.rng.range(0, 1000) });
    this.stats.netosis++;
    this.emit({ k: 'netosis', x: c.x, y: c.y, r: R });
    this.killCell(c, 'netosis');
    return true;
  }

  private updateNet(n: Net, dt: number) {
    n.age += dt;
    const r2 = n.r * n.r;
    for (const g of this.germs) {
      if (g.dead || g.heldBy) continue;
      const dx = g.x - n.x;
      const dy = g.y - n.y;
      if (dx * dx + dy * dy <= r2) g.trapT = 0.12;
    }
  }

  /**
   * Helper T cells seek out the fighters they help: once sent, they move to the spot near
   * their post where their glow covers the most B cells and phagocytes (B cells count most).
   */
  private helperT(c: Cell, dt: number) {
    c.actT -= dt;
    if (c.actT <= 0) {
      c.actT = 0.5;
      const post = CT.helperT.aggro + 80;
      const R = this.auraRadius(c) * 0.85;
      const team: Cell[] = [];
      for (const o of this.cells) {
        if (o.dead || o === c) continue;
        if (o.type !== 'bcell' && o.type !== 'macrophage' && o.type !== 'neutrophil') continue;
        if ((o.x - c.ax) ** 2 + (o.y - c.ay) ** 2 <= post * post) team.push(o);
      }
      const weight = (o: Cell) => (o.type === 'bcell' ? 3 : o.type === 'macrophage' ? 1.5 : 1);
      let best = -1;
      c.tx = c.ax;
      c.ty = c.ay;
      for (const o of team) {
        let sx = 0;
        let sy = 0;
        let w = 0;
        for (const p of team) {
          if ((p.x - o.x) ** 2 + (p.y - o.y) ** 2 > R * R) continue;
          const k = weight(p);
          sx += p.x * k;
          sy += p.y * k;
          w += k;
        }
        // small pull towards the post so it doesn't wander off after one neutrophil
        const score = w - Math.hypot(o.x - c.ax, o.y - c.ay) / 400;
        if (score > best) {
          best = score;
          c.tx = sx / w;
          c.ty = sy / w;
        }
      }
    }
    this.moveTo(c, c.tx, c.ty, dt, true);
  }

  private mast(c: Cell, dt: number) {
    if (!c.arrived) this.moveTo(c, c.ax, c.ay, dt, true);
    else {
      // once at its post it edges towards the thickest crowd nearby, so each burst slows more germs
      c.retargetT -= dt;
      if (c.retargetT <= 0) {
        c.retargetT = 0.5;
        const R = this.mastRadius(c) * 1.5;
        let sx = 0;
        let sy = 0;
        let n = 0;
        for (const g of this.germs) {
          if (g.dead || g.heldBy) continue;
          if ((g.x - c.x) ** 2 + (g.y - c.y) ** 2 > R * R) continue;
          sx += g.x;
          sy += g.y;
          n++;
        }
        c.tx = c.ax;
        c.ty = c.ay;
        if (n >= 2) {
          let tx = c.x + (sx / n - c.x) * 0.6;
          let ty = c.y + (sy / n - c.y) * 0.6;
          const da = Math.hypot(tx - c.ax, ty - c.ay);
          if (da > 120) {
            tx = c.ax + ((tx - c.ax) * 120) / da;
            ty = c.ay + ((ty - c.ay) * 120) / da;
          }
          c.tx = tx;
          c.ty = ty;
        }
      }
      this.moveTo(c, c.tx, c.ty, dt, true, 0.6, true);
    }
    c.actT -= dt;
    if (c.actT > 0) return;
    const R = this.mastRadius(c);
    let n = 0;
    let near = false;
    for (const g of this.germs) {
      if (g.dead || g.heldBy) continue;
      const d = Math.hypot(g.x - c.x, g.y - c.y);
      if (d <= R) {
        n++;
        if (d < R * 0.5) near = true;
      }
    }
    if (c.charges > 0 && (n >= 2 || (n >= 1 && near))) {
      const first = c.charges === CT.mast.granules + (c.level >= 2 ? 1 : 0);
      c.charges--;
      c.actT = CT.mast.cooldown;
      // an emptied mast cell has nothing left to give: it fades away shortly after
      if (c.charges === 0) c.life = Math.min(c.life, c.age + 2.5);
      const slow = c.level >= 2 ? 0.35 : CT.mast.slow;
      for (const g of this.germs) {
        if (g.dead) continue;
        if (Math.hypot(g.x - c.x, g.y - c.y) <= R) {
          g.slowT = CT.mast.slowTime;
          g.slowF = Math.min(g.slowF, slow);
        }
      }
      this.emit({ k: 'histamine', x: c.x, y: c.y, r: R });
      // the first burst opens the floodgates; an alarm mast cell keeps calling with every burst
      const recruits = first ? CT.mast.recruits : c.level >= 3 ? 1 : 0;
      for (let i = 0; i < recruits; i++) {
        if (this.cells.length >= MAX_CELLS) break;
        const pr = this.vessel.project(c.x, c.y);
        const side = pr.d >= 0 ? 1 : -1;
        this.vessel.point(pr.path, Math.max(0, pr.s + 60 + i * 30), side * (pr.hw - 22), tmp);
        const nc = this.makeCell('neutrophil', tmp.x, tmp.y, c.x + this.rng.range(-30, 30), c.y + this.rng.range(-30, 30), true);
        nc.arrived = false;
      }
    } else {
      c.actT = 0.2;
    }
  }

  private dendritic(c: Cell, dt: number) {
    const T = CT.dendritic;
    const speedMul = c.level >= 2 ? 1.4 : 1;
    if (c.state === 'go') {
      let tg = c.target ? this.germById.get(c.target) : undefined;
      if (tg && (tg.dead || !this.canAffect(c, tg))) tg = undefined;
      c.retargetT -= dt;
      if (!tg || c.retargetT <= 0) {
        c.retargetT = 0.3;
        tg = this.findDcTarget(c) ?? undefined;
      }
      c.target = tg ? tg.id : 0;
      if (tg) {
        this.moveTo(c, tg.x, tg.y, dt, false, speedMul);
        const reach = c.r + tg.r + 6;
        if (Math.hypot(tg.x - c.x, tg.y - c.y) <= reach && this.antigen[tg.type] + this.pending[tg.type] < MAX_ANTIGEN) {
          c.state = 'sample';
          c.stateT = T.sampleTime;
          c.antigen = tg.type;
          c.carryAmount = (c.level >= 2 ? 2 : 1) + (this.recall(tg.type) ? 1 : 0);
          this.pending[tg.type] += c.carryAmount;
        }
      } else {
        this.moveTo(c, c.ax, c.ay, dt, true, speedMul);
      }
      return;
    }
    if (c.state === 'sample') {
      const tg = c.target ? this.germById.get(c.target) : undefined;
      if (tg && !tg.dead) this.moveTo(c, tg.x, tg.y, dt, false, speedMul);
      else this.moveTo(c, c.x, c.y, dt, true);
      c.stateT -= dt;
      if (c.stateT <= 0) {
        c.state = 'migrate';
        c.stateT = T.migrateTime / speedMul;
        c.target = 0;
      }
      return;
    }
    // migrate towards the lymph node (off to the organ side)
    const g = this.vessel.paths[0];
    this.vessel.point(0, g.endS - 10, 0, tmp);
    this.moveTo(c, tmp.x, tmp.y, dt, false, 1.25 * speedMul);
    c.stateT -= dt;
    if (c.stateT <= 0) {
      const gt = c.antigen!;
      this.pending[gt] = Math.max(0, this.pending[gt] - c.carryAmount);
      this.antigen[gt] = Math.min(MAX_ANTIGEN, this.antigen[gt] + c.carryAmount);
      c.carryAmount = 0;
      this.emit({ k: 'antigen', germ: gt, level: this.antigen[gt] });
      c.dead = true;
      this.emit({ k: 'leave', type: c.type, x: c.x, y: c.y });
    }
  }

  /**
   * A dendritic cell commits to one antigen when it is sent: the germ type nearest the
   * chemokine signal (or the selected germ). So the player chooses what it samples.
   */
  chooseDcType(signal: { x: number; y: number } | null): GermType | null {
    const need = (t: GermType) => this.antigen[t] + this.pending[t] < MAX_ANTIGEN;
    const focus = this.focusId ? this.germById.get(this.focusId) : undefined;
    if (focus && need(focus.type)) return focus.type;
    if (signal) {
      let best: Germ | null = null;
      let bd = 240;
      for (const g of this.germs) {
        if (g.dead || !need(g.type)) continue;
        const d = Math.hypot(g.x - signal.x, g.y - signal.y);
        if (d < bd) {
          bd = d;
          best = g;
        }
      }
      if (best) return best.type;
    }
    // no hint from the player: pick a type that is on the field, favouring the germs that
    // really need antibodies (capsules and toxins), then the most numerous
    let bt: GermType | null = null;
    let bh = Infinity;
    for (const t of this.level.germs) {
      if (!need(t)) continue;
      let count = 0;
      for (const g of this.germs) if (g.type === t && !g.dead) count++;
      const def = GERMS[t];
      const h = this.antigen[t] + this.pending[t] + (count ? 0 : 5) - (def.capsule || def.toxin ? 0.5 : 0) - count * 0.01;
      if (h < bh) {
        bh = h;
        bt = t;
      }
    }
    return bt;
  }

  private findDcTarget(c: Cell): Germ | null {
    // a dendritic cell whose germ type has left the field switches to another type it can help with
    if (c.antigen && !this.germs.some((g) => g.type === c.antigen && !g.dead)) {
      const other = this.chooseDcType(null);
      if (other && this.germs.some((g) => g.type === other && !g.dead)) c.antigen = other;
    }
    const wanted = c.antigen && this.antigen[c.antigen] + this.pending[c.antigen] < MAX_ANTIGEN ? c.antigen : null;
    const useful = (g: Germ) =>
      !g.dead && (wanted ? g.type === wanted : this.antigen[g.type] + this.pending[g.type] < MAX_ANTIGEN);
    const focus = this.focusId ? this.germById.get(this.focusId) : undefined;
    if (focus && useful(focus) && Math.hypot(focus.x - c.x, focus.y - c.y) <= CELLS.dendritic.aggro * 1.5) return focus;
    let best: Germ | null = null;
    let bs = Infinity;
    if (!c.arrived) {
      for (const g of this.germs) {
        if (!useful(g)) continue;
        const d = Math.hypot(g.x - c.ax, g.y - c.ay);
        if (d <= 190 && d < bs) {
          bs = d;
          best = g;
        }
      }
      return best;
    }
    for (const g of this.germs) {
      if (!useful(g)) continue;
      const have = this.antigen[g.type] + this.pending[g.type];
      const d = Math.hypot(g.x - c.x, g.y - c.y);
      if (d > CELLS.dendritic.aggro) continue;
      const score = d + have * 150;
      if (score < bs) {
        bs = score;
        best = g;
      }
    }
    return best;
  }

  bcellInterval(c: Cell): number {
    const lv = Math.max(1, this.antigen[c.antigen!]);
    let rate = (1 + 0.35 * (lv - 1)) * c.buffB;
    if (c.level >= 2) rate *= 1.7;
    return CT.bcell.interval / rate;
  }

  private bcell(c: Cell, dt: number) {
    if (!c.arrived) this.moveTo(c, c.ax, c.ay, dt, true);
    else {
      // hold the post, but edge towards germs of its type that are just out of reach
      c.retargetT -= dt;
      if (c.retargetT <= 0) {
        c.retargetT = 0.5;
        const R = CT.bcell.range;
        let near: Germ | null = null;
        let bd = R + 260;
        for (const g of this.germs) {
          if (g.dead || g.type !== c.antigen) continue;
          const d = Math.hypot(g.x - c.x, g.y - c.y);
          if (d < bd) {
            bd = d;
            near = g;
          }
        }
        c.tx = c.ax;
        c.ty = c.ay;
        if (near && bd > R * 0.85) {
          const k = (bd - R * 0.75) / bd;
          let tx = c.x + (near.x - c.x) * k;
          let ty = c.y + (near.y - c.y) * k;
          const da = Math.hypot(tx - c.ax, ty - c.ay);
          if (da > 200) {
            tx = c.ax + ((tx - c.ax) * 200) / da;
            ty = c.ay + ((ty - c.ay) * 200) / da;
          }
          c.tx = tx;
          c.ty = ty;
        }
      }
      if (c.tx === c.ax && c.ty === c.ay) this.moveTo(c, c.ax, c.ay, dt, true);
      else this.moveTo(c, c.tx, c.ty, dt, true, 1, true);
    }
    c.actT -= dt;
    if (c.actT > 0) return;
    const R = CT.bcell.range;
    const endS = this.mainEndS;
    const shots = c.level >= 3 ? 2 : 1;
    const chosen: Germ[] = [];
    for (let k = 0; k < shots; k++) {
      let best: Germ | null = null;
      let bs = Infinity;
      for (const g of this.germs) {
        if (g.dead || g.type !== c.antigen || chosen.includes(g)) continue;
        const d = Math.hypot(g.x - c.x, g.y - c.y);
        if (d > R) continue;
        let score = -(g.s / endS) * 200 + d * 0.3;
        if (g.opsonized > 2) score += 260;
        if (this.focusId === g.id) score -= 400;
        if (score < bs) {
          bs = score;
          best = g;
        }
      }
      if (best) chosen.push(best);
    }
    if (!chosen.length) {
      c.actT = 0.15;
      return;
    }
    c.actT = this.bcellInterval(c);
    // T cell help (inside a helper T's glow) makes better antibodies: one antigen level up
    const lv = Math.max(1, this.antigen[c.antigen!]) + (c.buffB > 1 ? 1 : 0);
    const dmg = CT.bcell.damage + CT.bcell.damagePerAntigen * lv;
    for (const g of chosen) this.fireAntibody(c, g, dmg);
  }

  private fireAntibody(c: Cell, g: Germ, dmg: number) {
    const d = Math.hypot(g.x - c.x, g.y - c.y);
    this.antibodies.push({
      id: this.nextId++,
      x0: c.x,
      y0: c.y,
      x: c.x,
      y: c.y,
      tx: g.x,
      ty: g.y,
      target: g.id,
      type: g.type,
      t: 0,
      dur: d / CT.bcell.antibodySpeed + 0.25,
      bulge: (0.22 + this.rng.range(0, 0.18)) * d * this.rng.sign(),
      dmg,
      retargets: 0,
      dead: false,
    });
    this.stats.antibodies++;
  }

  private updateAntibody(a: Antibody, dt: number) {
    let g = this.germById.get(a.target);
    if (!g || g.dead) {
      g = undefined;
      // re-aim at a nearby germ of the same type
      if (a.retargets < 2) {
        let best: Germ | undefined;
        let bd = 140;
        for (const o of this.germs) {
          if (o.dead || o.type !== a.type) continue;
          const d = Math.hypot(o.x - a.x, o.y - a.y);
          if (d < bd) {
            bd = d;
            best = o;
          }
        }
        if (best) {
          a.retargets++;
          a.target = best.id;
          a.x0 = a.x;
          a.y0 = a.y;
          a.t = 0;
          a.dur = bd / CT.bcell.antibodySpeed + 0.12;
          a.bulge *= 0.4;
          g = best;
        }
      }
    }
    if (g) {
      a.tx = g.x;
      a.ty = g.y;
    }
    a.t += dt / a.dur;
    const t = Math.min(1, a.t);
    // quadratic Bezier arc from the B cell to the (moving) target
    const mx = (a.x0 + a.tx) / 2;
    const my = (a.y0 + a.ty) / 2;
    const dx = a.tx - a.x0;
    const dy = a.ty - a.y0;
    const l = Math.hypot(dx, dy) || 1;
    const cx = mx + (-dy / l) * a.bulge;
    const cy = my + (dx / l) * a.bulge;
    const u = 1 - t;
    a.x = u * u * a.x0 + 2 * u * t * cx + t * t * a.tx;
    a.y = u * u * a.y0 + 2 * u * t * cy + t * t * a.ty;
    if (a.t >= 1) {
      a.dead = true;
      if (g && !g.dead) {
        // pop on the surface of the germ, on the side it arrived from
        const ix = 2 * (a.tx - cx);
        const iy = 2 * (a.ty - cy);
        const il = Math.hypot(ix, iy) || 1;
        const nx = -ix / il;
        const ny = -iy / il;
        this.emit({ k: 'pop', x: g.x + nx * g.r, y: g.y + ny * g.r, nx, ny });
        g.opsonized = CT.bcell.opsonize;
        if (GERMS[g.type].toxin) g.neutralized = CT.bcell.neutralize;
        this.tags[g.type]++;
        if (!this.star[g.type] && this.tags[g.type] >= MEMORY_TAGS) {
          this.star[g.type] = true;
          this.emit({ k: 'memory', germ: g.type });
        }
        this.damageGerm(g, a.dmg);
      }
    }
  }

  killCell(c: Cell, cause: 'age' | 'killed' | 'netosis' | 'dismiss') {
    if (c.dead) return;
    c.dead = true;
    for (const id of c.held) {
      const g = this.germById.get(id);
      if (g) g.heldBy = 0;
    }
    c.held = [];
    if (c.type === 'dendritic' && c.carryAmount && c.antigen) {
      this.pending[c.antigen] = Math.max(0, this.pending[c.antigen] - c.carryAmount);
      c.carryAmount = 0;
    }
    this.emit({ k: 'cellDeath', type: c.type, x: c.x, y: c.y, r: c.r, cause });
  }

  private cleanup() {
    if (this.germs.some((g) => g.dead)) {
      for (const g of this.germs) if (g.dead) this.germById.delete(g.id);
      this.germs = this.germs.filter((g) => !g.dead);
    }
    if (this.cells.some((c) => c.dead)) {
      for (const c of this.cells) {
        if (c.dead) {
          this.cellById.delete(c.id);
          for (const id of c.held) {
            const g = this.germById.get(id);
            if (g) g.heldBy = 0;
          }
        }
      }
      this.cells = this.cells.filter((c) => !c.dead);
    }
    if (this.antibodies.some((a) => a.dead)) this.antibodies = this.antibodies.filter((a) => !a.dead);
    if (this.nets.some((n) => n.age >= n.life)) this.nets = this.nets.filter((n) => n.age < n.life);
  }

  /**
   * Memory B cells recognise this germ, so each antigen delivery raises it an extra level.
   * Memory carried from earlier levels counts only on difficulties with full memory.
   */
  recall(t: GermType): boolean {
    return this.star[t] || (this.diff.fullMemory && this.carried.includes(t));
  }

  /** Germ types with memory at the end of the level (for saving). */
  memoryTypes(): GermType[] {
    return (Object.keys(this.star) as GermType[]).filter((k) => this.star[k] || this.carried.includes(k));
  }
}
