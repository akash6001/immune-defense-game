import type { CellDef, CellType, DifficultyDef, DifficultyId, GermDef, GermType } from '../core/types';

/**
 * Gameplay numbers for each cell. Kept apart from the descriptive text so the
 * balance tooling can tweak them in one place.
 */
export const CELL_TUNING = {
  neutrophil: {
    cost: 50, recharge: 4.5, hp: 40, lifetime: 40, speed: 100, radius: 15, aggro: 175, range: 6,
    dps: 15, capacity: 1, grabInterval: 0.55,
    net: { radius: 80, duration: 7, dps: 2.5, slow: 0.25 },
  },
  macrophage: {
    cost: 100, recharge: 12, hp: 150, lifetime: 110, speed: 66, radius: 24, aggro: 165, range: 6,
    dps: 9, capacity: 2, grabInterval: 0.55,
  },
  mast: {
    cost: 65, recharge: 20, hp: 80, lifetime: 70, speed: 82, radius: 17, aggro: 150, range: 150,
    cooldown: 7, slow: 0.45, slowTime: 4.5, recruits: 2, granules: 3,
  },
  dendritic: {
    cost: 60, recharge: 14, hp: 50, lifetime: 60, speed: 95, radius: 15, aggro: 300, range: 6,
    sampleTime: 1.0, migrateTime: 3.0,
  },
  bcell: {
    cost: 110, recharge: 18, hp: 60, lifetime: 75, speed: 60, radius: 17, aggro: 330, range: 330,
    interval: 1.8, damage: 4, damagePerAntigen: 2, antibodySpeed: 400, opsonize: 10, neutralize: 12,
  },
  helperT: {
    cost: 50, recharge: 16, hp: 70, lifetime: 120, speed: 70, radius: 16, aggro: 280, range: 280,
    bBoost: 2, phagoBoost: 1.6, killBoost: 1.5, eoBoost: 1.4,
  },
  killerT: {
    cost: 110, recharge: 15, hp: 90, lifetime: 90, speed: 74, radius: 16, aggro: 280, range: 6,
    dps: 14, dpsPerAntigen: 6,
  },
  nk: {
    cost: 85, recharge: 12, hp: 70, lifetime: 70, speed: 86, radius: 15, aggro: 260, range: 6,
    dps: 24,
  },
  eosinophil: {
    cost: 80, recharge: 12, hp: 70, lifetime: 60, speed: 80, radius: 15, aggro: 280, range: 70,
    granules: 6, interval: 1.5, damage: 40, splash: 8, opsoBonus: 1.6,
  },
  treg: {
    cost: 70, recharge: 15, hp: 70, lifetime: 100, speed: 70, radius: 16, aggro: 230, range: 230,
    cool: 1.0, suppressDps: 5, suppressSlow: 0.35,
  },
} as const;

export const GERM_TUNING = {
  bacteria: { hp: 34, speed: 34, speedSd: 5, radius: 10, organDamage: 6, resist: 2, divideTime: 30 },
  encapsulated: { hp: 45, speed: 28, speedSd: 4, radius: 12, organDamage: 9, resist: 3, divideTime: 34, grabChance: 0.06, capsuleDigest: 0.5 },
  toxin: { hp: 38, speed: 30, speedSd: 5, radius: 11, organDamage: 9, resist: 2, leukocidin: 12, divideTime: 32, toxin: { radius: 70, damage: 5, interval: 4 }, organDrain: 0.035 },
  virus: { hp: 14, speed: 40, speedSd: 6, radius: 7, organDamage: 4, resist: 0, infectChance: 0.4, grabChance: 0.45 },
  flu: { hp: 16, speed: 42, speedSd: 6, radius: 8, organDamage: 5, resist: 0, infectChance: 0.45, grabChance: 0.45 },
  fluDrift: { hp: 16, speed: 42, speedSd: 6, radius: 8, organDamage: 5, resist: 0, infectChance: 0.45, grabChance: 0.45, cross: 0.5 },
  herpes: { hp: 15, speed: 36, speedSd: 5, radius: 8, organDamage: 5, resist: 0, infectChance: 0.4, grabChance: 0.45 },
  hiv: { hp: 18, speed: 34, speedSd: 5, radius: 8, organDamage: 6, resist: 0, grabChance: 0.45, homeRange: 240 },
  infected: { hp: 55, speed: 0, speedSd: 0, radius: 15, organDamage: 0, resist: 0, budEvery: 5.5, buds: 2, burst: 2 },
  hidden: { hp: 55, speed: 0, speedSd: 0, radius: 15, organDamage: 0, resist: 0, budEvery: 6, buds: 2, burst: 2 },
  yeast: { hp: 40, speed: 30, speedSd: 4, radius: 11, organDamage: 7, resist: 2, divideTime: 24, gens: 2 },
  spore: { hp: 10, speed: 32, speedSd: 5, radius: 6, organDamage: 3, resist: 0, germinateChance: 0.5 },
  hyphae: { hp: 150, speed: 0, speedSd: 0, radius: 22, organDamage: 0, resist: 0, grow: 2.5, maxGrow: 1.8, shedEvery: 10, organDrain: 0.06, netBonus: 3 },
  fluke: { hp: 360, speed: 16, speedSd: 2, radius: 24, organDamage: 18, resist: 0, latchDps: 2.5 },
  merozoite: { hp: 10, speed: 44, speedSd: 6, radius: 6, organDamage: 3, resist: 0, invade: [3, 6] },
  iRBC: { hp: 45, speed: 30, speedSd: 3, radius: 12, organDamage: 6, resist: 1, burstAfter: [16, 20], burst: 2 },
  pollen: { hp: 22, speed: 30, speedSd: 4, radius: 9, organDamage: 0, resist: 0, inflam: 8 },
  autoT: { hp: 60, speed: 26, speedSd: 3, radius: 14, organDamage: 9, resist: 3, inflam: 4 },
  tumor: { hp: 90, speed: 15, speedSd: 2, radius: 15, organDamage: 14, resist: 0, divideTime: 18 },
  stealthTumor: { hp: 90, speed: 15, speedSd: 2, radius: 15, organDamage: 14, resist: 0, divideTime: 18 },
} as const;

/** Damage multiplier for a phagocyte attacking something too big to swallow, from outside. */
export const LATCH: Partial<Record<GermType, Partial<Record<CellType, number>>>> = {
  hyphae: { neutrophil: 1, macrophage: 0.6 },
  fluke: { neutrophil: 0.25, macrophage: 0.25 },
};

/**
 * Target priority, in one place: for each cell type, which germs it goes for first.
 * Lower tiers come first. A cell only considers a higher tier when nothing in a lower tier
 * is within its reach, and a cell busy with a higher-tier target breaks off when something
 * in a lower tier comes within reach. Within a tier, the usual scoring decides (distance,
 * how close the germ is to the organ, whether another cell is already on it, and so on).
 * Germs not listed are tier 0.
 */
export const TARGET_PRIORITY: Partial<Record<CellType, Partial<Record<GermType, number>>>> = {
  // Macrophages only nibble worms (a quarter damage) and are slow on mould: swallowing the
  // small germs they kill outright comes first.
  macrophage: { hyphae: 1, fluke: 2 },
  // Neutrophils are made for mould (NETs hit hyphae hard) but only nibble worms.
  neutrophil: { fluke: 2 },
};

/** A cell's priority tier for a germ (0 comes first). */
export function targetTier(c: CellType, g: GermType): number {
  return TARGET_PRIORITY[c]?.[g] ?? 0;
}

/**
 * Exhaustion: killer T cells and NK cells tire while they are killing. A break brings them back,
 * unless they were pushed all the way: after that they only ever recover part of the way.
 */
export const EXHAUSTION = {
  /** Seconds of non-stop killing that take a fresh cell to exhausted. */
  work: { killerT: 16, nk: 16 } as Partial<Record<CellType, number>>,
  /** Seconds of rest that take an exhausted cell back to fresh. */
  rest: 25,
  /** A helper T cell's glow cuts how fast a killer T cell tires to this fraction. */
  helped: 0.5,
  /** Tiredness (0-1) below which a cell still works at full speed. */
  fresh: 0.3,
  /** Killing speed of an exhausted cell. */
  slowest: 0.35,
  /** A cell that has been exhausted once never recovers below this tiredness. */
  scar: 0.5,
  /** Tiredness at which a cell looks tired, and exhausted. */
  looksTired: 0.45,
  looksExhausted: 0.85,
};

/** Inflammation (0-100) added by each kind of event, on levels with the inflammation meter. */
export const INFLAM = {
  residentMast: 12,
  mastBurst: 5,
  neutrophil: 1,
  netosis: 4,
  eosinophil: 2,
  /** Per second, natural cooling. */
  decay: 0.8,
  /** Above this the organ takes damage... */
  threshold: 60,
  /** ...this much per second for every point above it. */
  damage: 0.035,
  /** Inside a regulatory T cell's glow, inflammation from immune reactions is cut to this fraction. */
  tregCut: 0.3,
};

const T = CELL_TUNING;
const G = GERM_TUNING;

const s = (n: number) => `${+n.toFixed(1)}s`;

const exhaustionStat = (t: CellType) =>
  `Starts to slow after about ${Math.round(EXHAUSTION.work[t]! * EXHAUSTION.fresh)}s of non-stop killing; after ${EXHAUSTION.work[t]}s it kills at ${Math.round(EXHAUSTION.slowest * 100)}% speed. Rest brings it back, but only halfway once it has been exhausted`;

export const CELLS: Record<CellType, CellDef> = {
  neutrophil: {
    type: 'neutrophil',
    name: 'Neutrophil',
    color: '#5fe3ea',
    short: 'Fast and cheap. Eats germs one at a time, but doesn’t live long.',
    body:
      'Neutrophils pour out of the bone marrow by the billion and race to any infection, where they swallow bacteria and destroy them. They only live for about a day. When overwhelmed, a neutrophil can burst open in a process called NETosis, throwing out a sticky web of DNA (a NET) that traps germs.',
    tip: 'Cheap and fast to recharge. Send them in steady streams. When swarmed or badly hurt, a neutrophil bursts into a NET that traps and damages nearby germs.',
    cost: T.neutrophil.cost, recharge: T.neutrophil.recharge, hp: T.neutrophil.hp, lifetime: T.neutrophil.lifetime,
    speed: T.neutrophil.speed, radius: T.neutrophil.radius, aggro: T.neutrophil.aggro, range: T.neutrophil.range,
    upgrades: [],
    strong: ['bacteria', 'yeast', 'hyphae'],
    weak: ['encapsulated', 'toxin', 'virus', 'fluke'],
    stats: [
      { label: 'Base HP', value: `${T.neutrophil.hp}` },
      { label: 'Lifetime', value: s(T.neutrophil.lifetime) },
      { label: 'Damage', value: `${T.neutrophil.dps} per second while engulfing` },
      { label: 'Holds', value: '1 germ at a time' },
      { label: 'Range', value: `Touch (hunts within ${T.neutrophil.aggro})` },
      { label: 'Special', value: `NETosis: web of radius ${T.neutrophil.net.radius} for ${s(T.neutrophil.net.duration)}` },
      { label: 'Cost', value: `${T.neutrophil.cost} ATP` },
      { label: 'Recharge', value: s(T.neutrophil.recharge) },
      { label: 'Upgrades', value: 'None' },
    ],
  },
  macrophage: {
    type: 'macrophage',
    name: 'Macrophage',
    color: '#62e59a',
    short: 'The “big eater”. Slow and tough, eats two germs at once and lives a long time.',
    body:
      'Macrophages ("big eaters") patrol tissues for months. They engulf germs, dead cells and debris, and digest them in acid-filled compartments. Signals from helper T cells "activate" them, making them far deadlier.',
    tip: 'Tough and long-lived. Holds two germs at once while digesting them, and swallows antibody-coated germs much faster.',
    cost: T.macrophage.cost, recharge: T.macrophage.recharge, hp: T.macrophage.hp, lifetime: T.macrophage.lifetime,
    speed: T.macrophage.speed, radius: T.macrophage.radius, aggro: T.macrophage.aggro, range: T.macrophage.range,
    upgrades: [
      { cost: 110, label: 'Hungry macrophage', effect: '+1 germ held, +40% digestion' },
      { cost: 150, label: 'Veteran macrophage', effect: '+1 germ held, +50% HP' },
    ],
    strong: ['bacteria', 'toxin', 'spore', 'iRBC', 'pollen'],
    weak: ['encapsulated', 'fluke'],
    stats: [
      { label: 'Base HP', value: `${T.macrophage.hp}` },
      { label: 'Lifetime', value: s(T.macrophage.lifetime) },
      { label: 'Damage', value: `${T.macrophage.dps} per second for each germ held` },
      { label: 'Holds', value: `${T.macrophage.capacity} germs (up to 4 when upgraded)` },
      { label: 'Range', value: `Touch (hunts within ${T.macrophage.aggro})` },
      { label: 'Cost', value: `${T.macrophage.cost} ATP` },
      { label: 'Recharge', value: s(T.macrophage.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
  mast: {
    type: 'mast',
    name: 'Mast cell',
    color: '#f5a84a',
    short: 'Doesn’t eat germs. Bursts with histamine, which slows every germ around it.',
    body:
      'Mast cells sit beside blood vessels, full of granules of histamine. When they sense danger they release it all at once (degranulation), which widens vessels, slows blood flow and calls more white blood cells in. The same reaction causes the swelling and itching of allergies.',
    tip: 'Place it where germs will crowd. It holds three histamine bursts: each one slows every germ nearby, and the first also calls in two free neutrophils. Once there, it edges towards the thickest crowd nearby.',
    cost: T.mast.cost, recharge: T.mast.recharge, hp: T.mast.hp, lifetime: T.mast.lifetime,
    speed: T.mast.speed, radius: T.mast.radius, aggro: T.mast.aggro, range: T.mast.range,
    upgrades: [
      { cost: 80, label: 'Primed mast cell', effect: '+1 burst, +25% burst radius, stronger slow' },
      { cost: 110, label: 'Alarm mast cell', effect: 'Every burst calls in a neutrophil, not just the first' },
    ],
    strong: ['bacteria', 'encapsulated', 'spore'],
    weak: ['toxin', 'pollen'],
    stats: [
      { label: 'Base HP', value: `${T.mast.hp}` },
      { label: 'Lifetime', value: s(T.mast.lifetime) },
      { label: 'Damage', value: 'None' },
      { label: 'Fire rate', value: `${T.mast.granules} histamine bursts, ${s(T.mast.cooldown)} apart` },
      { label: 'Range', value: `${T.mast.range}` },
      { label: 'Effect', value: `Slows germs by ${Math.round((1 - T.mast.slow) * 100)}% for ${s(T.mast.slowTime)}; the first burst calls two neutrophils` },
      { label: 'Cost', value: `${T.mast.cost} ATP` },
      { label: 'Recharge', value: s(T.mast.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
  dendritic: {
    type: 'dendritic',
    name: 'Dendritic cell',
    color: '#ffd65c',
    short: 'A scout. Brings back a sample of a germ (an antigen), which B cells and killer T cells need.',
    body:
      'Dendritic cells sample everything around them with long arms. When they catch a germ, they carry its antigens to a lymph node and present them to T and B cells. This is the bridge between the fast innate response and the targeted adaptive response.',
    tip: 'Send one towards a germ type you need antigens for. It touches a germ, then leaves to present the antigen, unlocking and strengthening B cells against that germ. Hidden once every antigen is maxed.',
    cost: T.dendritic.cost, recharge: T.dendritic.recharge, hp: T.dendritic.hp, lifetime: T.dendritic.lifetime,
    speed: T.dendritic.speed, radius: T.dendritic.radius, aggro: T.dendritic.aggro, range: T.dendritic.range,
    upgrades: [{ cost: 60, label: 'Mature dendritic cell', effect: 'Presents 2 antigen levels per trip, moves faster' }],
    strong: ['encapsulated', 'toxin', 'virus', 'tumor'],
    weak: [],
    stats: [
      { label: 'Base HP', value: `${T.dendritic.hp}` },
      { label: 'Lifetime', value: s(T.dendritic.lifetime) },
      { label: 'Damage', value: 'None' },
      { label: 'Sampling', value: `${s(T.dendritic.sampleTime)} touching a germ, then ${s(T.dendritic.migrateTime)} to present it` },
      { label: 'Range', value: `Touch (searches within ${T.dendritic.aggro})` },
      { label: 'Effect', value: '+1 antigen level for that germ (max 3)' },
      { label: 'Cost', value: `${T.dendritic.cost} ATP` },
      { label: 'Recharge', value: s(T.dendritic.recharge) },
      { label: 'Upgrades', value: '1 level' },
    ],
  },
  bcell: {
    type: 'bcell',
    name: 'B cell',
    color: '#b18cff',
    short: 'Fires antibodies that stick to one kind of germ and make it easy to eat. Needs a sample first.',
    body:
      'Each B cell recognises one antigen. Once a dendritic cell has presented that antigen and helper T cells give the go-ahead, B cells turn into plasma cells that release thousands of antibodies a second. Antibodies coat germs so phagocytes can grab them (opsonisation), block toxins (neutralisation) and clump germs together.',
    tip: 'Needs an antigen first. Pick which germ it targets when you send it. Its antibodies tag germs from long range so neutrophils and macrophages can swallow even slippery, capsule-coated bacteria, and they switch off toxins.',
    cost: T.bcell.cost, recharge: T.bcell.recharge, hp: T.bcell.hp, lifetime: T.bcell.lifetime,
    speed: T.bcell.speed, radius: T.bcell.radius, aggro: T.bcell.aggro, range: T.bcell.range,
    upgrades: [
      { cost: 110, label: 'Plasma cell', effect: '+70% antibody production' },
      { cost: 150, label: 'Plasma cell, class-switched', effect: 'Fires 2 antibodies per volley' },
    ],
    strong: ['encapsulated', 'toxin', 'virus', 'merozoite'],
    weak: ['infected', 'hidden'],
    needsAntigen: 'chosen',
    stats: [
      { label: 'Base HP', value: `${T.bcell.hp}` },
      { label: 'Lifetime', value: s(T.bcell.lifetime) },
      { label: 'Damage', value: `${T.bcell.damage + T.bcell.damagePerAntigen}–${T.bcell.damage + 3 * T.bcell.damagePerAntigen} per antibody (rises with antigen level)` },
      { label: 'Fire rate', value: `1 antibody every ${s(T.bcell.interval)} at antigen level 1, faster with more` },
      { label: 'Range', value: `${T.bcell.range}` },
      { label: 'Effect', value: `Coats germs for ${s(T.bcell.opsonize)}; neutralises toxins` },
      { label: 'Cost', value: `${T.bcell.cost} ATP` },
      { label: 'Recharge', value: s(T.bcell.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
  helperT: {
    type: 'helperT',
    name: 'Helper T cell',
    color: '#7fa8ff',
    short: 'A booster. B cells and germ-eating cells near it work faster.',
    body:
      'Helper T cells (CD4+ T cells) are activated by dendritic cells that show them an antigen. They then release cytokines, chemical messages that help B cells make more and better antibodies and "activate" macrophages and neutrophils to kill harder.',
    tip: 'Needs at least one antigen. Place it near your B cells and phagocytes: everything inside its glow fights harder, and so do killer T cells and eosinophils. It does not attack.',
    cost: T.helperT.cost, recharge: T.helperT.recharge, hp: T.helperT.hp, lifetime: T.helperT.lifetime,
    speed: T.helperT.speed, radius: T.helperT.radius, aggro: T.helperT.aggro, range: T.helperT.range,
    upgrades: [
      { cost: 80, label: 'Effector helper T', effect: '+30% signal radius' },
      { cost: 110, label: 'Th1/Th2 helper T', effect: 'Stronger signals: B cells fire 2.5× as fast and phagocytes digest twice as fast' },
    ],
    strong: [],
    weak: ['toxin', 'hiv'],
    needsAntigen: 'any',
    stats: [
      { label: 'Base HP', value: `${T.helperT.hp}` },
      { label: 'Lifetime', value: s(T.helperT.lifetime) },
      { label: 'Damage', value: 'None (support)' },
      { label: 'Range', value: `${T.helperT.range} signal radius` },
      { label: 'Effect', value: `B cells fire ${Math.round((T.helperT.bBoost - 1) * 100)}% faster and their antibodies hit as if one antigen level higher; neutrophils and macrophages digest ${Math.round((T.helperT.phagoBoost - 1) * 100)}% faster; killer T cells kill ${Math.round((T.helperT.killBoost - 1) * 100)}% faster and tire half as fast; eosinophils fire ${Math.round((T.helperT.eoBoost - 1) * 100)}% faster` },
      { label: 'Cost', value: `${T.helperT.cost} ATP` },
      { label: 'Recharge', value: s(T.helperT.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
  killerT: {
    type: 'killerT',
    name: 'Killer T cell',
    color: '#ff6b8e',
    short: 'Checks your own cells for hidden viruses or cancer, and makes the guilty ones self-destruct.',
    body:
      'Killer T cells (CD8+ cytotoxic T cells) inspect the MHC-I "ID badges" that almost every cell in your body shows on its surface. Each badge holds a fragment of a protein from inside the cell. Once a dendritic cell has shown a killer T cell a virus or tumour antigen, it hunts down every cell showing that fragment and punches perforin and granzymes into it, so the cell self-destructs (apoptosis) before the virus inside can escape. In a long infection or a cancer, killer T cells that meet their antigen for weeks without a break become exhausted: they put up "brakes" such as PD-1 and kill poorly. A break early on lets them recover, but later the change sticks. Some cancer medicines work by blocking those brakes.',
    tip: 'Needs a virus or tumour antigen first, so send a dendritic cell. Then send it near infected cells on the vessel wall: it kills them one after another, before they burst and release more viruses. It tires while it kills and recovers while it rests, so send a second one to share a long fight. Helper T cells make it kill faster and tire half as fast.',
    cost: T.killerT.cost, recharge: T.killerT.recharge, hp: T.killerT.hp, lifetime: T.killerT.lifetime,
    speed: T.killerT.speed, radius: T.killerT.radius, aggro: T.killerT.aggro, range: T.killerT.range,
    upgrades: [
      { cost: 100, label: 'Effector killer T cell', effect: '+60% killing speed' },
      { cost: 120, label: 'Memory killer T cell', effect: '+45s lifetime, +50% HP, swims 25% faster' },
    ],
    strong: ['infected', 'tumor'],
    weak: ['hidden', 'stealthTumor'],
    needsAntigen: 'mhc',
    stats: [
      { label: 'Base HP', value: `${T.killerT.hp}` },
      { label: 'Lifetime', value: s(T.killerT.lifetime) },
      { label: 'Damage', value: `${T.killerT.dps + T.killerT.dpsPerAntigen}–${T.killerT.dps + 3 * T.killerT.dpsPerAntigen} per second to the cell it is killing (rises with antigen level)` },
      { label: 'Exhaustion', value: exhaustionStat('killerT') },
      { label: 'Targets', value: 'Infected cells and tumour cells that show the antigen on their ID badges' },
      { label: 'Range', value: `Touch (hunts within ${T.killerT.aggro})` },
      { label: 'Cost', value: `${T.killerT.cost} ATP` },
      { label: 'Recharge', value: s(T.killerT.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
  nk: {
    type: 'nk',
    name: 'NK cell',
    color: '#e879f9',
    short: 'A natural killer that destroys any of your cells that has hidden its MHC-I "ID badges".',
    body:
      'Natural killer (NK) cells belong to the innate immune system: they need no antigen and no training. They check that cells still show their MHC-I badges. Some viruses, such as herpes, and some cancers pull those badges back inside to hide from killer T cells. To an NK cell, a cell with missing badges is a cell with something to hide, so it kills it. NK cells facing a tumour or a long infection can become exhausted too, and kill less well.',
    tip: 'No antigen needed. Send it near cells that have lost their badges: hidden infected cells and stealth tumour cells. It leaves cells that still show their badges alone, so it cannot replace killer T cells. It tires while it kills and recovers while it rests.',
    cost: T.nk.cost, recharge: T.nk.recharge, hp: T.nk.hp, lifetime: T.nk.lifetime,
    speed: T.nk.speed, radius: T.nk.radius, aggro: T.nk.aggro, range: T.nk.range,
    upgrades: [
      { cost: 90, label: 'Activated NK cell', effect: '+60% killing speed' },
      { cost: 110, label: 'Adaptive NK cell', effect: '+40s lifetime and +50% HP' },
    ],
    strong: ['hidden', 'stealthTumor'],
    weak: ['infected', 'tumor'],
    stats: [
      { label: 'Base HP', value: `${T.nk.hp}` },
      { label: 'Lifetime', value: s(T.nk.lifetime) },
      { label: 'Damage', value: `${T.nk.dps} per second to the cell it is killing` },
      { label: 'Exhaustion', value: exhaustionStat('nk') },
      { label: 'Targets', value: 'Your own cells that have hidden their ID badges' },
      { label: 'Range', value: `Touch (hunts within ${T.nk.aggro})` },
      { label: 'Cost', value: `${T.nk.cost} ATP` },
      { label: 'Recharge', value: s(T.nk.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
  eosinophil: {
    type: 'eosinophil',
    name: 'Eosinophil',
    color: '#ff9466',
    short: 'A parasite specialist that blasts worms too big to swallow with toxic granules.',
    body:
      'Eosinophils are packed with granules of toxic proteins. Parasitic worms are thousands of times bigger than any immune cell, so instead of eating them, eosinophils cling to the worm and empty their granules onto its skin. Antibodies coating the worm help them grab on. Eosinophils also add to the swelling of allergies and asthma.',
    tip: 'Send it at worms. It clings on and fires six granule bursts that badly hurt worms (more if antibodies coat them) and lightly hurt other germs close by. Helper T cells make it fire faster.',
    cost: T.eosinophil.cost, recharge: T.eosinophil.recharge, hp: T.eosinophil.hp, lifetime: T.eosinophil.lifetime,
    speed: T.eosinophil.speed, radius: T.eosinophil.radius, aggro: T.eosinophil.aggro, range: T.eosinophil.range,
    upgrades: [
      { cost: 80, label: 'Primed eosinophil', effect: '+3 granule bursts' },
      { cost: 110, label: 'Activated eosinophil', effect: 'Bursts 40% wider and 30% stronger' },
    ],
    strong: ['fluke'],
    weak: ['virus', 'pollen'],
    stats: [
      { label: 'Base HP', value: `${T.eosinophil.hp}` },
      { label: 'Lifetime', value: s(T.eosinophil.lifetime) },
      { label: 'Damage', value: `${T.eosinophil.damage} to worms per burst (×${T.eosinophil.opsoBonus} if antibodies coat them), ${T.eosinophil.splash} to other germs` },
      { label: 'Fire rate', value: `${T.eosinophil.granules} bursts, ${s(T.eosinophil.interval)} apart` },
      { label: 'Range', value: `${T.eosinophil.range} burst radius (hunts within ${T.eosinophil.aggro})` },
      { label: 'Cost', value: `${T.eosinophil.cost} ATP` },
      { label: 'Recharge', value: s(T.eosinophil.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
  treg: {
    type: 'treg',
    name: 'Regulatory T cell',
    color: '#9ff0e6',
    short: 'The peacekeeper. It calms over-eager immune cells and cools inflammation.',
    body:
      'Regulatory T cells (Tregs) stop the immune system attacking things it should leave alone: pollen, food and your own body. They release calming signals (IL-10 and TGF-beta) that switch off nearby immune cells. People born without working Tregs develop severe allergies and autoimmune disease as babies.',
    tip: 'Place it beside sensitised mast cells to stop them reacting to pollen, or in the path of rogue T cells to shut them down. Every one also cools the inflammation meter. It does not attack germs.',
    cost: T.treg.cost, recharge: T.treg.recharge, hp: T.treg.hp, lifetime: T.treg.lifetime,
    speed: T.treg.speed, radius: T.treg.radius, aggro: T.treg.aggro, range: T.treg.range,
    upgrades: [
      { cost: 80, label: 'Expanded Treg', effect: '+30% calming radius' },
      { cost: 110, label: 'Effector Treg', effect: 'Cools inflammation twice as fast and suppresses rogue T cells harder' },
    ],
    strong: ['pollen', 'autoT'],
    weak: [],
    stats: [
      { label: 'Base HP', value: `${T.treg.hp}` },
      { label: 'Lifetime', value: s(T.treg.lifetime) },
      { label: 'Damage', value: 'None (calms instead)' },
      { label: 'Range', value: `${T.treg.range} calming radius` },
      { label: 'Effect', value: `Sensitised mast cells inside its glow stop reacting; rogue T cells slow to ${Math.round(T.treg.suppressSlow * 100)}% speed and lose ${T.treg.suppressDps} HP per second; inflammation from reactions inside it is cut by ${Math.round((1 - 0.3) * 100)}%; cools the meter by ${T.treg.cool} per second` },
      { label: 'Cost', value: `${T.treg.cost} ATP` },
      { label: 'Recharge', value: s(T.treg.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
};

export const GERMS: Record<GermType, GermDef> = {
  bacteria: {
    type: 'bacteria',
    kind: 'bacterium',
    name: 'Bacteria',
    color: '#c57dff',
    short: 'Single-celled microbes that multiply by splitting in two.',
    body:
      'Bacteria are tiny living cells. Many are harmless, but some invade the body and multiply fast: one can become two in about twenty minutes. Left alone, they split again and again.',
    example: 'For example: E. coli, which causes most bladder and kidney infections.',
    hp: G.bacteria.hp, speed: G.bacteria.speed, speedSd: G.bacteria.speedSd, radius: G.bacteria.radius,
    organDamage: G.bacteria.organDamage, resist: G.bacteria.resist, divideTime: G.bacteria.divideTime,
    stats: [
      { label: 'Base HP', value: `${G.bacteria.hp}` },
      { label: 'Speed', value: `${G.bacteria.speed} (varies ±${G.bacteria.speedSd})` },
      { label: 'Organ damage', value: `${G.bacteria.organDamage}` },
      { label: 'Fights back', value: `${G.bacteria.resist} damage per second to the cell holding it` },
      { label: 'Special', value: `Splits in two after ${s(G.bacteria.divideTime)} if not caught` },
    ],
  },
  encapsulated: {
    type: 'encapsulated',
    kind: 'bacterium',
    name: 'Encapsulated bacteria',
    color: '#ff74c8',
    short: 'Bacteria wrapped in a slippery sugar capsule that phagocytes struggle to grab.',
    body:
      'Some bacteria coat themselves in a thick, slippery capsule of sugars. Neutrophils and macrophages slide right off it. Antibodies fix this: once a germ is coated in antibodies (opsonised), phagocytes can grip it easily.',
    example: 'For example: Streptococcus pneumoniae (pneumonia) and Neisseria meningitidis (meningitis).',
    hp: G.encapsulated.hp, speed: G.encapsulated.speed, speedSd: G.encapsulated.speedSd, radius: G.encapsulated.radius,
    organDamage: G.encapsulated.organDamage, resist: G.encapsulated.resist, divideTime: G.encapsulated.divideTime,
    capsule: true,
    stats: [
      { label: 'Base HP', value: `${G.encapsulated.hp}` },
      { label: 'Speed', value: `${G.encapsulated.speed} (varies ±${G.encapsulated.speedSd})` },
      { label: 'Organ damage', value: `${G.encapsulated.organDamage}` },
      { label: 'Fights back', value: `${G.encapsulated.resist} damage per second to the cell holding it` },
      { label: 'Special', value: `Capsule: phagocytes grab it only ${Math.round(G.encapsulated.grabChance * 100)}% of the time and digest it ${Math.round((1 - G.encapsulated.capsuleDigest) * 100)}% slower, unless it is coated in antibodies` },
      { label: 'Splits', value: `After ${s(G.encapsulated.divideTime)}` },
    ],
  },
  toxin: {
    type: 'toxin',
    kind: 'bacterium',
    name: 'Toxin bacteria',
    color: '#ff8a5c',
    short: 'Bacteria that release toxins which poison immune cells and the organ.',
    body:
      'Some bacteria fight back with toxins: proteins that punch holes in cells or jam their machinery. Toxins spread through the blood, hurting immune cells and organs alike, even before the bacteria arrive. Antibodies neutralise a toxin by sticking to it so it can no longer work.',
    example: 'For example: Staphylococcus aureus, which can cause toxic shock and food poisoning.',
    hp: G.toxin.hp, speed: G.toxin.speed, speedSd: G.toxin.speedSd, radius: G.toxin.radius,
    organDamage: G.toxin.organDamage, resist: G.toxin.resist, divideTime: G.toxin.divideTime,
    toxin: { ...G.toxin.toxin },
    stats: [
      { label: 'Base HP', value: `${G.toxin.hp}` },
      { label: 'Speed', value: `${G.toxin.speed} (varies ±${G.toxin.speedSd})` },
      { label: 'Organ damage', value: `${G.toxin.organDamage}` },
      { label: 'Fights back', value: `${G.toxin.leukocidin} damage per second to the cell eating it (${G.toxin.resist} once neutralised)` },
      { label: 'Special', value: `Toxin cloud every ${s(G.toxin.toxin.interval)}: ${G.toxin.toxin.damage} damage to immune cells within ${G.toxin.toxin.radius}. Antibodies switch it off.` },
      { label: 'Toxin in the blood', value: `Each one drains ${G.toxin.organDrain} organ health per second until neutralised` },
      { label: 'Splits', value: `After ${s(G.toxin.divideTime)}` },
    ],
  },
  virus: {
    type: 'virus',
    kind: 'virus',
    name: 'Virus',
    color: '#ff6b6b',
    short: 'A tiny package of genes that can only multiply inside your own cells.',
    body:
      'A virus is not alive on its own. It drifts until it reaches one of your cells, slips inside and hijacks it, turning the cell into a factory that makes hundreds of new viruses. Antibodies can block a virus before it gets in (neutralisation). Once it is inside a cell, only killer T cells and NK cells can stop it.',
    example: 'For example: rhinoviruses (the common cold) and the hepatitis B virus (liver).',
    hp: G.virus.hp, speed: G.virus.speed, speedSd: G.virus.speedSd, radius: G.virus.radius,
    organDamage: G.virus.organDamage, resist: G.virus.resist,
    eatenBy: ['macrophage'],
    stats: [
      { label: 'Base HP', value: `${G.virus.hp}` },
      { label: 'Speed', value: `${G.virus.speed} (varies ±${G.virus.speedSd})` },
      { label: 'Organ damage', value: `${G.virus.organDamage}` },
      { label: 'Special', value: `About ${Math.round(G.virus.infectChance * 100)}% of them slip into a cell of the vessel wall and turn it into an infected cell, unless antibodies coat them first` },
      { label: 'Eaten by', value: `Macrophages, though it slips free ${Math.round((1 - G.virus.grabChance) * 100)}% of the time unless antibodies coat it` },
    ],
  },
  infected: {
    type: 'infected',
    kind: 'host',
    name: 'Infected cell',
    color: '#ffa3b1',
    short: 'One of your own cells, hijacked by a virus and turned into a virus factory.',
    body:
      'Once a virus is inside one of your cells, antibodies cannot reach it, and phagocytes leave your own cells alone. The cell keeps making new viruses until it bursts and releases a final batch. But it still shows pieces of the virus on its MHC-I "ID badges", so killer T cells can spot it and make it self-destruct cleanly, with the viruses still trapped inside.',
    example: 'During a cold, thousands of the cells lining your nose and throat are infected like this.',
    hp: G.infected.hp, speed: 0, speedSd: 0, radius: G.infected.radius,
    organDamage: 0, resist: 0,
    host: true, mhc: true, stationary: true, antigen: 'src',
    stats: [
      { label: 'Base HP', value: `${G.infected.hp}` },
      { label: 'Speed', value: 'None: part of the vessel wall' },
      { label: 'Special', value: `Releases ${G.infected.buds} new viruses, one every ${s(G.infected.budEvery)}, then bursts and releases ${G.infected.burst} more` },
      { label: 'Killed by', value: 'Killer T cells, once a dendritic cell has presented the virus antigen' },
      { label: 'Ignored by', value: 'Phagocytes, antibodies and NK cells (it still shows its ID badges)' },
    ],
  },
  flu: {
    type: 'flu',
    kind: 'virus',
    name: 'Flu virus',
    color: '#ff5d8f',
    short: 'A fast-spreading virus covered in spikes that latch onto the cells of your airways.',
    body:
      'Influenza viruses are covered in two kinds of spike: haemagglutinin (H), which latches onto your cells, and neuraminidase (N), which cuts new viruses free. That is where names like H1N1 come from. Flu infects the cells lining your airways and spreads from cell to cell very quickly.',
    example: 'For example: influenza A, which causes most seasonal flu.',
    hp: G.flu.hp, speed: G.flu.speed, speedSd: G.flu.speedSd, radius: G.flu.radius,
    organDamage: G.flu.organDamage, resist: G.flu.resist,
    eatenBy: ['macrophage'],
    stats: [
      { label: 'Base HP', value: `${G.flu.hp}` },
      { label: 'Speed', value: `${G.flu.speed} (varies ±${G.flu.speedSd})` },
      { label: 'Organ damage', value: `${G.flu.organDamage}` },
      { label: 'Special', value: `About ${Math.round(G.flu.infectChance * 100)}% of them infect a cell of the vessel wall unless antibodies coat them first` },
      { label: 'Eaten by', value: `Macrophages, though it slips free ${Math.round((1 - G.flu.grabChance) * 100)}% of the time unless antibodies coat it` },
    ],
  },
  fluDrift: {
    type: 'fluDrift',
    kind: 'virus',
    name: 'Drifted flu virus',
    color: '#ffa44d',
    short: "This season's flu: its spikes have changed a little, so last season's antibodies fit it badly.",
    body:
      "Flu viruses copy their genes sloppily, so their spikes change a little every year. This is called antigenic drift. Antibodies made against last year's strain still stick, but only weakly. Killer T cells look at pieces of the virus's insides, which change much less, so they still recognise it. That is why the flu vaccine is updated every year, and why a second bout of flu is often milder.",
    example: 'This is why there is a new flu vaccine every autumn.',
    hp: G.fluDrift.hp, speed: G.fluDrift.speed, speedSd: G.fluDrift.speedSd, radius: G.fluDrift.radius,
    organDamage: G.fluDrift.organDamage, resist: G.fluDrift.resist,
    eatenBy: ['macrophage'],
    stats: [
      { label: 'Base HP', value: `${G.fluDrift.hp}` },
      { label: 'Speed', value: `${G.fluDrift.speed} (varies ±${G.fluDrift.speedSd})` },
      { label: 'Organ damage', value: `${G.fluDrift.organDamage}` },
      { label: 'Special', value: `Antibodies against the old flu also hit it, but at ${Math.round(G.fluDrift.cross * 100)}% strength. Killer T cells trained on the old flu still recognise its infected cells fully.` },
      { label: 'Infects', value: `About ${Math.round(G.fluDrift.infectChance * 100)}% of them infect a cell of the vessel wall` },
    ],
  },
  herpes: {
    type: 'herpes',
    kind: 'virus',
    name: 'Herpes virus',
    color: '#f9a8d4',
    short: 'A virus that hides inside your cells by making them pull down their ID badges.',
    body:
      'Herpes simplex viruses infect skin and nerve cells and cause cold sores. They have a trick: the cells they infect stop showing their MHC-I "ID badges", so killer T cells cannot see the virus inside. But NK cells kill exactly those cells. Herpes can also lie dormant in nerve cells for years and flare up again later.',
    example: 'For example: herpes simplex virus 1, which causes cold sores.',
    hp: G.herpes.hp, speed: G.herpes.speed, speedSd: G.herpes.speedSd, radius: G.herpes.radius,
    organDamage: G.herpes.organDamage, resist: G.herpes.resist,
    eatenBy: ['macrophage'],
    stats: [
      { label: 'Base HP', value: `${G.herpes.hp}` },
      { label: 'Speed', value: `${G.herpes.speed} (varies ±${G.herpes.speedSd})` },
      { label: 'Organ damage', value: `${G.herpes.organDamage}` },
      { label: 'Special', value: `About ${Math.round(G.herpes.infectChance * 100)}% of them infect a cell of the vessel wall, which becomes a hidden infected cell` },
      { label: 'Eaten by', value: `Macrophages, though it slips free ${Math.round((1 - G.herpes.grabChance) * 100)}% of the time unless antibodies coat it` },
    ],
  },
  hidden: {
    type: 'hidden',
    kind: 'host',
    name: 'Hidden infected cell',
    color: '#c4b5fd',
    short: 'An infected cell that has hidden its ID badges, so killer T cells cannot see it.',
    body:
      'Some viruses make the cell they infect pull its MHC-I badges back inside. Killer T cells read those badges, so to them this cell looks perfectly healthy. NK cells work the other way round: they kill any cell that is missing its badges.',
    example: 'Cells infected by herpes viruses hide like this.',
    hp: G.hidden.hp, speed: 0, speedSd: 0, radius: G.hidden.radius,
    organDamage: 0, resist: 0,
    host: true, mhc: false, stationary: true, antigen: 'src',
    stats: [
      { label: 'Base HP', value: `${G.hidden.hp}` },
      { label: 'Speed', value: 'None: part of the vessel wall' },
      { label: 'Special', value: `Releases ${G.hidden.buds} new viruses, one every ${s(G.hidden.budEvery)}, then bursts and releases ${G.hidden.burst} more` },
      { label: 'Killed by', value: 'NK cells (no antigen needed)' },
      { label: 'Ignored by', value: 'Phagocytes, antibodies and killer T cells' },
    ],
  },
  hiv: {
    type: 'hiv',
    kind: 'virus',
    name: 'HIV',
    color: '#ff4f9a',
    short: 'A virus that infects helper T cells, the coordinators of your immune system.',
    body:
      'The human immunodeficiency virus latches onto the CD4 molecule on helper T cells, slips inside and turns them into virus factories. Losing helper T cells weakens every other part of the immune response, which is why untreated HIV leads to AIDS, when ordinary germs become dangerous. Modern medicines stop HIV copying itself, so people with HIV can live long, healthy lives.',
    example: 'Antiretroviral medicines keep HIV in check for life.',
    hp: G.hiv.hp, speed: G.hiv.speed, speedSd: G.hiv.speedSd, radius: G.hiv.radius,
    organDamage: G.hiv.organDamage, resist: G.hiv.resist,
    eatenBy: ['macrophage'],
    stats: [
      { label: 'Base HP', value: `${G.hiv.hp}` },
      { label: 'Speed', value: `${G.hiv.speed} (varies ±${G.hiv.speedSd})` },
      { label: 'Organ damage', value: `${G.hiv.organDamage}` },
      { label: 'Special', value: `Steers towards helper T cells within ${G.hiv.homeRange} and infects them: the helper T cell stops helping and starts releasing more HIV` },
      { label: 'Eaten by', value: `Macrophages, though it slips free ${Math.round((1 - G.hiv.grabChance) * 100)}% of the time unless antibodies coat it` },
    ],
  },
  yeast: {
    type: 'yeast',
    kind: 'fungus',
    name: 'Yeast',
    color: '#f5e6a3',
    short: 'A fungus that multiplies by budding new cells off its side.',
    body:
      "Candida yeast lives harmlessly on most people's skin and in their gut. If it gets into the blood (through a drip, for example) or the immune system is weak, it multiplies by budding: a daughter cell swells out of the mother cell and breaks off. Neutrophils are the main defence against it.",
    example: 'For example: Candida albicans, which also causes thrush.',
    hp: G.yeast.hp, speed: G.yeast.speed, speedSd: G.yeast.speedSd, radius: G.yeast.radius,
    organDamage: G.yeast.organDamage, resist: G.yeast.resist, divideTime: G.yeast.divideTime,
    stats: [
      { label: 'Base HP', value: `${G.yeast.hp}` },
      { label: 'Speed', value: `${G.yeast.speed} (varies ±${G.yeast.speedSd})` },
      { label: 'Organ damage', value: `${G.yeast.organDamage}` },
      { label: 'Fights back', value: `${G.yeast.resist} damage per second to the cell holding it` },
      { label: 'Special', value: `Buds a new yeast cell every ${s(G.yeast.divideTime)}, twice over (one can become four)` },
    ],
  },
  spore: {
    type: 'spore',
    kind: 'fungus',
    name: 'Mould spore',
    color: '#d4e157',
    short: 'A tiny seed of mould, breathed in from the air.',
    body:
      'Moulds like Aspergillus release clouds of spores, and you breathe in hundreds every day. Macrophages in your lungs normally swallow them before they can sprout. A spore that escapes grows into hyphae: long, branching threads that are far too big to eat.',
    example: 'For example: Aspergillus fumigatus, which grows in compost and damp buildings.',
    hp: G.spore.hp, speed: G.spore.speed, speedSd: G.spore.speedSd, radius: G.spore.radius,
    organDamage: G.spore.organDamage, resist: G.spore.resist,
    stats: [
      { label: 'Base HP', value: `${G.spore.hp}` },
      { label: 'Speed', value: `${G.spore.speed} (varies ±${G.spore.speedSd})` },
      { label: 'Organ damage', value: `${G.spore.organDamage}` },
      { label: 'Special', value: `About ${Math.round(G.spore.germinateChance * 100)}% of them sprout into hyphae on the vessel wall if nobody eats them first` },
    ],
  },
  hyphae: {
    type: 'hyphae',
    kind: 'fungus',
    name: 'Mould hyphae',
    color: '#a3e635',
    short: 'Branching threads of mould that grow into tissue and are far too big to swallow.',
    body:
      'Once a mould spore sprouts, it grows hyphae: long, branching threads that push into tissue and even into blood vessels. They are much too big to eat. Neutrophils swarm them and attack from outside with toxic chemicals, and NETs are especially good at trapping and damaging them.',
    example: 'Invasive aspergillosis is a danger to people with weak immune systems.',
    hp: G.hyphae.hp, speed: 0, speedSd: 0, radius: G.hyphae.radius,
    organDamage: 0, resist: 0,
    stationary: true, big: true,
    stats: [
      { label: 'Base HP', value: `${G.hyphae.hp} (keeps growing, up to ${G.hyphae.hp * G.hyphae.maxGrow})` },
      { label: 'Speed', value: 'None: grows from the vessel wall' },
      { label: 'Organ damage', value: `${G.hyphae.organDrain} per second while it lives` },
      { label: 'Special', value: `Too big to swallow: neutrophils attack it from outside, macrophages less well. NETs do ${G.hyphae.netBonus}× damage to it. Sheds a new spore every ${s(G.hyphae.shedEvery)}.` },
    ],
  },
  fluke: {
    type: 'fluke',
    kind: 'parasite',
    name: 'Blood fluke',
    color: '#f4b393',
    short: 'A parasitic worm, thousands of times bigger than a bacterium.',
    body:
      'Blood flukes (schistosomes) are flatworms about a centimetre long that can live in blood vessels for years. No immune cell can swallow something that big. Eosinophils attack them from outside with toxic granules, helped by antibodies that coat the worm. In real infections the worms lay eggs that cause most of the damage.',
    example: 'For example: Schistosoma mansoni, one of the flukes that infect more than 200 million people.',
    hp: G.fluke.hp, speed: G.fluke.speed, speedSd: G.fluke.speedSd, radius: G.fluke.radius,
    organDamage: G.fluke.organDamage, resist: 0,
    big: true,
    stats: [
      { label: 'Base HP', value: `${G.fluke.hp}` },
      { label: 'Speed', value: `${G.fluke.speed} (varies ±${G.fluke.speedSd})` },
      { label: 'Organ damage', value: `${G.fluke.organDamage}` },
      { label: 'Special', value: 'Too big to swallow: neutrophils and macrophages only nibble it (a quarter of their usual damage), and go for smaller germs first. Eosinophils do full damage, and more when antibodies coat it.' },
      { label: 'Fights back', value: `Cells clinging to it lose ${G.fluke.latchDps} HP per second` },
    ],
  },
  merozoite: {
    type: 'merozoite',
    kind: 'parasite',
    name: 'Malaria parasite',
    color: '#ff7ab6',
    short: 'A single-celled parasite that hides inside red blood cells.',
    body:
      'Malaria is caused by Plasmodium, a parasite spread by mosquitoes. In the blood, its merozoite form pushes into a red blood cell within a minute or two, multiplies inside, then bursts out to invade more. Antibodies can coat the free parasites and stop them getting into red cells.',
    example: 'For example: Plasmodium falciparum, the deadliest malaria parasite.',
    hp: G.merozoite.hp, speed: G.merozoite.speed, speedSd: G.merozoite.speedSd, radius: G.merozoite.radius,
    organDamage: G.merozoite.organDamage, resist: 0,
    stats: [
      { label: 'Base HP', value: `${G.merozoite.hp}` },
      { label: 'Speed', value: `${G.merozoite.speed} (varies ±${G.merozoite.speedSd})` },
      { label: 'Organ damage', value: `${G.merozoite.organDamage}` },
      { label: 'Special', value: `Gets into a red blood cell after ${G.merozoite.invade[0]}–${G.merozoite.invade[1]} seconds, unless antibodies coat it` },
    ],
  },
  iRBC: {
    type: 'iRBC',
    kind: 'host',
    name: 'Infected red blood cell',
    color: '#ff5a5a',
    short: 'A red blood cell with a malaria parasite multiplying inside.',
    body:
      'Red blood cells have no nucleus and no MHC-I badges, so killer T cells can never see a parasite hiding inside one. Instead, macrophages in the spleen check red blood cells as they squeeze past and remove the infected ones. After a while the cell bursts, releasing new parasites. Those bursts, all at once, cause the fevers of malaria.',
    example: 'Your spleen filters all of your blood every few minutes.',
    hp: G.iRBC.hp, speed: G.iRBC.speed, speedSd: G.iRBC.speedSd, radius: G.iRBC.radius,
    organDamage: G.iRBC.organDamage, resist: G.iRBC.resist,
    host: true, mhc: false, antigen: 'merozoite', eatenBy: ['macrophage'], antibodies: true,
    stats: [
      { label: 'Base HP', value: `${G.iRBC.hp}` },
      { label: 'Speed', value: `${G.iRBC.speed} (varies ±${G.iRBC.speedSd})` },
      { label: 'Organ damage', value: `${G.iRBC.organDamage}` },
      { label: 'Special', value: `Bursts after ${G.iRBC.burstAfter[0]}–${G.iRBC.burstAfter[1]} seconds, releasing ${G.iRBC.burst} new parasites` },
      { label: 'Killed by', value: 'Macrophages (faster when antibodies coat it). Killer T cells cannot see it: red blood cells have no ID badges.' },
    ],
  },
  pollen: {
    type: 'pollen',
    kind: 'allergen',
    name: 'Allergen',
    color: '#ffd84a',
    short: 'A harmless particle, like pollen or a peanut protein, that an allergic immune system treats as a threat.',
    body:
      'Allergens such as pollen, dust mites and peanut proteins do you no harm. But in allergic people, B cells have made IgE antibodies against them, and these sit on mast cells like tripwires. When an allergen touches them, the mast cells release histamine: sneezing, itching, swelling and, at worst, airways closing up (anaphylaxis). The danger is the reaction, not the allergen.',
    example: 'Grass and tree pollen cause most hay fever. Peanuts, insect stings and some medicines can cause anaphylaxis.',
    hp: G.pollen.hp, speed: G.pollen.speed, speedSd: G.pollen.speedSd, radius: G.pollen.radius,
    organDamage: 0, resist: 0,
    antigen: null, antibodies: false,
    stats: [
      { label: 'Base HP', value: `${G.pollen.hp}` },
      { label: 'Speed', value: `${G.pollen.speed} (varies ±${G.pollen.speedSd})` },
      { label: 'Organ damage', value: 'None directly' },
      { label: 'Special', value: `Sets off sensitised mast cells, which raises inflammation. Each one that reaches the organ adds ${G.pollen.inflam} inflammation.` },
      { label: 'Eaten by', value: 'Macrophages clear it quietly. Neutrophils add a little inflammation when they do.' },
    ],
  },
  autoT: {
    type: 'autoT',
    kind: 'host',
    name: 'Rogue T cell',
    color: '#8fb3ff',
    short: 'One of your own T cells that has mistaken healthy tissue for an enemy.',
    body:
      'Your body normally removes T cells that react to its own tissues while they are still in training, and regulatory T cells keep any that slip through in check. When this fails, rogue T cells attack healthy tissue. In type 1 diabetes they destroy the cells of the pancreas that make insulin; in multiple sclerosis they strip the coating from nerve fibres.',
    example: 'About 1 person in 10 has an autoimmune disease.',
    hp: G.autoT.hp, speed: G.autoT.speed, speedSd: G.autoT.speedSd, radius: G.autoT.radius,
    organDamage: G.autoT.organDamage, resist: G.autoT.resist,
    host: true, mhc: true, antigen: null,
    stats: [
      { label: 'Base HP', value: `${G.autoT.hp}` },
      { label: 'Speed', value: `${G.autoT.speed} (varies ±${G.autoT.speedSd})` },
      { label: 'Organ damage', value: `${G.autoT.organDamage}, plus ${G.autoT.inflam} inflammation` },
      { label: 'Special', value: 'Phagocytes ignore it: it is one of your own cells. Regulatory T cells slow it down and make it self-destruct, and then macrophages can swallow it.' },
    ],
  },
  tumor: {
    type: 'tumor',
    kind: 'host',
    name: 'Tumour cell',
    color: '#c9a2ff',
    short: 'One of your own cells that has started dividing out of control.',
    body:
      "Cancer starts when a cell's genes are damaged so that it keeps dividing. Most such cells show abnormal proteins (tumour antigens) on their MHC-I badges, and killer T cells destroy them, usually long before anyone notices. Cells that break away and travel in the blood can start new tumours elsewhere: this is called metastasis.",
    example: 'Your immune system destroys abnormal cells like this every day.',
    hp: G.tumor.hp, speed: G.tumor.speed, speedSd: G.tumor.speedSd, radius: G.tumor.radius,
    organDamage: G.tumor.organDamage, resist: 0, divideTime: G.tumor.divideTime,
    host: true, mhc: true,
    stats: [
      { label: 'Base HP', value: `${G.tumor.hp}` },
      { label: 'Speed', value: `${G.tumor.speed} (varies ±${G.tumor.speedSd})` },
      { label: 'Organ damage', value: `${G.tumor.organDamage}` },
      { label: 'Special', value: `Divides after ${s(G.tumor.divideTime)}, twice over. Killer T cells kill it once a dendritic cell has presented the tumour antigen.` },
    ],
  },
  stealthTumor: {
    type: 'stealthTumor',
    kind: 'host',
    name: 'Stealth tumour cell',
    color: '#8b8fb8',
    short: 'A tumour cell that has hidden its ID badges to escape killer T cells.',
    body:
      'Some tumour cells survive by pulling down their MHC-I badges, so killer T cells cannot see their tumour antigens. NK cells catch exactly these cells. Modern cancer treatments called immunotherapies work by helping the immune system see tumours again.',
    example: 'Immunotherapy has turned some deadly cancers into curable ones.',
    hp: G.stealthTumor.hp, speed: G.stealthTumor.speed, speedSd: G.stealthTumor.speedSd, radius: G.stealthTumor.radius,
    organDamage: G.stealthTumor.organDamage, resist: 0, divideTime: G.stealthTumor.divideTime,
    host: true, mhc: false, antigen: 'tumor',
    stats: [
      { label: 'Base HP', value: `${G.stealthTumor.hp}` },
      { label: 'Speed', value: `${G.stealthTumor.speed} (varies ±${G.stealthTumor.speedSd})` },
      { label: 'Organ damage', value: `${G.stealthTumor.organDamage}` },
      { label: 'Special', value: `Divides after ${s(G.stealthTumor.divideTime)}, twice over. Only NK cells can kill it.` },
    ],
  },
};

export const CELL_ORDER: CellType[] = ['neutrophil', 'macrophage', 'mast', 'dendritic', 'bcell', 'helperT', 'killerT', 'nk', 'eosinophil', 'treg'];
export const GERM_ORDER: GermType[] = [
  'bacteria', 'encapsulated', 'toxin',
  'virus', 'infected', 'flu', 'fluDrift', 'herpes', 'hidden', 'hiv',
  'yeast', 'spore', 'hyphae', 'fluke', 'merozoite', 'iRBC',
  'pollen', 'autoT', 'tumor', 'stealthTumor',
];

/** The antigen a germ type carries ("src": the virus inside it, decided per germ). */
export function antigenOfType(t: GermType): GermType | null | 'src' {
  const a = GERMS[t].antigen;
  return a === undefined ? t : a;
}

/** Can phagocytes of this type swallow germs of that type (before checking capsules and so on)? */
export function eats(c: CellType, t: GermType): boolean {
  const d = GERMS[t];
  if (d.big) return false;
  if (d.eatenBy) return d.eatenBy.includes(c);
  return !d.host;
}

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  booster: {
    id: 'booster',
    name: 'Booster Shot',
    plain: 'easy',
    blurb: 'Your body is vaccinated and well rested. Gentler waves, extra ATP, quicker recharge and a sturdier organ. Good for learning.',
    color: '#6ee7a8',
    hp: 1, count: 1, speed: 0.95, income: 1.1, startAtp: 1.15, organ: 1.25, recharge: 0.92,
    fullMemory: true,
  },
  fever: {
    id: 'fever',
    name: 'Fever Pitch',
    plain: 'normal',
    blurb: 'A real infection. Germs are tough, ATP is tight and every wave matters. The intended challenge.',
    color: '#ffb347',
    hp: 1, count: 1, speed: 1, income: 1, startAtp: 1, organ: 1, recharge: 1,
    fullMemory: true,
  },
  storm: {
    id: 'storm',
    name: 'Cytokine Storm',
    plain: 'very hard',
    blurb: 'Everything goes wrong at once. Faster germs, scarce ATP, slow recharge, a fragile organ, and no help from immune memory. Very, very hard.',
    color: '#ff6b81',
    hp: 1, count: 1, speed: 1.1, income: 0.88, startAtp: 0.85, organ: 0.75, recharge: 1.12,
    fullMemory: false,
  },
};
export const DIFFICULTY_ORDER: DifficultyId[] = ['booster', 'fever', 'storm'];
