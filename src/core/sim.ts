import { CELLS, CELL_TUNING as CT, DIFFICULTIES, EXHAUSTION as EX, GERMS, GERM_ORDER, GERM_TUNING as GT, INFLAM, LATCH, antigenOfType, eats, targetTier } from '../data/content';
import { clamp, splitIntensity } from './math';
import { Rng } from './rng';
import type { CellType, DifficultyDef, DifficultyId, GermType, LevelDef } from './types';
import { Vessel } from './vessel';

export const DT = 1 / 60;
export const MAX_ANTIGEN = 3;
export const MEMORY_TAGS = 10;
const MAX_GERMS = 150;
const MAX_CELLS = 44;
/** How far upstream of its chemokine signal a regulatory T cell sits. */
const TREG_UPSTREAM = 70;

const perGerm = <T>(v: T) => Object.fromEntries(GERM_ORDER.map((g) => [g, v])) as Record<GermType, T>;

/** What each virus turns a cell of the vessel wall into. */
export const INFECTS: Partial<Record<GermType, GermType>> = {
  virus: 'infected',
  flu: 'infected',
  fluDrift: 'infected',
  herpes: 'hidden',
};

/** Antibodies (and killer T cells) against one strain that partly recognise another. */
export function crossMatch(antigen: GermType, target: GermType): number {
  if ((antigen === 'flu' && target === 'fluDrift') || (antigen === 'fluDrift' && target === 'flu')) return GT.fluDrift.cross;
  return 0;
}

/** Germ types whose antigen is worth bringing in with a dendritic cell (antibodies or killer T cells make a real difference). */
export function adaptiveMatters(t: GermType): boolean {
  return t !== 'bacteria' && t !== 'yeast' && t !== 'spore';
}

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
  /** For infected cells and infected red blood cells: the germ inside (whose antigen they carry). */
  src: GermType | null;
  /** For germs stuck to the wall: which side (-1 or 1); 0 for germs that drift with the blood. */
  wall: number;
  /** General-purpose timer: budding, invading, bursting, shedding spores, homing. */
  actT: number;
  /** Viruses released so far by an infected cell. */
  count: number;
  /** Arc length where a virus or spore tries to settle into the wall (-1: never). */
  settleAt: number;
  /** Seconds left of a regulatory T cell's suppression (rogue T cells). */
  suppressed: number;
  /** Damage per second while suppressed. */
  supDps: number;
  /** HIV: the helper T cell it is steering towards. */
  homing: number;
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
  /** A germ this cell is clinging to: something too big to swallow, or a cell it is killing. */
  latch: number;
  /** Where around that germ it clings. */
  latchA: number;
  /** Lives in the tissue from the start of the level: never ages, can't be sent away or upgraded. */
  resident: boolean;
  /** Inside a regulatory T cell's glow. */
  calm: boolean;
  /** Helper T boosts for killer T cells and eosinophils. */
  buffKill: number;
  buffEo: number;
  /** Exhaustion: 0 (fresh) to 1 (exhausted). Only killer T cells and NK cells tire. */
  tired: number;
  /** It has been fully exhausted once, so rest only brings it part of the way back. */
  scarred: boolean;
  /** Timer for the hurt flash while a worm fights back. */
  biteFx: number;
  /** A regulatory T cell sent without a signal, which chooses (and may later change) its own spot. */
  autoPost: boolean;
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
  /** The antigen its B cell makes antibodies against. */
  ag: GermType;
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
  | { k: 'cellDeath'; type: CellType; x: number; y: number; r: number; cause: CellDeathCause }
  | { k: 'leave'; type: CellType; x: number; y: number }
  | { k: 'germDeath'; type: GermType; x: number; y: number; r: number }
  | { k: 'engulf'; x: number; y: number }
  | { k: 'slip'; type: GermType; x: number; y: number }
  | { k: 'pop'; x: number; y: number; nx: number; ny: number }
  | { k: 'netosis'; x: number; y: number; r: number }
  | { k: 'histamine'; x: number; y: number; r: number }
  | { k: 'toxin'; x: number; y: number; r: number }
  | { k: 'organHit'; dmg: number; x: number; y: number; type?: GermType }
  | { k: 'divide'; type: GermType; x: number; y: number }
  | { k: 'antigen'; germ: GermType; level: number }
  | { k: 'memory'; germ: GermType }
  | { k: 'wave'; index: number; big: boolean }
  | { k: 'bonus'; amount: number }
  | { k: 'upgrade'; x: number; y: number }
  | { k: 'infect'; germ: GermType; x: number; y: number }
  | { k: 'bud'; x: number; y: number }
  | { k: 'lysis'; type: GermType; x: number; y: number; r: number }
  | { k: 'apoptosis'; type: GermType; x: number; y: number; r: number }
  | { k: 'invade'; x: number; y: number }
  | { k: 'sprout'; x: number; y: number }
  | { k: 'degranulate'; x: number; y: number; r: number }
  | { k: 'hivInfect'; x: number; y: number }
  | { k: 'suppress'; x: number; y: number }
  | { k: 'allergy'; x: number; y: number; r: number }
  | { k: 'exhausted'; type: CellType; x: number; y: number }
  | { k: 'inflamHigh' }
  | { k: 'win' }
  | { k: 'lose' };

export type CellDeathCause = 'age' | 'killed' | 'netosis' | 'dismiss' | 'infected';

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
  src?: GermType;
  zone?: [number, number];
}

const tmp = { x: 0, y: 0 };
const way = { x: 0, y: 0 };
const aim = { x: 0, y: 0 };

/** How a cell's exhaustion shows: 0 fresh, 1 tired, 2 exhausted. */
export function tiredStage(c: Cell): 0 | 1 | 2 {
  return c.tired >= EX.looksExhausted ? 2 : c.tired >= EX.looksTired ? 1 : 0;
}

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
  antigen: Record<GermType, number> = perGerm(0);
  pending: Record<GermType, number> = perGerm(0);
  /** Memory star per germ type (faster, stronger B cell response). */
  star: Record<GermType, boolean> = perGerm(false);
  carried: GermType[] = [];
  tags: Record<GermType, number> = perGerm(0);
  /** Antigens that can turn up in this level (shown as chips, offered in the B cell menu). */
  antigens: GermType[] = [];
  /** Antigens a killer T cell can act on here: viruses and tumours whose cells show ID badges. */
  mhcAntigens: GermType[] = [];
  /** Inflammation, 0-100 (only on levels with the meter). */
  inflam = 0;
  inflamOn: boolean;
  private inflamWarned = false;
  signal: { x: number; y: number } | null = null;
  focusId = 0;
  waveIdx = -1;
  nextWaveAt: number;
  queue: QueuedSpawn[] = [];
  state: 'playing' | 'won' | 'lost' = 'playing';
  events: SimEvent[] = [];
  recordEvents = true;
  stats = { kills: 0, leaks: 0, cellsSent: 0, atpSpent: 0, netosis: 0, antibodies: 0, divisions: 0, spawnedGerms: 0, infections: 0, exhausted: 0 };
  private nextId = 1;
  private buffT = 0;
  private targetCount = new Map<number, number>();
  hpMul: number;
  private countMul: number;
  private residentCount = 0;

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
    this.inflamOn = !!level.inflammation;
    const extra = splitIntensity(level.diffScale?.[opts.difficulty] ?? 1);
    this.hpMul = this.diff.hp * level.toughness * extra.toughness;
    this.countMul = this.diff.count * level.pressure * extra.pressure;
    for (const c of level.roster) {
      this.cooldown[c] = 0;
      this.cooldownMax[c] = 1;
    }
    for (const gt of level.germs) {
      const a = antigenOfType(gt);
      if (a && a !== 'src' && !this.antigens.includes(a)) this.antigens.push(a);
      const into = INFECTS[gt];
      if ((into && GERMS[into].mhc) || gt === 'hiv') this.mhcAntigens.push(gt);
      if (gt === 'tumor' && !this.mhcAntigens.includes('tumor')) this.mhcAntigens.push('tumor');
    }
    if (level.roster.includes('dendritic') && opts.memory) {
      for (const gt of this.antigens) {
        if (opts.memory.includes(gt)) {
          // Memory does not skip antigen presentation: a dendritic cell still has to bring
          // the antigen back, but each trip counts double (see `recall`).
          this.carried.push(gt);
          if (this.diff.fullMemory) this.star[gt] = true;
        }
      }
    }
    for (const r of level.residents ?? []) {
      const p = r.path ?? 0;
      const g = this.vessel.paths[p];
      const s = g.endS * r.at;
      const hw = g.hw[this.vessel.index(p, s)];
      this.vessel.point(p, s, r.side * (hw - CELLS[r.type].radius - 12), tmp);
      const c = this.makeCell(r.type, tmp.x, tmp.y, tmp.x, tmp.y, true, true);
      c.resident = true;
      c.life = Infinity;
      c.arrived = true;
      c.vx = 0;
      c.vy = 0;
      this.residentCount++;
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
    return this.antigens.some((g) => this.antigen[g] + this.pending[g] < MAX_ANTIGEN);
  }

  anyAntigen(): boolean {
    return this.antigens.some((g) => this.antigen[g] > 0);
  }

  /** A killer T cell can act once a virus or tumour antigen (or a strain that cross-reacts) is known. */
  killerReady(): boolean {
    return this.mhcAntigens.some((a) => this.antigen[a] > 0 || this.antigens.some((o) => this.antigen[o] > 0 && crossMatch(o, a) > 0));
  }

  cost(type: CellType): number {
    return CELLS[type].cost;
  }

  canSpawn(type: CellType, antigen?: GermType | null): SpawnBlock {
    if (!this.level.roster.includes(type)) return 'locked';
    if (type === 'dendritic' && !this.dcUseful()) return 'useless';
    if ((type === 'bcell' || type === 'helperT') && !this.anyAntigen()) return 'antigen';
    if (type === 'killerT' && !this.killerReady()) return 'antigen';
    if (type === 'bcell' && antigen && this.antigen[antigen] < 1) return 'antigen';
    if ((this.cooldown[type] ?? 0) > 0) return 'recharging';
    if (this.atp < this.cost(type)) return 'atp';
    if (this.cells.length - this.residentCount >= MAX_CELLS) return 'crowded';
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
    let autoPost = false;
    if (type === 'treg') {
      if (!this.signal && !(focus && !focus.dead)) {
        const spot = this.tregAutoSpot(null)!;
        ax = spot.x;
        ay = spot.y;
        autoPost = true;
      }
      this.tregPost(ax, ay, tmp);
      ax = tmp.x;
      ay = tmp.y;
    }
    this.signal = null;
    const c = this.makeCell(type, sx, sy, ax, ay);
    c.autoPost = autoPost;
    if (dcType) c.antigen = dcType;
    c.invested = def.cost;
    if (type === 'neutrophil') this.addInflam(INFLAM.neutrophil, ax, ay);
    if (type === 'bcell') {
      c.antigen = antigen!;
      if (memory) {
        c.memory = true;
        c.level = 2;
      }
    }
    return c;
  }

  private makeCell(type: CellType, x: number, y: number, ax: number, ay: number, recruited = false, silent = false): Cell {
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
      charges: type === 'mast' ? CT.mast.granules : type === 'eosinophil' ? CT.eosinophil.granules : 0,
      tx: ax,
      ty: ay,
      flash: 0,
      phase: this.rng.range(0, 1000),
      dead: false,
      latch: 0,
      latchA: 0,
      resident: false,
      calm: false,
      buffKill: 1,
      buffEo: 1,
      tired: 0,
      scarred: false,
      biteFx: 0,
      autoPost: false,
    };
    this.cells.push(c);
    this.cellById.set(c.id, c);
    if (!silent) this.emit({ k: 'spawn', type, x, y, recruited });
    return c;
  }

  upgradeCost(c: Cell): number | null {
    if (c.resident) return null;
    const ups = CELLS[c.type].upgrades;
    if (c.level - 1 >= ups.length) return null;
    return ups[c.level - 1].cost;
  }

  upgrade(id: number): boolean {
    const c = this.cellById.get(id);
    if (!c || c.dead || c.resident || this.state !== 'playing') return false;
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
    if ((c.type === 'killerT' || c.type === 'nk') && c.level === 3) {
      c.maxHp *= 1.5;
      c.hp += c.maxHp / 3;
      c.life += c.type === 'killerT' ? 45 : 40;
    }
    if (c.type === 'eosinophil' && c.level === 2 && c.charges > 0) c.charges += 3;
    this.emit({ k: 'upgrade', x: c.x, y: c.y });
    return true;
  }

  refund(c: Cell): number {
    if (c.resident) return 0;
    return Math.floor(0.5 * c.invested * Math.max(0, 1 - c.age / c.life));
  }

  dismiss(id: number): boolean {
    const c = this.cellById.get(id);
    if (!c || c.dead || c.resident) return false;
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
  /** `slop` widens every pick distance, for touches (a fingertip is far less precise than a mouse). */
  pickAt(x: number, y: number, slop = 0): Pick {
    let bc: Cell | null = null;
    let bd = Infinity;
    for (const c of this.cells) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - x, c.y - y) - c.r;
      if (d <= 6 + slop && d < bd) {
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
      if (d <= g.r + 14 + slop && d < bd) {
        bd = d;
        best = g;
      }
    }
    if (best) return { kind: 'germ', id: best.id };
    bd = Infinity;
    for (const c of this.cells) {
      if (c.dead) continue;
      const d = Math.hypot(c.x - x, c.y - y) - c.r;
      if (d <= 14 + slop && d < bd) {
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
    if (this.inflamOn) this.updateInflammation(dt);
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
      if (GERMS[q.germ].stationary) this.spawnOnWall(q.germ, q.path, q.zone ?? [0.3, 0.75], q.src ?? null);
      else this.spawnGerm(q.germ, q.path);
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
        this.queue.push({ t, germ: gr.germ, path: gr.path ?? 0, src: gr.src, zone: gr.zone });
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
    const endS = this.vessel.paths[path].endS;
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
      src: null,
      wall: 0,
      actT: 0,
      count: 0,
      settleAt: -1,
      suppressed: 0,
      supDps: 0,
      homing: 0,
    };
    // viruses and spores may settle into the wall somewhere along the way
    const settleChance = INFECTS[type] ? (GT[type as 'virus'].infectChance ?? 0) : type === 'spore' ? GT.spore.germinateChance : 0;
    if (settleChance > 0 && this.rng.chance(settleChance)) gm.settleAt = Math.max(s + 120, this.rng.range(0.15, 0.8) * endS);
    if (type === 'merozoite') gm.actT = this.rng.range(GT.merozoite.invade[0], GT.merozoite.invade[1]);
    else if (type === 'iRBC') gm.actT = this.rng.range(GT.iRBC.burstAfter[0], GT.iRBC.burstAfter[1]);
    else if (type === 'hyphae') gm.actT = GT.hyphae.shedEvery * this.rng.range(0.6, 1.1);
    else if (type === 'infected' || type === 'hidden') gm.actT = GT[type].budEvery * this.rng.range(0.5, 1);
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
    // a regulatory T cell is switching this rogue T cell off: it slows down and self-destructs
    if (g.suppressed > 0) {
      g.suppressed -= dt;
      this.damageGerm(g, g.supDps * dt, false, true);
      if (g.dead) return;
    }
    // a slippery capsule also lets bacteria wriggle through NETs, until antibodies coat it
    const slippery = !!def.capsule && g.opsonized <= 0;
    if (g.trapT > 0) {
      g.trapT -= dt;
      // NETs wear germs down continuously; the germ flashes every half second
      g.netDmgT -= dt;
      const flash = g.netDmgT <= 0;
      if (flash) g.netDmgT = 0.5;
      const netMul = g.type === 'hyphae' ? GT.hyphae.netBonus : g.type === 'fluke' ? 0.5 : 1;
      this.damageGerm(g, CT.neutrophil.net.dps * dt * (slippery ? 0.5 : 1) * netMul, flash);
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
    if (def.stationary) {
      this.updateWallGerm(g, dt);
      return;
    }
    if (g.heldBy) return;

    // malaria: a free parasite gets into a red blood cell unless antibodies coat it; an
    // infected red cell bursts open after a while, releasing new parasites
    if (g.type === 'merozoite' && g.neutralized <= 0) {
      g.actT -= dt;
      if (g.actT <= 0 && this.transform(g, 'iRBC', 'merozoite')) {
        this.emit({ k: 'invade', x: g.x, y: g.y });
        return;
      }
    } else if (g.type === 'iRBC') {
      g.actT -= dt;
      if (g.actT <= 0) {
        for (let k = 0; k < GT.iRBC.burst; k++) {
          const m = this.spawnGerm('merozoite', g.path, g.s + 4, g.d + (k - 0.5) * 12, 0);
          if (m) m.actT *= 0.8;
        }
        this.emit({ k: 'lysis', type: g.type, x: g.x, y: g.y, r: g.r });
        this.removeGerm(g);
        return;
      }
    }

    let sp = g.speed;
    if (g.slowT > 0) sp *= g.slowF;
    if (g.trapT > 0) sp *= slippery ? 0.6 : CT.neutrophil.net.slow;
    if (g.opsonized > 0) sp *= 0.8;
    if (g.suppressed > 0) sp *= CT.treg.suppressSlow;
    g.s += sp * dt;
    const path = this.vessel.paths[g.path];
    const hw = path.hw[this.vessel.index(g.path, g.s)];
    const lim = Math.max(4, hw - g.r - 8);
    let latSpeed = 16;
    if (g.type === 'hiv' && g.neutralized <= 0) {
      if (this.hivHoming(g, dt)) return;
      if (g.homing) latSpeed = 46;
    }
    g.dTimer -= dt;
    if (g.dTimer <= 0 && !g.homing) {
      g.dTimer = this.rng.range(1.5, 3.5);
      g.dTarget = this.rng.range(-0.85, 0.85) * lim;
    }
    const lat = latSpeed * dt * (g.trapT > 0 ? 0.2 : 1);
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
      const dmg = def.organDamage * (g.neutralized > 0 && def.kind === 'virus' ? 0.5 : 1);
      this.organHp -= dmg;
      this.stats.leaks++;
      if (g.type === 'pollen') this.addInflam(GT.pollen.inflam);
      if (g.type === 'autoT') this.addInflam(GT.autoT.inflam);
      this.emit({ k: 'organHit', dmg, x: g.x, y: g.y, type: g.type });
      this.removeGerm(g);
      return;
    }
    // a virus slips into a cell of the vessel wall; a mould spore sprouts there
    if (g.settleAt >= 0 && g.s >= g.settleAt && g.neutralized <= 0 && g.trapT <= 0) {
      if (g.s > path.endS - 110) g.settleAt = -1;
      else if (this.settle(g)) return;
    }
    const maxGen = g.type === 'yeast' ? GT.yeast.gens : g.type === 'tumor' || g.type === 'stealthTumor' ? 2 : 1;
    if (def.divideTime && g.gen < maxGen && g.trapT <= 0 && g.suppressed <= 0) {
      g.divideT -= dt;
      if (g.divideT <= 0) {
        g.gen++;
        const side = g.d > 0 ? -1 : 1;
        const child = this.spawnGerm(g.type, g.path, g.s, clamp(g.d + side * (g.r + 6), -lim, lim), g.gen, g.hp);
        if (child) {
          child.dTarget = child.d;
          this.stats.divisions++;
          this.emit({ k: 'divide', type: g.type, x: g.x, y: g.y });
        }
        if (maxGen > 1) g.divideT = def.divideTime * this.rng.range(0.85, 1.15);
      }
    }
  }

  /** Infected cells bud new viruses and finally burst; hyphae grow, shed spores and eat into the organ. */
  private updateWallGerm(g: Germ, dt: number) {
    g.vx = 0;
    g.vy = 0;
    if (g.type === 'hyphae') {
      const T = GT.hyphae;
      const base = T.hp * this.hpMul;
      if (g.maxHp < base * T.maxGrow) {
        const grow = T.grow * this.hpMul * dt;
        g.maxHp += grow;
        g.hp += grow;
      }
      this.organHp -= T.organDrain * dt;
      g.actT -= dt;
      if (g.actT <= 0) {
        g.actT = T.shedEvery * this.rng.range(0.85, 1.15);
        const sp = this.spawnGerm('spore', g.path, g.s + g.r, g.d * 0.6);
        if (sp) sp.settleAt = this.rng.chance(GT.spore.germinateChance) ? g.s + this.rng.range(160, 420) : -1;
      }
      return;
    }
    if (g.type === 'infected' || g.type === 'hidden') {
      const T = GT[g.type];
      g.actT -= dt;
      if (g.actT > 0 || !g.src) return;
      if (g.count < T.buds) {
        g.count++;
        g.actT = T.budEvery * this.rng.range(0.85, 1.15);
        this.release(g, 1);
        this.emit({ k: 'bud', x: g.x, y: g.y });
      } else {
        this.release(g, T.burst);
        this.emit({ k: 'lysis', type: g.type, x: g.x, y: g.y, r: g.r });
        this.removeGerm(g);
      }
    }
  }

  /** An infected cell lets new viruses out into the blood. */
  private release(g: Germ, n: number) {
    for (let k = 0; k < n; k++) {
      const v = this.spawnGerm(g.src!, g.path, Math.max(0, g.s + 6), g.d * 0.55 + (k - (n - 1) / 2) * 10);
      if (v && v.settleAt >= 0) v.settleAt = Math.max(v.settleAt, g.s + 140);
    }
  }

  /** Turns a germ into another kind in place (a malaria parasite entering a red blood cell). */
  private transform(g: Germ, into: GermType, src: GermType): boolean {
    const n = this.spawnGerm(into, g.path, g.s, g.d, 0);
    if (!n) return false;
    n.src = src;
    n.dTarget = g.dTarget;
    this.removeGerm(g);
    return true;
  }

  /** Is there already something stuck to the wall close to this spot? */
  private wallCrowded(x: number, y: number, r: number, max: number): boolean {
    let n = 0;
    for (const o of this.germs) {
      if (o.dead || !GERMS[o.type].stationary) continue;
      if ((o.x - x) ** 2 + (o.y - y) ** 2 < r * r && ++n >= max) return true;
    }
    return false;
  }

  /** A virus enters a cell of the vessel wall, or a spore sprouts into hyphae there. */
  private settle(g: Germ): boolean {
    const into: GermType = g.type === 'spore' ? 'hyphae' : INFECTS[g.type] ?? 'infected';
    const side = g.d >= 0 ? 1 : -1;
    const w = this.wallSpot(g.path, g.s, side, GERMS[into].radius, way);
    if (this.wallCrowded(w.x, w.y, into === 'hyphae' ? 95 : 55, into === 'hyphae' ? 1 : 2)) {
      g.settleAt = g.s + 70;
      return false;
    }
    const n = this.placeOnWall(into, g.path, g.s, side, g.type === 'spore' ? null : g.type);
    if (!n) return false;
    this.stats.infections++;
    if (into === 'hyphae') this.emit({ k: 'sprout', x: n.x, y: n.y });
    else this.emit({ k: 'infect', germ: into, x: n.x, y: n.y });
    this.removeGerm(g);
    return true;
  }

  private wallSpot(path: number, s: number, side: number, r: number, out: { x: number; y: number }) {
    const hw = this.vessel.paths[path].hw[this.vessel.index(path, s)];
    return this.vessel.point(path, s, side * Math.max(0, hw - r - 6), out);
  }

  private placeOnWall(type: GermType, path: number, s: number, side: number, src: GermType | null): Germ | null {
    const hw = this.vessel.paths[path].hw[this.vessel.index(path, s)];
    const g = this.spawnGerm(type, path, s, side * Math.max(0, hw - GERMS[type].radius - 6));
    if (!g) return null;
    g.wall = side;
    g.src = src;
    g.dTarget = g.d;
    return g;
  }

  /** Germs that start out stuck to the wall (infected cells at the start of an infection). */
  spawnOnWall(type: GermType, path: number, zone: [number, number], src: GermType | null): Germ | null {
    const P = this.vessel.paths[path];
    for (let k = 0; k < 8; k++) {
      const s = this.rng.range(zone[0], zone[1]) * P.endS;
      const side = this.rng.sign();
      const w = this.wallSpot(path, s, side, GERMS[type].radius, way);
      if (k < 7 && this.wallCrowded(w.x, w.y, 70, 1)) continue;
      return this.placeOnWall(type, path, s, side, src ?? (type === 'hidden' ? 'herpes' : type === 'infected' ? 'virus' : null));
    }
    return null;
  }

  /** HIV steers across the stream towards a helper T cell and infects it on contact. */
  private hivHoming(g: Germ, dt: number): boolean {
    g.actT -= dt;
    if (g.actT <= 0) {
      g.actT = 0.4;
      g.homing = 0;
      let bd: number = GT.hiv.homeRange;
      for (const c of this.cells) {
        if (c.dead || c.type !== 'helperT') continue;
        const d = Math.hypot(c.x - g.x, c.y - g.y);
        if (d >= bd) continue;
        const pr = this.vessel.project(c.x, c.y);
        const sOn = this.vessel.onPath(pr.path, pr.s, g.path);
        if (sOn === null || sOn < g.s - 30) continue;
        bd = d;
        g.homing = c.id;
        g.dTarget = pr.d;
      }
    }
    if (!g.homing) return false;
    const c = this.cellById.get(g.homing);
    if (!c || c.dead) {
      g.homing = 0;
      return false;
    }
    if (Math.hypot(c.x - g.x, c.y - g.y) > g.r + c.r + 3) return false;
    // infect: the helper T cell becomes a virus factory where it stands
    const x = c.x;
    const y = c.y;
    const pr = this.vessel.project(x, y);
    const n = this.spawnGerm('infected', pr.path, Math.max(0, pr.s), pr.d);
    if (!n) return false;
    n.src = 'hiv';
    n.wall = pr.d >= 0 ? 1 : -1;
    n.x = x;
    n.y = y;
    if (c.resident) this.residentCount--;
    this.killCell(c, 'infected');
    this.stats.infections++;
    this.emit({ k: 'hivInfect', x, y });
    this.removeGerm(g);
    return true;
  }

  damageGerm(g: Germ, dmg: number, flash = true, apoptosis = false) {
    if (g.dead) return;
    g.hp -= dmg;
    if (flash) g.flash = 0.14;
    if (g.hp <= 0) {
      this.stats.kills++;
      // your own cells die tidily (apoptosis), with whatever was inside them trapped
      if (apoptosis || GERMS[g.type].host) this.emit({ k: 'apoptosis', type: g.type, x: g.x, y: g.y, r: g.r });
      else this.emit({ k: 'germDeath', type: g.type, x: g.x, y: g.y, r: g.r });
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
      c.buffKill = 1;
      c.buffEo = 1;
      c.calm = false;
    }
    for (const h of this.cells) {
      if (h.dead) continue;
      if (h.type === 'helperT') {
        const R = this.auraRadius(h);
        const top = h.level >= 3;
        const bB = top ? 2.5 : CT.helperT.bBoost;
        const bP = top ? 2 : CT.helperT.phagoBoost;
        const bK = top ? 2 : CT.helperT.killBoost;
        const bE = top ? 1.8 : CT.helperT.eoBoost;
        for (const c of this.cells) {
          if (c.dead || c === h) continue;
          const dx = c.x - h.x;
          const dy = c.y - h.y;
          if (dx * dx + dy * dy > R * R) continue;
          if (c.type === 'bcell') c.buffB = Math.max(c.buffB, bB);
          else if (c.type === 'neutrophil' || c.type === 'macrophage') c.buffPhago = Math.max(c.buffPhago, bP);
          else if (c.type === 'killerT') c.buffKill = Math.max(c.buffKill, bK);
          else if (c.type === 'eosinophil') c.buffEo = Math.max(c.buffEo, bE);
        }
      } else if (h.type === 'treg') {
        const R = this.tregRadius(h);
        for (const c of this.cells) {
          if (c.dead || c === h) continue;
          if ((c.x - h.x) ** 2 + (c.y - h.y) ** 2 <= R * R) c.calm = true;
        }
        const dps = CT.treg.suppressDps * (h.level >= 3 ? 1.8 : 1) * this.hpMul;
        for (const g of this.germs) {
          if (g.dead || g.type !== 'autoT') continue;
          if ((g.x - h.x) ** 2 + (g.y - h.y) ** 2 > R * R) continue;
          if (g.suppressed <= 0) this.emit({ k: 'suppress', x: g.x, y: g.y });
          g.suppressed = 0.4;
          g.supDps = Math.max(g.supDps, dps);
        }
      }
    }
  }

  tregRadius(c: Cell) {
    return CT.treg.range * (c.level >= 2 ? 1.3 : 1);
  }

  /** Inflammation from an immune reaction at (x, y): much less inside a regulatory T cell's glow. */
  addInflam(amount: number, x?: number, y?: number) {
    if (!this.inflamOn) return;
    let a = amount;
    if (x !== undefined && y !== undefined) {
      for (const c of this.cells) {
        if (c.dead || c.type !== 'treg') continue;
        const R = this.tregRadius(c);
        if ((c.x - x) ** 2 + (c.y - y!) ** 2 <= R * R) {
          a *= INFLAM.tregCut;
          break;
        }
      }
    }
    this.inflam = Math.min(100, this.inflam + a);
  }

  private updateInflammation(dt: number) {
    let cool = INFLAM.decay;
    for (const c of this.cells) if (c.type === 'treg' && !c.dead) cool += CT.treg.cool * (c.level >= 3 ? 2 : 1);
    if (this.level.burden) {
      // in sepsis the infection everywhere keeps cytokines pouring out
      let n = 0;
      for (const g of this.germs) if (!g.dead && !g.heldBy && !GERMS[g.type].host) n++;
      this.inflam += this.level.burden * n * dt;
    }
    this.inflam = clamp(this.inflam - cool * dt, 0, 100);
    if (this.inflam > INFLAM.threshold) {
      this.organHp -= (this.inflam - INFLAM.threshold) * INFLAM.damage * dt;
      if (!this.inflamWarned) {
        this.inflamWarned = true;
        this.emit({ k: 'inflamHigh' });
      }
    } else if (this.inflam < INFLAM.threshold - 15) this.inflamWarned = false;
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
        if (c.resident) this.residentMast(c, dt);
        else this.mast(c, dt);
        break;
      case 'dendritic':
        this.dendritic(c, dt);
        break;
      case 'bcell':
        this.bcell(c, dt);
        break;
      case 'helperT':
        if (!c.resident) this.helperT(c, dt);
        break;
      case 'killerT':
      case 'nk':
        this.killer(c, dt);
        break;
      case 'eosinophil':
        this.eosinophil(c, dt);
        break;
      case 'treg':
        this.treg(c, dt);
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

  /** How fast a cell kills for how tired it is: 1 while fresh, falling to a third when exhausted. */
  stamina(c: Cell): number {
    return 1 - (1 - EX.slowest) * clamp((c.tired - EX.fresh) / (1 - EX.fresh), 0, 1);
  }

  /** Killing without a break tires a cell; anything else is a rest. */
  private tire(c: Cell, working: boolean, dt: number) {
    const work = EX.work[c.type];
    if (!work) return;
    if (!working) {
      const floor = c.scarred ? EX.scar : 0;
      if (c.tired > floor) c.tired = Math.max(floor, c.tired - dt / EX.rest);
      return;
    }
    // T cell help keeps killer T cells going for longer
    c.tired = Math.min(1, c.tired + (dt / work) * (c.type === 'killerT' && c.buffKill > 1 ? EX.helped : 1));
    if (c.tired >= 1 && !c.scarred) {
      c.scarred = true;
      this.stats.exhausted++;
      this.emit({ k: 'exhausted', type: c.type, x: c.x, y: c.y });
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
        // cells living in the tissue stay put; whoever bumps into them moves aside
        const ka = a.resident ? 0 : b.resident ? 2 : 1;
        const kb = b.resident ? 0 : a.resident ? 2 : 1;
        a.x -= ux * push * ka;
        a.y -= uy * push * ka;
        b.x += ux * push * kb;
        b.y += uy * push * kb;
      }
    }
  }

  /** The antigen a germ carries (an infected cell carries its virus's), or null. */
  agOf(g: Germ): GermType | null {
    const a = antigenOfType(g.type);
    return a === 'src' ? g.src : a;
  }

  /** Can this phagocyte swallow this germ right now? */
  edible(c: Cell, g: Germ): boolean {
    if (g.type === 'autoT') return c.type === 'macrophage' && g.suppressed > 0;
    return eats(c.type, g.type);
  }

  /** Something too big to swallow that this cell attacks from outside instead. */
  latchable(c: Cell, g: Germ): boolean {
    return !!LATCH[g.type]?.[c.type];
  }

  /** How well a B cell's antibodies stick to this germ (0: not at all, 1: a perfect match). */
  abMatch(ag: GermType, g: Germ): number {
    const def = GERMS[g.type];
    if (!(def.antibodies ?? !def.host)) return 0;
    const a = this.agOf(g);
    if (!a) return 0;
    return a === ag ? 1 : crossMatch(ag, a);
  }

  /** Can a killer T cell see this cell's antigen on its ID badges? Returns the antigen level it uses (0: no). */
  killerSees(g: Germ): number {
    const def = GERMS[g.type];
    if (!def.host || !def.mhc) return 0;
    const a = this.agOf(g);
    if (!a) return 0;
    let lv = this.antigen[a];
    // T cells look at pieces of the virus's insides, which drift much less than its spikes
    for (const o of this.antigens) if (crossMatch(o, a) > 0) lv = Math.max(lv, this.antigen[o]);
    return lv;
  }

  /** Can this cell type actually hurt or use this germ? */
  canAffect(c: Cell, g: Germ): boolean {
    switch (c.type) {
      case 'neutrophil':
      case 'macrophage':
        return this.edible(c, g) || this.latchable(c, g);
      case 'dendritic': {
        const need = (t: GermType) => this.antigen[t] + this.pending[t] < MAX_ANTIGEN;
        if (c.state !== 'go') return false;
        const a = this.agOf(g);
        if (!a) return false;
        return c.antigen && need(c.antigen) ? a === c.antigen : need(a);
      }
      case 'bcell':
        return !!c.antigen && this.abMatch(c.antigen, g) > 0;
      case 'killerT':
        return this.killerSees(g) > 0;
      case 'nk':
        return g.type === 'hidden' || g.type === 'stealthTumor';
      case 'eosinophil':
        return GERMS[g.type].kind === 'parasite' && !!GERMS[g.type].big;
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
   * if it can still catch them before they reach the organ. It goes for the lowest priority
   * tier first (see TARGET_PRIORITY: small germs before worms), then prefers germs it can
   * reach soonest, germs nearer the organ, and germs nobody else is chasing.
   * `belowTier` limits the search to tiers below it (used to break off a worm for a bacterium).
   */
  private findPhagoTarget(c: Cell, speed: number, belowTier = Infinity): Germ | null {
    const def = CELLS[c.type];
    const sense = c.arrived ? def.aggro * 1.15 : def.aggro * 0.8;
    const zone = def.aggro + 90;
    const pursue = def.aggro * 2.2;
    const cp = this.vessel.project(c.x, c.y);
    const cProg = cp.s / this.vessel.paths[cp.path].endS;
    const focus = this.focusId ? this.germById.get(this.focusId) : undefined;
    // the player's focus beats the priority tiers
    if (focus && !focus.dead && !focus.heldBy && focus.id !== c.latch && this.canAffect(c, focus) && (belowTier === Infinity || targetTier(c.type, focus.type) < belowTier)) {
      const d = Math.hypot(focus.x - c.x, focus.y - c.y);
      if (d <= def.aggro * 1.4) return focus;
    }
    let best: Germ | null = null;
    let bs = Infinity;
    let bt = Infinity;
    for (const g of this.germs) {
      if (g.dead || g.heldBy) continue;
      const tier = targetTier(c.type, g.type);
      if (tier >= belowTier || tier > bt) continue;
      const big = !!GERMS[g.type].big;
      if (big ? !this.latchable(c, g) : !this.edible(c, g)) continue;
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
      // germs about to settle into the wall, or about to get into a red blood cell, come first
      if (g.settleAt >= 0) score -= 45 * clamp(1 - (g.settleAt - g.s) / 300, 0, 1);
      if (g.type === 'merozoite') score -= 35 * clamp(1 - g.actT / 5, 0, 1);
      // something big is a long job: it's worth it, but grab the small fry first
      if (big) score += c.type === 'neutrophil' && g.type === 'hyphae' ? 10 : 60;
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
      if (tier < bt || score < bs) {
        bt = tier;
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
    let mul = c.buffPhago;
    if (c.type === 'macrophage' && c.level >= 2) mul *= 1.4;
    // digest held germs in bites
    if (c.held.length) {
      // digestion is continuous; the germ flashes with each half-second "bite"
      c.biteT -= dt;
      const flash = c.biteT <= 0;
      if (flash) c.biteT = 0.5;
      for (const id of [...c.held]) {
        const g = this.germById.get(id);
        if (!g || g.dead) continue;
        const m = mul * (g.opsonized > 0 ? 1.6 : GERMS[g.type].capsule ? GT.encapsulated.capsuleDigest : 1);
        this.damageGerm(g, T.dps * dt * m, flash);
      }
    }
    // clinging to something too big to swallow (hyphae, worms): attack it from outside,
    // but break off when a germ that comes first (a lower priority tier) is within reach
    if (c.latch) {
      const g = this.germById.get(c.latch);
      if (!g || g.dead) c.latch = 0;
      else if (c.held.length < cap) {
        const tier = targetTier(c.type, g.type);
        c.retargetT -= dt;
        if (tier > 0 && c.retargetT <= 0) {
          c.retargetT = 0.25;
          const better = this.findPhagoTarget(c, speed, tier);
          if (better) {
            c.latch = 0;
            c.stateT = 0;
            c.target = better.id;
          }
        }
      }
    }
    if (c.latch) {
      const g = this.germById.get(c.latch)!;
      {
        this.cling(c, g, dt);
        c.biteT -= c.held.length ? 0 : dt;
        const flash = c.biteT <= 0;
        if (flash) c.biteT = 0.5;
        this.damageGerm(g, T.dps * dt * mul * (LATCH[g.type]?.[c.type] ?? 0) * (g.opsonized > 0 ? 1.3 : 1), flash);
        // neutrophils sense that a target is too big to eat and throw a NET over it instead
        if (c.type === 'neutrophil' && !g.dead) {
          c.stateT += dt;
          if (c.stateT > 5 && this.netosis(c)) return;
        }
        return;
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
          if (GERMS[tg.type].big) {
            c.latch = tg.id;
            c.latchA = Math.atan2(c.y - tg.y, c.x - tg.x);
            c.stateT = 0;
            c.target = 0;
            this.emit({ k: 'engulf', x: c.x, y: c.y });
            return;
          }
          const capsule = GERMS[tg.type].capsule && tg.opsonized <= 0;
          const tiny = 'grabChance' in GT[tg.type as 'virus'] && !GERMS[tg.type].capsule ? (GT[tg.type as 'virus'].grabChance as number) : 1;
          const ok = capsule ? this.rng.chance(GT.encapsulated.grabChance) : tiny < 1 && tg.opsonized <= 0 ? this.rng.chance(tiny) : true;
          if (ok) {
            tg.heldBy = c.id;
            c.held.push(tg.id);
            tg.flash = 0.14;
            c.target = 0;
            c.biteT = Math.min(c.biteT, 0.25);
            if (tg.type === 'pollen' && c.type === 'neutrophil') this.addInflam(INFLAM.neutrophil, c.x, c.y);
            this.emit({ k: 'engulf', x: tg.x, y: tg.y });
          } else {
            // slid off the capsule (or the tiny virus wriggled free)
            tg.d += this.rng.sign() * 10;
            this.emit({ k: 'slip', type: tg.type, x: tg.x, y: tg.y });
          }
        }
        return;
      }
    } else c.target = 0;
    // Full (busy digesting) or nothing to chase: head for the post, then wait there.
    this.waitAtPost(c, dt, search, (g) => (GERMS[g.type].big ? this.latchable(c, g) : this.edible(c, g)));
  }

  /** Holding its post, a cell leans towards the nearest germ it could deal with, ready to meet it. */
  private waitAtPost(c: Cell, dt: number, search: boolean, wants: (g: Germ) => boolean) {
    if (!c.arrived) {
      this.moveTo(c, c.ax, c.ay, dt, true);
      return;
    }
    if (search) {
      c.tx = c.ax;
      c.ty = c.ay;
      let bd = 520;
      for (const g of this.germs) {
        if (g.dead || g.heldBy || !wants(g)) continue;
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

  /** Stay pressed against a germ's surface as it moves. */
  private cling(c: Cell, g: Germ, dt: number) {
    // a worm fights back against the cells clinging to it
    const bite = (GT[g.type] as { latchDps?: number }).latchDps ?? 0;
    if (bite > 0) {
      c.hp -= bite * dt;
      c.biteFx -= dt;
      if (c.biteFx <= 0) {
        c.biteFx = 1;
        c.flash = 0.15;
      }
    }
    const R = g.r + c.r - 3;
    const tx = g.x + Math.cos(c.latchA) * R;
    const ty = g.y + Math.sin(c.latchA) * R;
    this.moveTo(c, tx, ty, dt, false, 1.4);
    // keep the clinging angle in step with where separation pushes the cell
    c.latchA = Math.atan2(c.y - g.y, c.x - g.x);
  }

  private tryNetosis(c: Cell): boolean {
    const R = CT.neutrophil.net.radius;
    let n = 0;
    for (const g of this.germs) {
      if (g.dead || (g.heldBy && g.heldBy !== c.id)) continue;
      const dx = g.x - c.x;
      const dy = g.y - c.y;
      // something huge (hyphae, a worm) counts as a crowd on its own
      if (dx * dx + dy * dy <= (R + (GERMS[g.type].big ? g.r : 0)) ** 2) n += GERMS[g.type].big ? 3 : 1;
    }
    const lifeLeft = c.life - c.age;
    const trigger = n >= 8 || (n >= 3 && c.hp < c.maxHp * 0.3) || (n >= 2 && lifeLeft < 2);
    if (!trigger) return false;
    return this.netosis(c);
  }

  private netosis(c: Cell): boolean {
    const R = CT.neutrophil.net.radius;
    this.nets.push({ id: this.nextId++, x: c.x, y: c.y, r: R, age: 0, life: CT.neutrophil.net.duration, seed: this.rng.range(0, 1000) });
    this.stats.netosis++;
    this.addInflam(INFLAM.netosis, c.x, c.y);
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
      if (dx * dx + dy * dy <= (GERMS[g.type].big ? (n.r + g.r * 0.6) ** 2 : r2)) g.trapT = 0.12;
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
        if (o.type !== 'bcell' && o.type !== 'macrophage' && o.type !== 'neutrophil' && o.type !== 'killerT' && o.type !== 'eosinophil') continue;
        if ((o.x - c.ax) ** 2 + (o.y - c.ay) ** 2 <= post * post) team.push(o);
      }
      const weight = (o: Cell) => (o.type === 'bcell' ? 3 : o.type === 'killerT' ? 2.5 : o.type === 'macrophage' || o.type === 'eosinophil' ? 1.5 : 1);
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

  /**
   * Killer T cells and NK cells: hunt your own cells that have gone bad, cling on and make
   * them self-destruct, then move on to the next. Killer T cells need the antigen on the
   * cell's ID badges; NK cells go for cells whose badges are missing.
   */
  private killer(c: Cell, dt: number) {
    const def = CELLS[c.type];
    const speed = def.speed * (c.type === 'killerT' && c.level >= 3 ? 1.25 : 1);
    c.retargetT -= dt;
    const search = c.retargetT <= 0;
    if (search) c.retargetT = 0.3;
    let tg = c.latch ? this.germById.get(c.latch) : c.target ? this.germById.get(c.target) : undefined;
    if (tg && (tg.dead || !this.canAffect(c, tg))) tg = undefined;
    if (!tg) c.latch = 0;
    if (!c.latch && (search || !tg)) {
      const nt = this.findKillerTarget(c, speed);
      if (nt) tg = nt;
    }
    c.target = tg ? tg.id : 0;
    if (!tg) {
      this.tire(c, false, dt);
      this.waitAtPost(c, dt, search, (g) => this.canAffect(c, g));
      return;
    }
    const reach = c.r + tg.r + 6;
    const d = Math.hypot(tg.x - c.x, tg.y - c.y);
    if (c.latch || d <= reach) {
      if (!c.latch) {
        c.latch = tg.id;
        c.latchA = Math.atan2(c.y - tg.y, c.x - tg.x);
        c.biteT = 0;
      }
      this.cling(c, tg, dt);
      let dps: number;
      if (c.type === 'killerT') dps = (CT.killerT.dps + CT.killerT.dpsPerAntigen * Math.max(1, this.killerSees(tg))) * c.buffKill;
      else dps = CT.nk.dps;
      if (c.level >= 2) dps *= 1.6;
      dps *= this.stamina(c);
      this.tire(c, true, dt);
      c.biteT -= dt;
      const flash = c.biteT <= 0;
      if (flash) c.biteT = 0.5;
      this.damageGerm(tg, dps * dt, flash, true);
      if (tg.dead) {
        c.latch = 0;
        c.target = 0;
        c.retargetT = 0;
      }
      return;
    }
    this.tire(c, false, dt);
    if (d < 45 || GERMS[tg.type].stationary) this.moveTo(c, tg.x, tg.y, dt, false, speed / def.speed);
    else {
      this.lead(c, tg, speed, aim);
      this.moveTo(c, aim.x, aim.y, dt, false, speed / def.speed);
    }
  }

  private findKillerTarget(c: Cell, speed: number): Germ | null {
    const def = CELLS[c.type];
    const sense = c.arrived ? def.aggro * 1.15 : def.aggro * 0.8;
    const zone = def.aggro + 90;
    const focus = this.focusId ? this.germById.get(this.focusId) : undefined;
    if (focus && !focus.dead && this.canAffect(c, focus) && Math.hypot(focus.x - c.x, focus.y - c.y) <= def.aggro * 1.6) return focus;
    let best: Germ | null = null;
    let bs = Infinity;
    for (const g of this.germs) {
      if (g.dead || g.heldBy || !this.canAffect(c, g)) continue;
      const d = Math.hypot(g.x - c.x, g.y - c.y);
      const da = Math.hypot(g.x - c.ax, g.y - c.ay);
      if (d > sense && da > (c.arrived ? zone : 190) && d > def.aggro * 2.2) continue;
      if (d > sense && da > (c.arrived ? zone : 190)) {
        // a mover that slipped past: chase only if it can be caught in time
        if (GERMS[g.type].stationary) continue;
        const left = (this.vessel.paths[g.path].endS - g.s) / Math.max(5, g.speed);
        if (d / Math.max(10, speed - g.speed * 0.8) >= Math.min(left - 0.5, 5)) continue;
      }
      let score = d - this.progress(g) * 120;
      // an infected cell about to burst is the most urgent
      if (g.type === 'infected' || g.type === 'hidden') score -= g.count * 40;
      const others = (this.targetCount.get(g.id) ?? 0) - (c.target === g.id ? 1 : 0);
      if (others > 0) score += 90 * others;
      if (g.id === c.target) score -= 25;
      if (score < bs) {
        bs = score;
        best = g;
      }
    }
    return best;
  }

  /**
   * Eosinophils: go for worms, cling on and empty their granules onto them. Each burst also
   * hurts other germs close by. With no worm around, they burst on thick crowds of germs.
   */
  private eosinophil(c: Cell, dt: number) {
    const T = CT.eosinophil;
    c.retargetT -= dt;
    const search = c.retargetT <= 0;
    if (search) c.retargetT = 0.3;
    c.actT -= dt * c.buffEo;
    let tg = c.latch ? this.germById.get(c.latch) : c.target ? this.germById.get(c.target) : undefined;
    if (tg && tg.dead) tg = undefined;
    if (!tg) c.latch = 0;
    if (!c.latch && (search || !tg)) {
      const nt = this.findEoTarget(c);
      tg = nt ?? undefined;
    }
    c.target = tg ? tg.id : 0;
    const R = T.range * (c.level >= 3 ? 1.4 : 1);
    if (tg) {
      const d = Math.hypot(tg.x - c.x, tg.y - c.y);
      if (c.latch || d <= c.r + tg.r + 8) {
        if (!c.latch) {
          c.latch = tg.id;
          c.latchA = Math.atan2(c.y - tg.y, c.x - tg.x);
        }
        this.cling(c, tg, dt);
        if (c.actT <= 0) this.degranulate(c, R);
        return;
      }
      if (d < 45) this.moveTo(c, tg.x, tg.y, dt, false);
      else {
        this.lead(c, tg, CELLS.eosinophil.speed, aim);
        this.moveTo(c, aim.x, aim.y, dt, false);
      }
      return;
    }
    // no worm: burst on a thick crowd of germs
    if (c.actT <= 0) {
      let n = 0;
      for (const g of this.germs) {
        if (g.dead || g.heldBy || GERMS[g.type].host) continue;
        if ((g.x - c.x) ** 2 + (g.y - c.y) ** 2 <= (R * 0.85) ** 2) n++;
      }
      if (n >= 4) this.degranulate(c, R);
      else c.actT = 0.25;
    }
    this.waitAtPost(c, dt, search, (g) => !GERMS[g.type].host);
  }

  private findEoTarget(c: Cell): Germ | null {
    const def = CELLS.eosinophil;
    const sense = c.arrived ? def.aggro * 1.2 : def.aggro;
    let best: Germ | null = null;
    let bs = Infinity;
    for (const g of this.germs) {
      if (g.dead || !this.canAffect(c, g)) continue;
      const d = Math.hypot(g.x - c.x, g.y - c.y);
      const da = Math.hypot(g.x - c.ax, g.y - c.ay);
      if (d > sense && da > def.aggro + 120 && d > def.aggro * 2.4) continue;
      let score = d - this.progress(g) * 160;
      const others = (this.targetCount.get(g.id) ?? 0) - (c.target === g.id ? 1 : 0);
      if (others > 1) score += 60 * (others - 1);
      if (score < bs) {
        bs = score;
        best = g;
      }
    }
    return best;
  }

  private degranulate(c: Cell, R: number) {
    const T = CT.eosinophil;
    c.actT = T.interval;
    c.charges--;
    const strong = c.level >= 3 ? 1.3 : 1;
    for (const g of this.germs) {
      if (g.dead || g.heldBy) continue;
      if ((g.x - c.x) ** 2 + (g.y - c.y) ** 2 > (R + g.r) ** 2) continue;
      const def = GERMS[g.type];
      if (def.host && g.type !== 'iRBC') continue;
      const worm = def.kind === 'parasite' && def.big;
      const dmg = (worm ? T.damage * (g.opsonized > 0 ? T.opsoBonus : 1) : T.splash) * strong * this.hpMul;
      this.damageGerm(g, dmg);
    }
    this.addInflam(INFLAM.eosinophil, c.x, c.y);
    this.emit({ k: 'degranulate', x: c.x, y: c.y, r: R });
    // an emptied eosinophil has nothing left to give: it fades away shortly after
    if (c.charges <= 0) c.life = Math.min(c.life, c.age + 2);
  }

  /**
   * Regulatory T cells hold one spot instead of hopping from one mast cell to the next.
   * Sent to a chemokine signal (or a selected germ), a regulatory T cell keeps a fixed offset
   * from that spot for the rest of its life (see tregPost). Sent with no signal, it chooses a
   * spot itself (tregAutoSpot) and only moves on when somewhere else clearly needs it more.
   */
  private treg(c: Cell, dt: number) {
    if (c.autoPost) {
      c.actT -= dt;
      if (c.actT <= 0) {
        c.actT = 2;
        // Hysteresis: stay unless another spot has clearly more trouble than this one, so
        // it doesn't shuttle between two mast cells of about the same worth.
        const here = this.tregTrouble(c.ax, c.ay, c);
        const spot = this.tregAutoSpot(c);
        if (spot && spot.w >= here * 1.5 + 2 && Math.hypot(spot.x - c.ax, spot.y - c.ay) > 120) {
          this.tregPost(spot.x, spot.y, tmp);
          c.ax = tmp.x;
          c.ay = tmp.y;
          c.arrived = false;
        }
      }
    }
    this.moveTo(c, c.ax, c.ay, dt, true);
  }

  /**
   * Where a regulatory T cell sits for a signal at (x, y): a fixed offset of TREG_UPSTREAM
   * upstream (towards where germs come from) and halfway in towards the middle of the vessel.
   * Its glow then still covers the spot the player chose (a mast cell by the wall, say) while
   * reaching further up the vessel, where allergens and rogue T cells arrive from, and it
   * doesn't sit on top of the mast cell being pushed about.
   */
  tregPost(x: number, y: number, out: { x: number; y: number }) {
    const pr = this.vessel.project(x, y);
    const path = this.vessel.paths[pr.path];
    // The offset is chosen once, here. Upstream and in towards the middle is the default;
    // the other candidates (level with the signal, or downstream) win only when their glow
    // would calm more trouble, such as a second mast cell just beyond the default's reach.
    let best = -Infinity;
    let bx = x;
    let by = y;
    for (const ds of [-TREG_UPSTREAM, 0, TREG_UPSTREAM]) {
      const s = clamp(pr.s + ds, 0, path.endS);
      const hw = path.hw[this.vessel.index(pr.path, s)];
      const lim = Math.max(0, hw - CELLS.treg.radius - 12);
      this.vessel.point(pr.path, s, clamp(pr.d * 0.5, -lim, lim), tmp);
      const score = this.tregTrouble(tmp.x, tmp.y, null) + (ds < 0 ? 0.5 : ds === 0 ? 0.25 : 0);
      if (score > best) {
        best = score;
        bx = tmp.x;
        by = tmp.y;
      }
    }
    out.x = bx;
    out.y = by;
  }

  /** What a regulatory T cell's glow is worth at (x, y): sensitised mast cells, rogue T cells and inflaming cells it would calm. */
  private tregTrouble(x: number, y: number, self: Cell | null): number {
    const R = CT.treg.range * 0.8;
    let w = 0;
    for (const o of this.cells) {
      if (o.dead || o === self) continue;
      let k = 0;
      if (o.resident && o.type === 'mast') k = 3;
      else if (o.type === 'neutrophil' || o.type === 'mast' || o.type === 'eosinophil') k = this.inflamOn ? 0.4 : 0;
      if (k && (o.x - x) ** 2 + (o.y - y) ** 2 <= R * R && !this.coveredByTreg(o.x, o.y, self)) w += k;
    }
    for (const g of this.germs) {
      if (g.dead) continue;
      const k = g.type === 'autoT' ? 2.5 : g.type === 'pollen' ? 0.5 : 0;
      if (k && (g.x - x) ** 2 + (g.y - y) ** 2 <= R * R && !this.coveredByTreg(g.x, g.y, self)) w += k;
    }
    return w;
  }

  private coveredByTreg(x: number, y: number, self: Cell | null): boolean {
    for (const t of this.cells) {
      if (t === self || t.dead || t.type !== 'treg') continue;
      const R = this.tregRadius(t) * 0.8;
      if ((t.ax - x) ** 2 + (t.ay - y) ** 2 <= R * R) return true;
    }
    return false;
  }

  /**
   * The spot a regulatory T cell sent with no signal chooses: the trouble spot (a sensitised
   * mast cell, a rogue T cell, an allergen or an inflaming cell) whose surroundings hold the
   * most trouble that no other regulatory T cell already covers; on a tie, the one nearer the
   * organ. With nothing to calm yet, it waits three quarters of the way down the main vessel,
   * where everything heading for the organ has to pass.
   */
  tregAutoSpot(self: Cell | null): { x: number; y: number; w: number } | null {
    let best: { x: number; y: number; w: number } | null = null;
    let bs = 0;
    const consider = (x: number, y: number) => {
      const w = this.tregTrouble(x, y, self);
      if (w <= 0) return;
      const pr = this.vessel.project(x, y);
      const score = w + (pr.s / this.vessel.paths[pr.path].endS) * 0.5;
      if (score > bs) {
        bs = score;
        best = { x, y, w };
      }
    };
    for (const o of this.cells) if (!o.dead && o !== self && (o.resident || o.type === 'neutrophil' || o.type === 'mast' || o.type === 'eosinophil')) consider(o.x, o.y);
    for (const g of this.germs) if (!g.dead && (g.type === 'autoT' || g.type === 'pollen')) consider(g.x, g.y);
    if (best || self) return best;
    const g = this.vessel.paths[0];
    this.vessel.point(0, g.endS * 0.75, 0, tmp);
    return { x: tmp.x, y: tmp.y, w: 0 };
  }

  /** A mast cell living in the tissue, armed with IgE against pollen: it reacts every time pollen comes near, unless calmed. */
  private residentMast(c: Cell, dt: number) {
    c.actT -= dt;
    if (c.actT > 0) return;
    const R = CT.mast.range;
    let trigger = false;
    for (const g of this.germs) {
      if (g.dead || g.heldBy || GERMS[g.type].kind !== 'allergen') continue;
      if ((g.x - c.x) ** 2 + (g.y - c.y) ** 2 <= R * R) {
        trigger = true;
        break;
      }
    }
    if (!trigger || c.calm) {
      c.actT = 0.25;
      return;
    }
    c.actT = 4;
    for (const g of this.germs) {
      if (g.dead) continue;
      if ((g.x - c.x) ** 2 + (g.y - c.y) ** 2 <= R * R) {
        g.slowT = 3;
        g.slowF = Math.min(g.slowF, 0.6);
      }
    }
    this.addInflam(INFLAM.residentMast);
    this.emit({ k: 'allergy', x: c.x, y: c.y, r: R });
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
      this.addInflam(INFLAM.mastBurst, c.x, c.y);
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
        const ag = this.agOf(tg);
        if (ag && Math.hypot(tg.x - c.x, tg.y - c.y) <= reach && this.antigen[ag] + this.pending[ag] < MAX_ANTIGEN) {
          c.state = 'sample';
          c.stateT = T.sampleTime;
          c.antigen = ag;
          c.carryAmount = (c.level >= 2 ? 2 : 1) + (this.recall(ag) ? 1 : 0);
          this.pending[ag] += c.carryAmount;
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
   * How much a dendritic cell wants a germ's antigen: lower is better. Germs that really need
   * an adaptive response (capsules, toxins, viruses, worms...) come before plain bacteria,
   * yeast and spores, whose antigen barely helps. Within each group, antigens nobody has
   * brought in yet (and no dendritic cell is already carrying) come first, then antigens with
   * fewer levels. Distance and other dendritic cells heading for the same germ break ties.
   */
  dcPriority(a: GermType): number {
    const have = this.antigen[a] + this.pending[a];
    return have * 1000 + (adaptiveMatters(a) ? 0 : 2500);
  }

  /**
   * The antigen a dendritic cell goes for when it is sent. A selected germ is the player's
   * explicit choice. Otherwise, among the germs near the chemokine signal, it picks the type
   * with the highest priority (see dcPriority), so a signal next to bacteria whose antigen is
   * already known still sends it for the worm beside them that has none.
   */
  chooseDcType(signal: { x: number; y: number } | null): GermType | null {
    const need = (t: GermType) => this.antigen[t] + this.pending[t] < MAX_ANTIGEN;
    const focus = this.focusId ? this.germById.get(this.focusId) : undefined;
    const fa = focus ? this.agOf(focus) : null;
    if (fa && need(fa)) return fa;
    if (signal) {
      let best: GermType | null = null;
      let bs = Infinity;
      for (const g of this.germs) {
        const a = this.agOf(g);
        if (g.dead || !a || !need(a)) continue;
        const d = Math.hypot(g.x - signal.x, g.y - signal.y);
        if (d > 240) continue;
        const score = this.dcPriority(a) + d;
        if (score < bs) {
          bs = score;
          best = a;
        }
      }
      if (best) return best;
    }
    // no hint from the player: pick the highest-priority type on the field, then the most numerous
    let bt: GermType | null = null;
    let bh = Infinity;
    for (const t of this.antigens) {
      if (!need(t)) continue;
      let count = 0;
      for (const g of this.germs) if (!g.dead && this.agOf(g) === t) count++;
      const h = this.dcPriority(t) + (count ? 0 : 5000) - Math.min(count, 50);
      if (h < bh) {
        bh = h;
        bt = t;
      }
    }
    return bt;
  }

  private findDcTarget(c: Cell): Germ | null {
    const useful = (g: Germ) => {
      if (g.dead) return false;
      const a = this.agOf(g);
      return !!a && this.antigen[a] + this.pending[a] < MAX_ANTIGEN;
    };
    const focus = this.focusId ? this.germById.get(this.focusId) : undefined;
    if (focus && useful(focus) && Math.hypot(focus.x - c.x, focus.y - c.y) <= CELLS.dendritic.aggro * 1.5) return focus;
    // On the way to its post it looks around the post; once there, around itself.
    const ox = c.arrived ? c.x : c.ax;
    const oy = c.arrived ? c.y : c.ay;
    const reach = c.arrived ? CELLS.dendritic.aggro : 190;
    let best: Germ | null = null;
    let bs = Infinity;
    for (const g of this.germs) {
      if (!useful(g)) continue;
      const a = this.agOf(g)!;
      const d = Math.hypot(g.x - ox, g.y - oy);
      if (d > reach) continue;
      let score = this.dcPriority(a) + d;
      // keep to the antigen it set out for when nothing better is in reach
      if (a === c.antigen) score -= 120;
      // don't send two dendritic cells to the same germ
      for (const o of this.cells) if (o !== c && o.type === 'dendritic' && !o.dead && o.target === g.id) score += 150;
      if (score < bs) {
        bs = score;
        best = g;
      }
    }
    // what it is seeking now (shown under the cell)
    if (best) c.antigen = this.agOf(best);
    else if (c.antigen && !this.germs.some((g) => !g.dead && this.agOf(g) === c.antigen)) {
      // its germ type has left the field: switch to another type it can help with
      const other = this.chooseDcType(null);
      if (other) c.antigen = other;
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
          if (g.dead || g.heldBy || this.abMatch(c.antigen!, g) <= 0) continue;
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
        if (g.dead || g.heldBy || chosen.includes(g)) continue;
        const m = this.abMatch(c.antigen!, g);
        if (m <= 0) continue;
        const d = Math.hypot(g.x - c.x, g.y - c.y);
        if (d > R) continue;
        let score = -(g.s / endS) * 200 + d * 0.3 + (1 - m) * 150;
        if (g.opsonized > 2) score += 260;
        // stop viruses and parasites before they get into a cell
        if (g.settleAt >= 0 && g.neutralized <= 0) score -= 80 * clamp(1 - (g.settleAt - g.s) / 300, 0, 1);
        if (g.type === 'merozoite' && g.neutralized <= 0) score -= 60;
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
      ag: c.antigen!,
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
          if (o.dead || o.heldBy || this.abMatch(a.ag, o) <= 0) continue;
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
        // a strain that only partly matches is coated more thinly
        const m = this.abMatch(a.ag, g) || 0.5;
        g.opsonized = Math.max(g.opsonized, CT.bcell.opsonize * m);
        // antibodies switch off toxins and stop viruses and parasites getting into cells
        const kind = GERMS[g.type].kind;
        if (GERMS[g.type].toxin || kind === 'virus' || g.type === 'merozoite') g.neutralized = Math.max(g.neutralized, CT.bcell.neutralize * m);
        this.tags[a.ag]++;
        if (!this.star[a.ag] && this.tags[a.ag] >= MEMORY_TAGS) {
          this.star[a.ag] = true;
          this.emit({ k: 'memory', germ: a.ag });
        }
        this.damageGerm(g, a.dmg * m);
      }
    }
  }

  killCell(c: Cell, cause: CellDeathCause) {
    if (c.dead) return;
    c.dead = true;
    c.latch = 0;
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
