export type CellType = 'neutrophil' | 'macrophage' | 'mast' | 'dendritic' | 'bcell' | 'helperT';
export type GermType = 'bacteria' | 'encapsulated' | 'toxin';
export type OrganId = 'heart' | 'bladder' | 'kidney' | 'lungs' | 'intestines' | 'brain';
export type DifficultyId = 'booster' | 'fever' | 'storm';

export interface UpgradeDef {
  cost: number;
  /** Short name of the upgraded form, e.g. "Plasma cell". */
  label: string;
  /** What the upgrade does, one line. */
  effect: string;
}

export interface StatLine {
  label: string;
  value: string;
}

export interface CellDef {
  type: CellType;
  name: string;
  color: string;
  /** One-line description shown on cards and in the guide. */
  short: string;
  /** What the cell really does in the body. */
  body: string;
  /** How to use it in the game. */
  tip: string;
  cost: number;
  recharge: number;
  hp: number;
  lifetime: number;
  speed: number;
  radius: number;
  /** How far it looks for targets. */
  aggro: number;
  /** Reach of its attack or effect. */
  range: number;
  upgrades: UpgradeDef[];
  strong: GermType[];
  weak: GermType[];
  /** "any": needs at least one antigen presented. "chosen": needs antigen for the germ it targets. */
  needsAntigen?: 'any' | 'chosen';
  stats: StatLine[];
}

export interface ToxinDef {
  radius: number;
  damage: number;
  interval: number;
}

export interface GermDef {
  type: GermType;
  name: string;
  color: string;
  short: string;
  body: string;
  example: string;
  hp: number;
  speed: number;
  speedSd: number;
  radius: number;
  organDamage: number;
  /** Damage per second dealt to the phagocyte holding it. */
  resist: number;
  divideTime?: number;
  /** Slippery capsule: hard to grab unless coated with antibodies. */
  capsule?: boolean;
  toxin?: ToxinDef;
  stats: StatLine[];
}

export interface PathDef {
  /** Control points from the entry (right) towards the organ (left). */
  pts: [number, number][];
  /** Half-width of the vessel at each control point (or one value for all). */
  hw: number | number[];
  /** For branches: join this path into another path at one of its control points. */
  join?: { path: number; at: number };
}

export interface GroupDef {
  germ: GermType;
  count: number;
  interval: number;
  /** Seconds after the wave starts. */
  at?: number;
  path?: number;
}

export interface WaveDef {
  groups: GroupDef[];
  /** Seconds to wait after this wave finishes spawning before the next one starts. */
  gap: number;
  big?: boolean;
}

export interface LevelDef {
  id: string;
  world: number;
  num: number;
  name: string;
  organ: OrganId;
  organName: string;
  intro: string;
  fact: string;
  roster: CellType[];
  newCells: CellType[];
  germs: GermType[];
  paths: PathDef[];
  startAtp: number;
  income: number;
  firstDelay: number;
  waves: WaveDef[];
  /** Balance multiplier on germ numbers (tuned by simulation). */
  pressure: number;
  /** Balance multiplier on germ HP (tuned by simulation). */
  toughness: number;
  /** Extra per-difficulty intensity found by the tuner (Booster Shot and Cytokine Storm). */
  diffScale?: Partial<Record<DifficultyId, number>>;
}

export interface DifficultyDef {
  id: DifficultyId;
  name: string;
  blurb: string;
  color: string;
  hp: number;
  count: number;
  speed: number;
  income: number;
  startAtp: number;
  organ: number;
  recharge: number;
  /** Whether immunological memory carried from earlier levels gives its full bonus. */
  fullMemory: boolean;
}

export interface WorldDef {
  num: number;
  name: string;
  blurb: string;
  color: string;
  glow: string;
  levels: string[];
  ready: boolean;
}
