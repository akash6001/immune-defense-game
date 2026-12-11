import type { GroupDef, LevelDef, WaveDef, WorldDef } from '../core/types';
import { DIFF_INTENSITY, LEVEL_INTENSITY } from './balance';
import { splitIntensity } from '../core/math';

const g = (germ: GroupDef['germ'], count: number, interval: number, at = 0, path = 0): GroupDef => ({
  germ, count, interval, at, path,
});
const w = (gap: number, groups: GroupDef[], big = false): WaveDef => ({ gap, groups, big });

export const WORLDS: WorldDef[] = [
  {
    num: 1,
    name: 'Bacterial Infections',
    blurb: 'Learn the basics: phagocytes, histamine, antigens and antibodies against bacteria.',
    color: '#c084fc',
    glow: 'rgba(192,132,252,0.55)',
    levels: ['1-1', '1-2', '1-3', '1-4', '1-5', '1-6'],
    ready: true,
  },
  {
    num: 2,
    name: 'Viral Infections',
    blurb: 'Viruses hide inside your own cells. Killer T cells and NK cells join the fight.',
    color: '#fb7185',
    glow: 'rgba(251,113,133,0.5)',
    levels: [],
    ready: false,
  },
  {
    num: 3,
    name: 'Fungi and Parasites',
    blurb: 'Big, tough invaders that need specialist cells like eosinophils.',
    color: '#d9f99d',
    glow: 'rgba(217,249,157,0.45)',
    levels: [],
    ready: false,
  },
  {
    num: 4,
    name: 'Allergies and Autoimmunity',
    blurb: 'When the immune system overreacts or turns on the body. Regulatory T cells keep the peace.',
    color: '#fdba74',
    glow: 'rgba(253,186,116,0.5)',
    levels: [],
    ready: false,
  },
  {
    num: 5,
    name: 'Mixed Infections and Sepsis',
    blurb: 'Everything at once. Balance raw firepower against runaway inflammation.',
    color: '#67e8f9',
    glow: 'rgba(103,232,249,0.45)',
    levels: [],
    ready: false,
  },
];

export const LEVELS: LevelDef[] = [
  {
    id: '1-1',
    world: 1,
    num: 1,
    name: 'First Responders',
    organ: 'heart',
    organName: 'Heart',
    intro: 'Bacteria have slipped into the blood through a cut and are drifting towards the heart. Neutrophils are always first on the scene.',
    fact: 'Neutrophils make up more than half of your white blood cells, and your bone marrow makes about 100 billion of them every day.',
    roster: ['neutrophil'],
    newCells: ['neutrophil'],
    germs: ['bacteria'],
    paths: [{ pts: [[1700, 470], [1320, 430], [920, 525], [540, 470], [240, 495], [-80, 495]], hw: 158 }],
    startAtp: 75,
    income: 5,
    firstDelay: 14,
    waves: [
      w(12, [g('bacteria', 7, 2.5)]),
      w(12, [g('bacteria', 12, 1.8)]),
      w(13, [g('bacteria', 17, 1.35)]),
      w(14, [g('bacteria', 22, 1.05)]),
      w(0, [g('bacteria', 34, 0.6)], true),
    ],
    pressure: 1,
    toughness: 1,
  },
  {
    id: '1-2',
    world: 1,
    num: 2,
    name: 'Bladder Infection',
    organ: 'bladder',
    organName: 'Bladder',
    intro: 'E. coli is climbing towards the bladder. Macrophages are slower than neutrophils, but they can eat several germs at once and live much longer.',
    fact: 'Macrophage means "big eater". A single macrophage can swallow around 100 bacteria before it wears out.',
    roster: ['neutrophil', 'macrophage'],
    newCells: ['macrophage'],
    germs: ['bacteria'],
    paths: [{ pts: [[1700, 360], [1290, 330], [960, 560], [610, 610], [300, 480], [-80, 470]], hw: [140, 150, 160, 155, 145, 145] }],
    startAtp: 125,
    income: 6,
    firstDelay: 14,
    waves: [
      w(12, [g('bacteria', 7, 2.6)]),
      w(12, [g('bacteria', 10, 2.0)]),
      w(13, [g('bacteria', 14, 1.6)]),
      w(13, [g('bacteria', 10, 1.2), g('bacteria', 8, 1.2, 6)]),
      w(14, [g('bacteria', 18, 1.0)]),
      w(0, [g('bacteria', 30, 0.65)], true),
    ],
    pressure: 1,
    toughness: 1,
  },
  {
    id: '1-3',
    world: 1,
    num: 3,
    name: 'Kidney Infection',
    organ: 'kidney',
    organName: 'Kidney',
    intro: 'The infection has spread up to the kidney, and bacteria are arriving in dense swarms. Mast cells can slow a whole crowd at once.',
    fact: 'Mast cells release histamine, which makes blood vessels leaky and lets white blood cells squeeze out to where they are needed. Antihistamine medicines block it.',
    roster: ['neutrophil', 'macrophage', 'mast'],
    newCells: ['mast'],
    germs: ['bacteria'],
    paths: [{ pts: [[1700, 500], [1320, 500], [930, 470], [560, 505], [250, 500], [-80, 500]], hw: [125, 185, 215, 175, 135, 135] }],
    startAtp: 150,
    income: 6,
    firstDelay: 15,
    waves: [
      w(12, [g('bacteria', 11, 0.8)]),
      w(13, [g('bacteria', 16, 0.7)]),
      w(14, [g('bacteria', 14, 0.55), g('bacteria', 14, 0.55, 9)]),
      w(14, [g('bacteria', 23, 0.48)]),
      w(15, [g('bacteria', 18, 0.45), g('bacteria', 18, 0.45, 11)]),
      w(0, [g('bacteria', 50, 0.34)], true),
    ],
    pressure: 1,
    toughness: 1,
  },
  {
    id: '1-4',
    world: 1,
    num: 4,
    name: 'Pneumonia',
    organ: 'lungs',
    organName: 'Lungs',
    intro: 'Pneumococcus bacteria hide inside slippery sugar capsules that phagocytes slide off. Send a dendritic cell to grab their antigen, then B cells to coat them in antibodies.',
    fact: 'The pneumococcal vaccine works by teaching your B cells to make antibodies against the sugar capsule of Streptococcus pneumoniae.',
    roster: ['neutrophil', 'dendritic', 'bcell'],
    newCells: ['dendritic', 'bcell'],
    germs: ['bacteria', 'encapsulated'],
    paths: [
      { pts: [[1700, 300], [1380, 350], [1120, 495], [730, 520], [330, 495], [-80, 495]], hw: [125, 135, 165, 165, 150, 150] },
      { pts: [[1700, 720], [1380, 670], [1120, 495]], hw: [125, 135, 165], join: { path: 0, at: 2 } },
    ],
    startAtp: 175,
    income: 7,
    firstDelay: 16,
    waves: [
      w(12, [g('bacteria', 6, 2.2, 0, 0), g('encapsulated', 3, 3.5, 2, 1)]),
      w(13, [g('encapsulated', 7, 2.4, 0, 1), g('bacteria', 6, 2.0, 3, 0)]),
      w(14, [g('encapsulated', 9, 1.8, 0, 0), g('bacteria', 8, 1.6, 2, 1)]),
      w(14, [g('encapsulated', 10, 1.5, 0, 1), g('encapsulated', 6, 1.6, 4, 0)]),
      w(15, [g('bacteria', 12, 1.0, 0, 0), g('encapsulated', 10, 1.3, 3, 1)]),
      w(0, [g('encapsulated', 16, 0.9, 0, 0), g('encapsulated', 14, 0.9, 2, 1), g('bacteria', 12, 0.9, 6, 0)], true),
    ],
    pressure: 1,
    toughness: 1,
  },
  {
    id: '1-5',
    world: 1,
    num: 5,
    name: 'Food Poisoning',
    organ: 'intestines',
    organName: 'Intestines',
    intro: 'Staph bacteria are pumping out toxins that poison your immune cells. Antibodies neutralise toxins, and helper T cells make B cells far more productive.',
    fact: 'Some food poisoning is caused not by the bacteria themselves but by their toxins, which can survive cooking even after the bacteria are dead.',
    roster: ['neutrophil', 'macrophage', 'mast', 'dendritic', 'bcell', 'helperT'],
    newCells: ['helperT'],
    germs: ['bacteria', 'toxin', 'encapsulated'],
    paths: [{ pts: [[1700, 245], [1390, 285], [1190, 555], [890, 670], [620, 500], [300, 515], [-80, 515]], hw: [126, 130, 128, 118, 124, 135, 135] }],
    startAtp: 200,
    income: 7,
    firstDelay: 16,
    waves: [
      w(12, [g('bacteria', 6, 2.2), g('toxin', 2, 4.0, 4)]),
      w(13, [g('toxin', 4, 3.0), g('bacteria', 6, 1.8, 3)]),
      w(14, [g('toxin', 6, 2.4), g('encapsulated', 4, 2.6, 5)]),
      w(14, [g('bacteria', 9, 1.2), g('toxin', 6, 2.0, 4)]),
      w(15, [g('toxin', 7, 1.8), g('encapsulated', 5, 2.0, 4)]),
      w(0, [g('toxin', 9, 1.2), g('bacteria', 10, 1.0, 3), g('encapsulated', 6, 1.4, 8)], true),
    ],
    pressure: 1,
    toughness: 1,
  },
  {
    id: '1-6',
    world: 1,
    num: 6,
    name: 'Meningitis',
    organ: 'brain',
    organName: 'Brain',
    intro: 'Meningococcus is racing towards the brain from two directions at once. Use everything you have learned.',
    fact: 'Bacterial meningitis is a medical emergency. Vaccines against meningococcus and pneumococcus have made it far rarer.',
    roster: ['neutrophil', 'macrophage', 'mast', 'dendritic', 'bcell', 'helperT'],
    newCells: [],
    germs: ['encapsulated', 'bacteria', 'toxin'],
    paths: [
      { pts: [[1700, 225], [1330, 270], [960, 465], [620, 490], [300, 485], [-80, 485]], hw: [118, 125, 160, 160, 150, 150] },
      { pts: [[1700, 790], [1330, 745], [960, 465]], hw: [118, 125, 160], join: { path: 0, at: 2 } },
    ],
    startAtp: 225,
    income: 7,
    firstDelay: 16,
    waves: [
      w(12, [g('encapsulated', 4, 3.0, 0, 0), g('bacteria', 5, 2.4, 2, 1)]),
      w(13, [g('encapsulated', 5, 2.6, 0, 1), g('toxin', 3, 3.2, 3, 0)]),
      w(14, [g('encapsulated', 6, 2.0, 0, 0), g('encapsulated', 5, 2.0, 0, 1)]),
      w(14, [g('toxin', 6, 1.9, 0, 1), g('bacteria', 8, 1.3, 2, 0)]),
      w(15, [g('encapsulated', 8, 1.6, 0, 0), g('toxin', 5, 2.0, 3, 1), g('bacteria', 7, 1.3, 6, 1)]),
      w(15, [g('encapsulated', 9, 1.4, 0, 1), g('encapsulated', 7, 1.6, 4, 0)]),
      w(0, [g('encapsulated', 11, 1.1, 0, 0), g('toxin', 8, 1.2, 0, 1), g('bacteria', 11, 1.0, 5, 0), g('encapsulated', 8, 1.2, 8, 1)], true),
    ],
    pressure: 1,
    toughness: 1,
  },
];

/**
 * Turns one tuned "intensity" number into germ count and HP multipliers.
 * Harder levels mostly get tougher germs rather than more of them, so the screen stays readable.
 */
export function applyIntensity(level: LevelDef, intensity: number): LevelDef {
  return { ...level, ...splitIntensity(intensity) };
}

for (let i = 0; i < LEVELS.length; i++) {
  const id = LEVELS[i].id;
  const k = LEVEL_INTENSITY[id];
  if (k) LEVELS[i] = applyIntensity(LEVELS[i], k);
  if (DIFF_INTENSITY[id]) LEVELS[i] = { ...LEVELS[i], diffScale: { ...DIFF_INTENSITY[id] } };
}

export const LEVEL_BY_ID: Record<string, LevelDef> = Object.fromEntries(LEVELS.map((l) => [l.id, l]));

export function nextLevelId(id: string): string | null {
  const i = LEVELS.findIndex((l) => l.id === id);
  return i >= 0 && i + 1 < LEVELS.length ? LEVELS[i + 1].id : null;
}
