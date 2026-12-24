export type CellType =
  | 'neutrophil'
  | 'macrophage'
  | 'mast'
  | 'dendritic'
  | 'bcell'
  | 'helperT'
  | 'killerT'
  | 'nk'
  | 'eosinophil'
  | 'treg';
export type GermType =
  | 'bacteria'
  | 'encapsulated'
  | 'toxin'
  | 'virus'
  | 'infected'
  | 'flu'
  | 'fluDrift'
  | 'herpes'
  | 'hidden'
  | 'hiv'
  | 'yeast'
  | 'spore'
  | 'hyphae'
  | 'fluke'
  | 'merozoite'
  | 'iRBC'
  | 'pollen'
  | 'autoT'
  | 'tumor'
  | 'stealthTumor';
export type OrganId =
  | 'heart'
  | 'bladder'
  | 'kidney'
  | 'lungs'
  | 'intestines'
  | 'brain'
  | 'airway'
  | 'liver'
  | 'spleen'
  | 'nerve'
  | 'pancreas'
  | 'lymphNode';

/** Broad family of a threat, used for grouping in the guide and for some rules. */
export type GermKind = 'bacterium' | 'virus' | 'host' | 'fungus' | 'parasite' | 'allergen';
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
  /**
   * "any": needs at least one antigen presented. "chosen": needs antigen for the germ it targets.
   * "mhc": needs the antigen of something that hides inside your own cells (a virus or a tumour).
   */
  needsAntigen?: 'any' | 'chosen' | 'mhc';
  stats: StatLine[];
}

export interface ToxinDef {
  radius: number;
  damage: number;
  interval: number;
}

export interface GermDef {
  type: GermType;
  kind: GermKind;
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
  /** One of your own body's cells (infected, cancerous or rogue): phagocytes leave it alone. */
  host?: boolean;
  /** Shows MHC-I "ID badges" on its surface, so killer T cells can check it for antigens. */
  mhc?: boolean;
  /** Stuck to the vessel wall instead of drifting with the blood. */
  stationary?: boolean;
  /** Far too big for any cell to swallow. */
  big?: boolean;
  /**
   * The antigen it carries: its own type by default, null for none, or "src" for a host cell
   * whose antigen is the virus inside it.
   */
  antigen?: GermType | null | 'src';
  /** Phagocytes that can swallow it (default: neutrophils and macrophages, unless it is a host cell). */
  eatenBy?: CellType[];
  /** Whether antibodies can bind it (default: yes, unless it is a host cell). */
  antibodies?: boolean;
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
  /** For infected cells: the virus inside (sets their antigen and what they release). */
  src?: GermType;
  /** For germs stuck to the wall: where along the path they appear (fractions of its length). */
  zone?: [number, number];
}

/** A cell that lives in the tissue from the start of a level (not sent by the player). */
export interface ResidentDef {
  type: 'mast' | 'helperT';
  /** Fraction of the path's length. */
  at: number;
  /** -1 or 1: which wall it sits by. */
  side: number;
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
  /** Cells already in place when the level starts (sensitised mast cells, resident helper T cells). */
  residents?: ResidentDef[];
  /** Inflammation meter: over-reacting damages the organ (levels with regulatory T cells). */
  inflammation?: boolean;
  /** Inflammation added per second by each germ in the blood (sepsis). */
  burden?: number;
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
  /** The name in everyday words. */
  plain: string;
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
