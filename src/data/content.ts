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
    bBoost: 2, phagoBoost: 1.6,
  },
} as const;

export const GERM_TUNING = {
  bacteria: { hp: 34, speed: 34, speedSd: 5, radius: 10, organDamage: 6, resist: 2, divideTime: 30 },
  encapsulated: { hp: 45, speed: 28, speedSd: 4, radius: 12, organDamage: 9, resist: 3, divideTime: 34, grabChance: 0.06, capsuleDigest: 0.5 },
  toxin: { hp: 38, speed: 30, speedSd: 5, radius: 11, organDamage: 9, resist: 2, leukocidin: 12, divideTime: 32, toxin: { radius: 70, damage: 5, interval: 4 }, organDrain: 0.035 },
} as const;

const T = CELL_TUNING;
const G = GERM_TUNING;

const s = (n: number) => `${+n.toFixed(1)}s`;

export const CELLS: Record<CellType, CellDef> = {
  neutrophil: {
    type: 'neutrophil',
    name: 'Neutrophil',
    color: '#5fe3ea',
    short: 'The most common white blood cell and the first to reach an infection.',
    body:
      'Neutrophils pour out of the bone marrow by the billion and race to any infection, where they swallow bacteria and destroy them. They only live for about a day. When overwhelmed, a neutrophil can burst open in a process called NETosis, throwing out a sticky web of DNA (a NET) that traps germs.',
    tip: 'Cheap and fast to recharge. Send them in steady streams. When swarmed or badly hurt, a neutrophil bursts into a NET that traps and damages nearby germs.',
    cost: T.neutrophil.cost, recharge: T.neutrophil.recharge, hp: T.neutrophil.hp, lifetime: T.neutrophil.lifetime,
    speed: T.neutrophil.speed, radius: T.neutrophil.radius, aggro: T.neutrophil.aggro, range: T.neutrophil.range,
    upgrades: [],
    strong: ['bacteria'],
    weak: ['encapsulated', 'toxin'],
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
    short: 'A large, long-lived cell that swallows germs whole and digests them.',
    body:
      'Macrophages ("big eaters") patrol tissues for months. They engulf germs, dead cells and debris, and digest them in acid-filled compartments. Signals from helper T cells "activate" them, making them far deadlier.',
    tip: 'Tough and long-lived. Holds two germs at once while digesting them, and swallows antibody-coated germs much faster.',
    cost: T.macrophage.cost, recharge: T.macrophage.recharge, hp: T.macrophage.hp, lifetime: T.macrophage.lifetime,
    speed: T.macrophage.speed, radius: T.macrophage.radius, aggro: T.macrophage.aggro, range: T.macrophage.range,
    upgrades: [
      { cost: 110, label: 'Hungry macrophage', effect: '+1 germ held, +40% digestion' },
      { cost: 150, label: 'Veteran macrophage', effect: '+1 germ held, +50% HP' },
    ],
    strong: ['bacteria', 'toxin'],
    weak: ['encapsulated'],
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
    short: 'A sentinel packed with histamine that raises the alarm and slows invaders.',
    body:
      'Mast cells sit beside blood vessels, full of granules of histamine. When they sense danger they release it all at once (degranulation), which widens vessels, slows blood flow and calls more white blood cells in. The same reaction causes the swelling and itching of allergies.',
    tip: 'Place it where germs will crowd. It holds three histamine bursts: each one slows every germ nearby, and the first also calls in two free neutrophils. Once there, it edges towards the thickest crowd nearby.',
    cost: T.mast.cost, recharge: T.mast.recharge, hp: T.mast.hp, lifetime: T.mast.lifetime,
    speed: T.mast.speed, radius: T.mast.radius, aggro: T.mast.aggro, range: T.mast.range,
    upgrades: [
      { cost: 80, label: 'Primed mast cell', effect: '+1 burst, +25% burst radius, stronger slow' },
      { cost: 110, label: 'Alarm mast cell', effect: 'Every burst calls in a neutrophil, not just the first' },
    ],
    strong: ['bacteria', 'encapsulated'],
    weak: ['toxin'],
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
    short: 'A scout that grabs pieces of germs (antigens) and shows them to the adaptive immune system.',
    body:
      'Dendritic cells sample everything around them with long arms. When they catch a germ, they carry its antigens to a lymph node and present them to T and B cells. This is the bridge between the fast innate response and the targeted adaptive response.',
    tip: 'Send one towards a germ type you need antigens for. It touches a germ, then leaves to present the antigen, unlocking and strengthening B cells against that germ. Hidden once every antigen is maxed.',
    cost: T.dendritic.cost, recharge: T.dendritic.recharge, hp: T.dendritic.hp, lifetime: T.dendritic.lifetime,
    speed: T.dendritic.speed, radius: T.dendritic.radius, aggro: T.dendritic.aggro, range: T.dendritic.range,
    upgrades: [{ cost: 60, label: 'Mature dendritic cell', effect: 'Presents 2 antigen levels per trip, moves faster' }],
    strong: ['encapsulated', 'toxin'],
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
    short: 'Makes antibodies, Y-shaped proteins that lock onto one specific germ.',
    body:
      'Each B cell recognises one antigen. Once a dendritic cell has presented that antigen and helper T cells give the go-ahead, B cells turn into plasma cells that release thousands of antibodies a second. Antibodies coat germs so phagocytes can grab them (opsonisation), block toxins (neutralisation) and clump germs together.',
    tip: 'Needs an antigen first. Pick which germ it targets when you send it. Its antibodies tag germs from long range so neutrophils and macrophages can swallow even slippery, capsule-coated bacteria, and they switch off toxins.',
    cost: T.bcell.cost, recharge: T.bcell.recharge, hp: T.bcell.hp, lifetime: T.bcell.lifetime,
    speed: T.bcell.speed, radius: T.bcell.radius, aggro: T.bcell.aggro, range: T.bcell.range,
    upgrades: [
      { cost: 110, label: 'Plasma cell', effect: '+70% antibody production' },
      { cost: 150, label: 'Plasma cell, class-switched', effect: 'Fires 2 antibodies per volley' },
    ],
    strong: ['encapsulated', 'toxin'],
    weak: [],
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
    short: 'The coordinator. Its signals switch on B cells and power up phagocytes.',
    body:
      'Helper T cells (CD4+ T cells) are activated by dendritic cells that show them an antigen. They then release cytokines, chemical messages that help B cells make more and better antibodies and "activate" macrophages and neutrophils to kill harder.',
    tip: 'Needs at least one antigen. Place it near your B cells and phagocytes: everything inside its glow fights harder. It does not attack.',
    cost: T.helperT.cost, recharge: T.helperT.recharge, hp: T.helperT.hp, lifetime: T.helperT.lifetime,
    speed: T.helperT.speed, radius: T.helperT.radius, aggro: T.helperT.aggro, range: T.helperT.range,
    upgrades: [
      { cost: 80, label: 'Effector helper T', effect: '+30% signal radius' },
      { cost: 110, label: 'Th1/Th2 helper T', effect: 'Stronger signals: B cells fire 2.5× as fast and phagocytes digest twice as fast' },
    ],
    strong: [],
    weak: ['toxin'],
    needsAntigen: 'any',
    stats: [
      { label: 'Base HP', value: `${T.helperT.hp}` },
      { label: 'Lifetime', value: s(T.helperT.lifetime) },
      { label: 'Damage', value: 'None (support)' },
      { label: 'Range', value: `${T.helperT.range} signal radius` },
      { label: 'Effect', value: `B cells fire ${Math.round((T.helperT.bBoost - 1) * 100)}% faster and their antibodies hit as if one antigen level higher; neutrophils and macrophages digest ${Math.round((T.helperT.phagoBoost - 1) * 100)}% faster` },
      { label: 'Cost', value: `${T.helperT.cost} ATP` },
      { label: 'Recharge', value: s(T.helperT.recharge) },
      { label: 'Upgrades', value: '2 levels' },
    ],
  },
};

export const GERMS: Record<GermType, GermDef> = {
  bacteria: {
    type: 'bacteria',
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
};

export const CELL_ORDER: CellType[] = ['neutrophil', 'macrophage', 'mast', 'dendritic', 'bcell', 'helperT'];
export const GERM_ORDER: GermType[] = ['bacteria', 'encapsulated', 'toxin'];

export const DIFFICULTIES: Record<DifficultyId, DifficultyDef> = {
  booster: {
    id: 'booster',
    name: 'Booster Shot',
    blurb: 'Your body is vaccinated and well rested. Gentler waves, extra ATP, quicker recharge and a sturdier organ. Good for learning.',
    color: '#6ee7a8',
    hp: 1, count: 1, speed: 0.95, income: 1.1, startAtp: 1.15, organ: 1.25, recharge: 0.92,
    fullMemory: true,
  },
  fever: {
    id: 'fever',
    name: 'Fever Pitch',
    blurb: 'A real infection. Germs are tough, ATP is tight and every wave matters. The intended challenge.',
    color: '#ffb347',
    hp: 1, count: 1, speed: 1, income: 1, startAtp: 1, organ: 1, recharge: 1,
    fullMemory: true,
  },
  storm: {
    id: 'storm',
    name: 'Cytokine Storm',
    blurb: 'Everything goes wrong at once. Faster germs, scarce ATP, slow recharge, a fragile organ, and no help from immune memory. Very, very hard.',
    color: '#ff6b81',
    hp: 1, count: 1, speed: 1.1, income: 0.88, startAtp: 0.85, organ: 0.75, recharge: 1.12,
    fullMemory: false,
  },
};
export const DIFFICULTY_ORDER: DifficultyId[] = ['booster', 'fever', 'storm'];
