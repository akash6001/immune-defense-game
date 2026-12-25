// Procedural neon line-art for cells, germs and organs. Everything is drawn in code,
// so nothing is static: membranes wobble, granules jitter, flagella wave.
import type { CellType, GermType, OrganId } from '../core/types';
import { CELLS, GERMS } from '../data/content';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

export function rgba(hex: string, a: number): string {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
}

/** Tired cells fade towards this dark blue but keep a hint of their own colour, so they don't look like the grey tumour cells. */
const FADED = '#27304c';

/** Blends two #rrggbb colours: k = 0 gives a, k = 1 gives b. */
function mix(a: string, b: string, k: number): string {
  const p = parseInt(a.slice(1), 16);
  const q = parseInt(b.slice(1), 16);
  const ch = (s: number) => Math.round(((p >> s) & 255) * (1 - k) + ((q >> s) & 255) * k);
  return '#' + ((1 << 24) | (ch(16) << 16) | (ch(8) << 8) | ch(0)).toString(16).slice(1);
}

/** Smooth closed wobbly outline. */
function blob(ctx: Ctx, x: number, y: number, r: number, t: number, ph: number, amp: number, lobes = 3, n = 22) {
  const pts: [number, number][] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * TAU;
    const w =
      1 +
      amp * Math.sin(lobes * a + t * 1.7 + ph) +
      amp * 0.55 * Math.sin((lobes + 2) * a - t * 1.15 + ph * 1.7) +
      amp * 0.3 * Math.sin(2 * a + t * 0.6 + ph * 0.3);
    pts.push([x + Math.cos(a) * r * w, y + Math.sin(a) * r * w]);
  }
  ctx.beginPath();
  const m0x = (pts[n - 1][0] + pts[0][0]) / 2;
  const m0y = (pts[n - 1][1] + pts[0][1]) / 2;
  ctx.moveTo(m0x, m0y);
  for (let i = 0; i < n; i++) {
    const p = pts[i];
    const q = pts[(i + 1) % n];
    ctx.quadraticCurveTo(p[0], p[1], (p[0] + q[0]) / 2, (p[1] + q[1]) / 2);
  }
  ctx.closePath();
}

/** Neon stroke: faint wide halo plus a crisp line. */
function neon(ctx: Ctx, color: string, w: number, alpha = 1) {
  ctx.strokeStyle = rgba(color, 0.22 * alpha);
  ctx.lineWidth = w * 3.2;
  ctx.stroke();
  ctx.strokeStyle = rgba(color, 0.95 * alpha);
  ctx.lineWidth = w;
  ctx.stroke();
}

function dot(ctx: Ctx, x: number, y: number, r: number) {
  ctx.moveTo(x + r, y);
  ctx.arc(x, y, r, 0, TAU);
}

export interface CellLook {
  level?: number;
  flash?: number;
  carrying?: GermType | null;
  charge?: number; // 0..1 granule fullness for mast cells
  selected?: boolean;
  alpha?: number;
  /** A mast cell that lives in the tissue, armed with IgE against an allergen. */
  resident?: boolean;
  /** Inside a regulatory T cell's glow. */
  calm?: boolean;
  /** Exhaustion (killer T cells and NK cells): 0 fresh, 1 tired, 2 exhausted. The cell fades, moves less and holds fewer granules. */
  tired?: number;
  /** Direction a killer T cell's granules face (towards its target). */
  aim?: number;
}

/** Height and widths of a tired cell's tag, without and with its word. */
export const TAG_H = 17;
export const TAG_W = 26;
export const TAG_WORD_W = 92;

/**
 * The tag under a tired cell, centred on (0, 0): a battery on a dark pill. One bar is left when the
 * cell is tired; it is empty, with the word "exhausted" beside it if there is room, when it is exhausted.
 */
export function drawTiredTag(ctx: Ctx, stage: 1 | 2, word: boolean) {
  const col = stage === 2 ? '#ff9a76' : '#ffd166';
  const w = word ? TAG_WORD_W : TAG_W;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(-w / 2, -TAG_H / 2, w, TAG_H, TAG_H / 2);
  ctx.fillStyle = 'rgba(4,9,24,0.9)';
  ctx.fill();
  ctx.strokeStyle = rgba(col, 0.9);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  const x = word ? -w / 2 + 7 : -7;
  ctx.beginPath();
  ctx.roundRect(x, -4, 12, 8, 2);
  ctx.strokeStyle = col;
  ctx.lineWidth = 1.4;
  ctx.stroke();
  ctx.fillStyle = col;
  ctx.fillRect(x + 13, -1.8, 1.8, 3.6);
  if (stage === 1) ctx.fillRect(x + 1.8, -2.2, 3, 4.4);
  if (word) {
    ctx.font = '700 11.5px ui-rounded, "Nunito", system-ui, sans-serif';
    ctx.textAlign = 'left';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = '#fff1ea';
    ctx.fillText('exhausted', x + 19, 0.8, w - 32);
  }
  ctx.restore();
}

export function drawCell(ctx: Ctx, type: CellType, x: number, y: number, r: number, t: number, ph: number, look: CellLook = {}) {
  const tired = look.tired ?? 0;
  const col = tired ? mix(CELLS[type].color, FADED, tired > 1 ? 0.42 : 0.24) : CELLS[type].color;
  const alpha = look.alpha ?? 1;
  ctx.save();
  ctx.globalAlpha = alpha;
  switch (type) {
    case 'neutrophil': {
      blob(ctx, x, y, r, t, ph, 0.055, 3);
      ctx.fillStyle = rgba(col, 0.13);
      ctx.fill();
      neon(ctx, col, 1.8);
      // multi-lobed nucleus
      const rot = t * 0.35 + ph;
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = rot + (i * TAU) / 3;
        dot(ctx, x + Math.cos(a) * r * 0.3, y + Math.sin(a) * r * 0.3, r * (0.26 + 0.03 * Math.sin(t * 2 + i)));
      }
      ctx.fillStyle = rgba(col, 0.28);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = ph * 3 + i * 1.7 + Math.sin(t * 1.3 + i) * 0.3;
        const d = r * (0.62 + 0.1 * Math.sin(t * 2.1 + i * 2));
        dot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.06);
      }
      ctx.fillStyle = rgba(col, 0.85);
      ctx.fill();
      break;
    }
    case 'macrophage': {
      blob(ctx, x, y, r, t * 0.8, ph, 0.12, 3, 26);
      ctx.fillStyle = rgba(col, 0.12);
      ctx.fill();
      neon(ctx, col, 2);
      ctx.beginPath();
      ctx.ellipse(x + r * 0.22, y - r * 0.12, r * 0.3, r * 0.22, Math.sin(t * 0.4 + ph) * 0.4, 0, TAU);
      ctx.fillStyle = rgba(col, 0.3);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = ph + i * 2.2 + t * 0.2;
        dot(ctx, x + Math.cos(a) * r * 0.5, y + Math.sin(a) * r * 0.5, r * 0.09);
      }
      ctx.strokeStyle = rgba(col, 0.6);
      ctx.lineWidth = 1;
      ctx.stroke();
      break;
    }
    case 'mast': {
      blob(ctx, x, y, r, t, ph, 0.05, 5);
      ctx.fillStyle = rgba(col, 0.12);
      ctx.fill();
      neon(ctx, col, 1.8);
      const charge = Math.max(0, Math.min(1, look.charge ?? 1));
      // granules empty out with every histamine burst
      const n = Math.round(4 + 12 * charge);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996 + ph;
        const d = r * 0.72 * Math.sqrt((i + 0.5) / n);
        const j = Math.sin(t * 3 + i * 1.3) * r * 0.03;
        dot(ctx, x + Math.cos(a) * d + j, y + Math.sin(a) * d - j, r * 0.11);
      }
      ctx.fillStyle = rgba('#7a3d0a', 0.55 + 0.35 * charge);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.35 + 0.6 * charge);
      ctx.lineWidth = 1;
      ctx.stroke();
      if (look.resident) {
        // armed with IgE antibodies against the allergen: Y shapes all over the surface
        ctx.beginPath();
        const ny = 9;
        for (let i = 0; i < ny; i++) {
          const a = ph * 0.4 + (i * TAU) / ny + Math.sin(t * 0.9 + i) * 0.05;
          const c = Math.cos(a);
          const s = Math.sin(a);
          const r0 = r * 1.02;
          const r1 = r * 1.2;
          const arm = r * 0.14;
          ctx.moveTo(x + c * r0, y + s * r0);
          ctx.lineTo(x + c * r1, y + s * r1);
          ctx.moveTo(x + c * r1, y + s * r1);
          ctx.lineTo(x + Math.cos(a + 0.42) * (r1 + arm), y + Math.sin(a + 0.42) * (r1 + arm));
          ctx.moveTo(x + c * r1, y + s * r1);
          ctx.lineTo(x + Math.cos(a - 0.42) * (r1 + arm), y + Math.sin(a - 0.42) * (r1 + arm));
        }
        ctx.lineCap = 'round';
        ctx.strokeStyle = rgba(GERMS.pollen.color, look.calm ? 0.35 : 0.85);
        ctx.lineWidth = 1.3;
        ctx.stroke();
      }
      break;
    }
    case 'dendritic': {
      const arms = 6;
      ctx.beginPath();
      for (let i = 0; i < arms; i++) {
        const a = ph + (i * TAU) / arms + Math.sin(t * 0.7 + i) * 0.15;
        const len = r * (1.55 + 0.15 * Math.sin(t * 1.1 + i * 1.7));
        const sway = Math.sin(t * 1.6 + i * 2.1) * 0.35;
        const ex = x + Math.cos(a) * len;
        const ey = y + Math.sin(a) * len;
        const cx1 = x + Math.cos(a + sway) * len * 0.55;
        const cy1 = y + Math.sin(a + sway) * len * 0.55;
        ctx.moveTo(x + Math.cos(a) * r * 0.4, y + Math.sin(a) * r * 0.4);
        ctx.quadraticCurveTo(cx1, cy1, ex, ey);
        // forked tip
        const fa = a + sway * 0.6;
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + Math.cos(fa + 0.6) * r * 0.32, ey + Math.sin(fa + 0.6) * r * 0.32);
        ctx.moveTo(ex, ey);
        ctx.lineTo(ex + Math.cos(fa - 0.6) * r * 0.32, ey + Math.sin(fa - 0.6) * r * 0.32);
      }
      ctx.lineCap = 'round';
      neon(ctx, col, 1.7);
      blob(ctx, x, y, r * 0.5, t, ph, 0.08, 3, 14);
      ctx.fillStyle = rgba(col, 0.3);
      ctx.fill();
      neon(ctx, col, 1.5);
      if (look.carrying) {
        const gc = GERMS[look.carrying].color;
        ctx.beginPath();
        dot(ctx, x, y, r * (0.22 + 0.05 * Math.sin(t * 6)));
        ctx.fillStyle = rgba(gc, 0.9);
        ctx.fill();
        ctx.strokeStyle = rgba('#ffffff', 0.8);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      break;
    }
    case 'bcell': {
      const plasma = (look.level ?? 1) >= 2;
      blob(ctx, x, y, r, t, ph, 0.04, 4);
      ctx.fillStyle = rgba(col, 0.13);
      ctx.fill();
      neon(ctx, col, 1.8);
      ctx.beginPath();
      if (plasma) {
        ctx.ellipse(x - r * 0.25, y + r * 0.05, r * 0.38, r * 0.34, 0, 0, TAU);
      } else dot(ctx, x, y, r * 0.55);
      ctx.fillStyle = rgba(col, 0.25);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      if (plasma) {
        ctx.beginPath();
        for (let k = 0; k < 3; k++) ctx.arc(x - r * 0.1, y, r * (0.55 + k * 0.12), -0.9, 0.9);
        ctx.strokeStyle = rgba(col, 0.45);
        ctx.lineWidth = 1;
        ctx.stroke();
      }
      // Y-shaped B cell receptors
      ctx.beginPath();
      const ny = 8;
      for (let i = 0; i < ny; i++) {
        const a = ph * 0.3 + (i * TAU) / ny + Math.sin(t * 0.8 + i) * 0.05;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const r0 = r * 1.02;
        const r1 = r * 1.22;
        ctx.moveTo(x + c * r0, y + s * r0);
        ctx.lineTo(x + c * r1, y + s * r1);
        const arm = r * 0.16;
        ctx.moveTo(x + c * r1, y + s * r1);
        ctx.lineTo(x + Math.cos(a + 0.45) * (r1 + arm), y + Math.sin(a + 0.45) * (r1 + arm));
        ctx.moveTo(x + c * r1, y + s * r1);
        ctx.lineTo(x + Math.cos(a - 0.45) * (r1 + arm), y + Math.sin(a - 0.45) * (r1 + arm));
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    }
    case 'helperT': {
      blob(ctx, x, y, r, t, ph, 0.035, 6);
      ctx.fillStyle = rgba(col, 0.13);
      ctx.fill();
      neon(ctx, col, 1.8);
      ctx.beginPath();
      dot(ctx, x + Math.sin(t * 0.5 + ph) * r * 0.05, y, r * 0.6);
      ctx.fillStyle = rgba(col, 0.25);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      const nv = 16;
      for (let i = 0; i < nv; i++) {
        const a = (i * TAU) / nv + ph;
        const l = r * (1.13 + 0.07 * Math.sin(t * 3 + i * 1.9));
        ctx.moveTo(x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(col, 0.75);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      break;
    }
    case 'killerT': {
      blob(ctx, x, y, r, t, ph, 0.045, 5);
      ctx.fillStyle = rgba(col, 0.13);
      ctx.fill();
      neon(ctx, col, 1.8);
      // granules gather on the side facing its target
      const ga = look.aim ?? ph + t * 0.25;
      ctx.beginPath();
      dot(ctx, x - Math.cos(ga) * r * 0.16, y - Math.sin(ga) * r * 0.16, r * 0.5);
      ctx.fillStyle = rgba(col, 0.24);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      const gn = 5 - 2 * tired;
      for (let i = 0; i < gn; i++) {
        const a = ga + (i - (gn - 1) / 2) * 0.32;
        const d = r * (0.66 + 0.04 * Math.sin(t * 4 + i));
        dot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.11);
      }
      ctx.fillStyle = rgba('#ffd6e0', 0.9);
      ctx.fill();
      // T cell receptors
      ctx.beginPath();
      const nv = 12;
      for (let i = 0; i < nv; i++) {
        const a = (i * TAU) / nv + ph;
        const l = r * (1.16 - 0.04 * tired + (0.06 - 0.02 * tired) * Math.sin(t * 3 + i * 1.7));
        ctx.moveTo(x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(col, 0.8);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      break;
    }
    case 'nk': {
      blob(ctx, x, y, r, t, ph, 0.06, 4);
      ctx.fillStyle = rgba(col, 0.12);
      ctx.fill();
      neon(ctx, col, 1.8);
      // kidney-shaped nucleus
      ctx.beginPath();
      ctx.ellipse(x - r * 0.18, y, r * 0.42, r * 0.3, ph + Math.sin(t * 0.5) * 0.2, 0.5, TAU - 0.5);
      ctx.fillStyle = rgba(col, 0.25);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // lots of granules
      ctx.beginPath();
      for (let i = 0; i < 9 - 3 * tired; i++) {
        const a = ph * 2 + i * 2.4;
        const d = r * (0.45 + 0.22 * ((i * 0.37) % 1)) + Math.sin(t * 2.4 + i) * r * 0.03;
        dot(ctx, x + Math.cos(a) * d, y + Math.sin(a) * d, r * 0.08);
      }
      ctx.fillStyle = rgba('#fbd5ff', 0.85);
      ctx.fill();
      // receptors that feel for the ID badges on other cells
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = ph + (i * TAU) / 7 + Math.sin(t * 0.9 + i) * 0.1;
        const l = r * (1.28 - 0.06 * tired + (0.05 - 0.02 * tired) * Math.sin(t * 2.6 + i * 2));
        ctx.moveTo(x + Math.cos(a) * r * 1.02, y + Math.sin(a) * r * 1.02);
        ctx.lineTo(x + Math.cos(a) * l, y + Math.sin(a) * l);
        dot(ctx, x + Math.cos(a) * (l + r * 0.08), y + Math.sin(a) * (l + r * 0.08), r * 0.08);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    }
    case 'eosinophil': {
      blob(ctx, x, y, r, t, ph, 0.05, 4);
      ctx.fillStyle = rgba(col, 0.12);
      ctx.fill();
      neon(ctx, col, 1.8);
      const charge = Math.max(0, Math.min(1, look.charge ?? 1));
      // big orange granules, used up with every blast
      const n = Math.round(4 + 12 * charge);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = i * 2.39996 + ph * 1.3;
        const d = r * 0.74 * Math.sqrt((i + 0.5) / 16);
        const j = Math.sin(t * 3.2 + i * 1.1) * r * 0.03;
        dot(ctx, x + Math.cos(a) * d + j, y + Math.sin(a) * d - j, r * 0.12);
      }
      ctx.fillStyle = rgba('#ff5a2e', 0.45 + 0.4 * charge);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.4 + 0.5 * charge);
      ctx.lineWidth = 1;
      ctx.stroke();
      // two-lobed nucleus on top
      const na = ph + Math.sin(t * 0.4) * 0.3;
      const ox = Math.cos(na) * r * 0.26;
      const oy = Math.sin(na) * r * 0.26;
      ctx.beginPath();
      dot(ctx, x - ox, y - oy, r * 0.25);
      dot(ctx, x + ox, y + oy, r * 0.25);
      ctx.fillStyle = rgba('#7c5cff', 0.35);
      ctx.fill();
      ctx.strokeStyle = rgba('#c4b5fd', 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      break;
    }
    case 'treg': {
      // a slow, soothing halo
      ctx.save();
      ctx.setLineDash([3, 6]);
      ctx.lineDashOffset = -t * 6;
      ctx.beginPath();
      ctx.arc(x, y, r * (1.38 + 0.05 * Math.sin(t * 1.4 + ph)), 0, TAU);
      ctx.strokeStyle = rgba(col, 0.55);
      ctx.lineWidth = 1.4;
      ctx.stroke();
      ctx.restore();
      blob(ctx, x, y, r, t * 0.7, ph, 0.03, 6);
      ctx.fillStyle = rgba(col, 0.13);
      ctx.fill();
      neon(ctx, col, 1.8);
      ctx.beginPath();
      dot(ctx, x, y, r * 0.56);
      ctx.fillStyle = rgba(col, 0.22);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // calming signals drifting out
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const k = (t * 0.35 + i / 3 + ph) % 1;
        ctx.moveTo(x + r * (0.2 + 1.1 * k) + 1, y - r * 0.2 - r * 0.9 * k);
        ctx.arc(x + r * (0.2 + 1.1 * k), y - r * 0.2 - r * 0.9 * k, 1.6, 0, TAU);
      }
      ctx.fillStyle = rgba(col, 0.7);
      ctx.fill();
      break;
    }
  }
  if (look.flash && look.flash > 0) {
    ctx.beginPath();
    dot(ctx, x, y, r * 1.05);
    ctx.fillStyle = `rgba(255,90,90,${Math.min(0.5, look.flash * 3)})`;
    ctx.fill();
  }
  ctx.restore();
}

export interface GermLook {
  angle?: number;
  flash?: number;
  opsonized?: boolean;
  neutralized?: boolean;
  slowed?: boolean;
  alpha?: number;
  scale?: number;
  /** The germ inside an infected cell (or red blood cell). */
  src?: GermType | null;
  /** 0..1: how close an infected cell is to bursting. */
  ripe?: number;
  /** 0..1: how far a mould has grown. */
  growth?: number;
  /** A rogue T cell switched off by a regulatory T cell. */
  suppressed?: boolean;
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function hexagon(ctx: Ctx, cx: number, cy: number, r: number, rot: number) {
  ctx.beginPath();
  for (let i = 0; i < 6; i++) {
    const a = rot + (i * TAU) / 6;
    if (i === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
    else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
  }
  ctx.closePath();
}

const BADGE = '#e8fbff';

/**
 * MHC-I "ID badges" on the surface of one of your own cells. Each holds up a scrap of the
 * proteins inside the cell (`pep`), so killer T cells can check it. With `pep` null the
 * badges have been pulled down and only empty sockets are left.
 */
function badges(ctx: Ctx, r: number, t: number, ph: number, pep: string | null, col: string) {
  const n = 6;
  const pos: number[] = [];
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const a = ph + (i * TAU) / n + Math.sin(t * 0.7 + i * 1.3) * 0.05;
    const c = Math.cos(a);
    const s = Math.sin(a);
    const r1 = r * (pep ? 1.24 : 1.12);
    ctx.moveTo(c * r, s * r);
    ctx.lineTo(c * r1, s * r1);
    const cx = c * (r1 + r * 0.1);
    const cy = s * (r1 + r * 0.1);
    pos.push(cx, cy);
    if (pep) {
      ctx.moveTo(cx + Math.cos(a + Math.PI / 2) * r * 0.12, cy + Math.sin(a + Math.PI / 2) * r * 0.12);
      ctx.arc(cx, cy, r * 0.12, a + Math.PI / 2, a + Math.PI * 1.5);
    }
  }
  ctx.lineCap = 'round';
  ctx.strokeStyle = pep ? rgba(BADGE, 0.85) : rgba(col, 0.35);
  ctx.lineWidth = 1.2;
  ctx.stroke();
  ctx.beginPath();
  for (let i = 0; i < pos.length; i += 2) dot(ctx, pos[i], pos[i + 1], r * 0.07);
  if (pep) {
    ctx.fillStyle = rgba(pep, 0.95);
    ctx.fill();
  } else {
    ctx.strokeStyle = rgba(col, 0.35);
    ctx.lineWidth = 1;
    ctx.stroke();
  }
}

function pill(ctx: Ctx, len: number, wid: number) {
  const h = wid / 2;
  const l = len / 2 - h;
  ctx.beginPath();
  ctx.moveTo(-l, -h);
  ctx.lineTo(l, -h);
  ctx.arc(l, 0, h, -Math.PI / 2, Math.PI / 2);
  ctx.lineTo(-l, h);
  ctx.arc(-l, 0, h, Math.PI / 2, (3 * Math.PI) / 2);
  ctx.closePath();
}

export function drawGerm(ctx: Ctx, type: GermType, x: number, y: number, r: number, t: number, ph: number, look: GermLook = {}) {
  const col = GERMS[type].color;
  const sc = look.scale ?? 1;
  ctx.save();
  ctx.globalAlpha = look.alpha ?? 1;
  ctx.translate(x, y);
  ctx.scale(sc, sc);
  const ang = (look.angle ?? Math.PI) + Math.sin(t * 2.2 + ph) * 0.12;
  ctx.rotate(ang);
  // body points along +x (direction of travel); tail at -x
  switch (type) {
    case 'bacteria': {
      // flagellum
      ctx.beginPath();
      const L = r * 1.1;
      ctx.moveTo(-L, 0);
      for (let i = 1; i <= 12; i++) {
        const u = i / 12;
        ctx.lineTo(-L - u * r * 1.9, Math.sin(u * 9 - t * 12 + ph) * r * 0.28 * u);
      }
      ctx.strokeStyle = rgba(col, 0.75);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      pill(ctx, r * 2.3, r * 1.15);
      ctx.fillStyle = rgba(col, 0.16);
      ctx.fill();
      neon(ctx, col, 1.7);
      // nucleoid squiggle
      ctx.beginPath();
      for (let i = 0; i <= 10; i++) {
        const u = i / 10;
        const px = -r * 0.6 + u * r * 1.2;
        const py = Math.sin(u * 10 + t * 2 + ph) * r * 0.18;
        if (i === 0) ctx.moveTo(px, py);
        else ctx.lineTo(px, py);
      }
      ctx.strokeStyle = rgba(col, 0.8);
      ctx.lineWidth = 1;
      ctx.stroke();
      break;
    }
    case 'encapsulated': {
      // slippery capsule (dashed, slowly turning) around a lancet-shaped diplococcus
      ctx.save();
      ctx.setLineDash([4, 4]);
      ctx.lineDashOffset = -t * 8;
      pill(ctx, r * 2.7, r * 1.9);
      ctx.fillStyle = rgba(col, 0.07);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.55);
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.restore();
      ctx.beginPath();
      ctx.ellipse(-r * 0.42, 0, r * 0.48, r * 0.38, 0, 0, TAU);
      ctx.moveTo(r * 0.9, 0);
      ctx.ellipse(r * 0.42, 0, r * 0.48, r * 0.38, 0, 0, TAU);
      ctx.fillStyle = rgba(col, 0.2);
      ctx.fill();
      neon(ctx, col, 1.5);
      break;
    }
    case 'toxin': {
      // grape-like cluster of cocci (Staphylococcus)
      const cocci: [number, number][] = [
        [-r * 0.35, -r * 0.3],
        [r * 0.35, -r * 0.3],
        [0, r * 0.32],
        [r * 0.62, r * 0.32],
      ];
      ctx.beginPath();
      for (const [cx, cy] of cocci) dot(ctx, cx, cy, r * 0.42);
      ctx.fillStyle = rgba(col, 0.18);
      ctx.fill();
      neon(ctx, col, 1.5);
      if (!look.neutralized) {
        ctx.beginPath();
        for (let i = 0; i < 6; i++) {
          const a = ph + i * 1.05 + t * 0.7;
          const d = r * (1.25 + ((t * 0.6 + i * 0.37) % 1) * 0.9);
          dot(ctx, Math.cos(a) * d, Math.sin(a) * d, r * 0.1);
        }
        ctx.fillStyle = rgba('#ffcf5c', 0.85);
        ctx.fill();
      }
      break;
    }
    case 'virus': {
      const R = r * 0.8;
      const rot = ph + t * 0.4;
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8 + rot;
        ctx.moveTo(Math.cos(a) * R, Math.sin(a) * R);
        ctx.lineTo(Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3);
      }
      ctx.strokeStyle = rgba(col, 0.8);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 8; i++) {
        const a = (i * TAU) / 8 + rot;
        dot(ctx, Math.cos(a) * r * 1.38, Math.sin(a) * r * 1.38, r * 0.14);
      }
      ctx.fillStyle = rgba(col, 0.9);
      ctx.fill();
      hexagon(ctx, 0, 0, R, rot);
      ctx.fillStyle = rgba(col, 0.2);
      ctx.fill();
      neon(ctx, col, 1.4);
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = rot + (k * TAU) / 3;
        ctx.moveTo(0, 0);
        ctx.lineTo(Math.cos(a) * R, Math.sin(a) * R);
      }
      ctx.strokeStyle = rgba(col, 0.5);
      ctx.lineWidth = 0.9;
      ctx.stroke();
      break;
    }
    case 'flu':
    case 'fluDrift': {
      const drift = type === 'fluDrift';
      const R = r * 0.84;
      ctx.beginPath();
      dot(ctx, 0, 0, R);
      ctx.fillStyle = rgba(col, 0.16);
      ctx.fill();
      neon(ctx, col, 1.4);
      // surface spikes; a drifted strain's spikes have changed shape
      const n = 14;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + ph;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const l = r * (1.2 + 0.05 * Math.sin(t * 5 + i));
        ctx.moveTo(c * R, s * R);
        ctx.lineTo(c * l, s * l);
        if (i % 2 === 0 && !drift) {
          ctx.moveTo(c * l + Math.cos(a + 1.57) * r * 0.12, s * l + Math.sin(a + 1.57) * r * 0.12);
          ctx.lineTo(c * l + Math.cos(a - 1.57) * r * 0.12, s * l + Math.sin(a - 1.57) * r * 0.12);
        }
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + ph;
        const c = Math.cos(a);
        const s = Math.sin(a);
        const l = r * (1.2 + 0.05 * Math.sin(t * 5 + i));
        if (i % 2 === 1) dot(ctx, c * (l + r * 0.08), s * (l + r * 0.08), r * 0.1);
        else if (drift) {
          ctx.moveTo(c * (l + r * 0.2), s * (l + r * 0.2));
          ctx.lineTo(c * l + Math.cos(a + 1.57) * r * 0.12, s * l + Math.sin(a + 1.57) * r * 0.12);
          ctx.lineTo(c * l + Math.cos(a - 1.57) * r * 0.12, s * l + Math.sin(a - 1.57) * r * 0.12);
          ctx.closePath();
        }
      }
      ctx.fillStyle = rgba(col, 0.9);
      ctx.fill();
      // the eight RNA segments inside
      ctx.beginPath();
      for (let k = 0; k < 4; k++) {
        const a = ph * 2 + k * 1.6;
        const cx = Math.cos(a) * R * 0.35;
        const cy = Math.sin(a) * R * 0.35;
        ctx.moveTo(cx - R * 0.2, cy);
        ctx.quadraticCurveTo(cx, cy + Math.sin(t * 3 + k) * R * 0.2, cx + R * 0.2, cy);
      }
      ctx.strokeStyle = rgba(col, 0.6);
      ctx.lineWidth = 1;
      ctx.stroke();
      break;
    }
    case 'herpes': {
      ctx.beginPath();
      dot(ctx, 0, 0, r * 0.95);
      ctx.fillStyle = rgba(col, 0.1);
      ctx.fill();
      neon(ctx, col, 1.3);
      ctx.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = (i * TAU) / 6 + ph + 0.3;
        ctx.moveTo(Math.cos(a) * r * 0.95, Math.sin(a) * r * 0.95);
        ctx.lineTo(Math.cos(a) * r * 1.25, Math.sin(a) * r * 1.25);
      }
      ctx.strokeStyle = rgba(col, 0.8);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      hexagon(ctx, 0, 0, r * 0.55, ph + t * 0.3);
      ctx.fillStyle = rgba(col, 0.25);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.95);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      dot(ctx, 0, 0, r * 0.2);
      ctx.fillStyle = rgba(col, 0.8);
      ctx.fill();
      break;
    }
    case 'hiv': {
      ctx.beginPath();
      dot(ctx, 0, 0, r * 0.9);
      ctx.fillStyle = rgba(col, 0.14);
      ctx.fill();
      neon(ctx, col, 1.4);
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i * TAU) / 7 + ph;
        ctx.moveTo(Math.cos(a) * r * 0.9, Math.sin(a) * r * 0.9);
        ctx.lineTo(Math.cos(a) * r * 1.2, Math.sin(a) * r * 1.2);
      }
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 7; i++) {
        const a = (i * TAU) / 7 + ph;
        dot(ctx, Math.cos(a) * r * 1.3, Math.sin(a) * r * 1.3, r * 0.13);
      }
      ctx.fillStyle = rgba(col, 0.9);
      ctx.fill();
      // its cone-shaped core
      ctx.beginPath();
      ctx.moveTo(-r * 0.45, -r * 0.13);
      ctx.lineTo(r * 0.45, -r * 0.34);
      ctx.lineTo(r * 0.45, r * 0.34);
      ctx.lineTo(-r * 0.45, r * 0.13);
      ctx.closePath();
      ctx.fillStyle = rgba(col, 0.3);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1.1;
      ctx.stroke();
      break;
    }
    case 'infected':
    case 'hidden': {
      const hidden = type === 'hidden';
      const ripe = clamp01(look.ripe ?? 0);
      const pulse = ripe > 0.6 ? 0.05 * Math.sin(t * 9 + ph) * ((ripe - 0.6) / 0.4) : 0;
      const R = r * (1 + 0.12 * ripe + pulse);
      blob(ctx, 0, 0, R, t * 0.5, ph, 0.05, 4);
      ctx.fillStyle = rgba(col, 0.14);
      ctx.fill();
      if (hidden) ctx.setLineDash([5, 4]);
      neon(ctx, col, 1.6);
      ctx.setLineDash([]);
      ctx.beginPath();
      dot(ctx, -R * 0.38, R * 0.1, R * 0.3);
      ctx.fillStyle = rgba(col, 0.2);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.6);
      ctx.lineWidth = 1;
      ctx.stroke();
      // new viruses piling up inside
      const vc = look.src ? GERMS[look.src].color : col;
      const n = 2 + Math.round(ripe * 5);
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = ph * 3 + i * 2.4 + Math.sin(t * 1.5 + i) * 0.1;
        const d = R * (0.12 + 0.48 * ((i * 0.61 + 0.2) % 1));
        dot(ctx, R * 0.12 + Math.cos(a) * d * 0.8, Math.sin(a) * d, R * 0.1);
      }
      ctx.fillStyle = rgba(vc, 0.9);
      ctx.fill();
      badges(ctx, R, t, ph, hidden ? null : vc, col);
      break;
    }
    case 'yeast': {
      const bud = 0.36 + 0.08 * Math.sin(t * 0.7 + ph);
      ctx.beginPath();
      ctx.ellipse(-r * 1.02, r * 0.12, r * bud * 1.15, r * bud, 0.3, 0, TAU);
      ctx.fillStyle = rgba(col, 0.14);
      ctx.fill();
      neon(ctx, col, 1.3);
      ctx.beginPath();
      ctx.ellipse(0, 0, r * (1 + Math.sin(t * 1.3 + ph) * 0.03), r * 0.8, 0, 0, TAU);
      ctx.fillStyle = rgba(col, 0.16);
      ctx.fill();
      neon(ctx, col, 1.6);
      // thick cell wall
      ctx.beginPath();
      ctx.ellipse(0, 0, r * 0.84, r * 0.64, 0, 0, TAU);
      ctx.strokeStyle = rgba(col, 0.45);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      dot(ctx, r * 0.28, -r * 0.1, r * 0.2);
      ctx.fillStyle = rgba(col, 0.4);
      ctx.fill();
      ctx.beginPath();
      dot(ctx, -r * 0.25, r * 0.14, r * 0.26);
      ctx.strokeStyle = rgba(col, 0.55);
      ctx.stroke();
      break;
    }
    case 'spore': {
      ctx.beginPath();
      const n = 14;
      for (let i = 0; i <= n; i++) {
        const a = (i * TAU) / n + ph;
        const rr = r * (i % 2 === 0 ? 1.12 : 0.92);
        if (i === 0) ctx.moveTo(Math.cos(a) * rr, Math.sin(a) * rr);
        else ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
      }
      ctx.closePath();
      ctx.fillStyle = rgba(col, 0.25);
      ctx.fill();
      neon(ctx, col, 1.2);
      ctx.beginPath();
      dot(ctx, 0, 0, r * 0.35);
      ctx.fillStyle = rgba(col, 0.6);
      ctx.fill();
      break;
    }
    case 'hyphae': {
      // branching threads growing out of the vessel wall (the wall is at -x)
      const grow = clamp01(look.growth ?? 0.5);
      const k = 0.6 + 0.4 * grow;
      const segs: number[] = [];
      const tips: number[] = [];
      const branch = (x0: number, y0: number, a: number, len: number, depth: number) => {
        const sway = Math.sin(t * 0.9 + ph + depth * 1.7 + x0 * 0.05) * 0.08;
        const x1 = x0 + Math.cos(a + sway) * len;
        const y1 = y0 + Math.sin(a + sway) * len;
        segs.push(x0, y0, x1, y1);
        if (depth < 3) {
          branch(x1, y1, a + 0.5, len * 0.72, depth + 1);
          branch(x1, y1, a - 0.45, len * 0.72, depth + 1);
        } else tips.push(x1, y1);
      };
      branch(-r * 0.9, 0, 0, r * 0.85 * k, 0);
      branch(-r * 0.9, r * 0.42, 0.55, r * 0.62 * k, 1);
      branch(-r * 0.9, -r * 0.42, -0.55, r * 0.62 * k, 1);
      ctx.beginPath();
      ctx.ellipse(-r * 0.92, 0, r * 0.22, r * 0.7, 0, 0, TAU);
      ctx.fillStyle = rgba(col, 0.18);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.6);
      ctx.lineWidth = 1;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < segs.length; i += 4) {
        ctx.moveTo(segs[i], segs[i + 1]);
        ctx.lineTo(segs[i + 2], segs[i + 3]);
      }
      ctx.lineCap = 'round';
      ctx.strokeStyle = rgba(col, 0.2);
      ctx.lineWidth = 10;
      ctx.stroke();
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 5;
      ctx.stroke();
      ctx.strokeStyle = '#0b1c40';
      ctx.lineWidth = 2.4;
      ctx.stroke();
      // cross-walls along each thread
      ctx.beginPath();
      for (let i = 0; i < segs.length; i += 4) {
        const mx = (segs[i] + segs[i + 2]) / 2;
        const my = (segs[i + 1] + segs[i + 3]) / 2;
        const dx = segs[i + 2] - segs[i];
        const dy = segs[i + 3] - segs[i + 1];
        const l = Math.hypot(dx, dy) || 1;
        ctx.moveTo(mx - (dy / l) * 2.6, my + (dx / l) * 2.6);
        ctx.lineTo(mx + (dy / l) * 2.6, my - (dx / l) * 2.6);
      }
      ctx.strokeStyle = rgba(col, 0.8);
      ctx.lineWidth = 1;
      ctx.stroke();
      if (grow > 0.4) {
        ctx.beginPath();
        for (let i = 0; i < tips.length; i += 2) dot(ctx, tips[i], tips[i + 1], 2.6);
        ctx.fillStyle = rgba(GERMS.spore.color, 0.35 + 0.6 * (grow - 0.4) / 0.6);
        ctx.fill();
      }
      break;
    }
    case 'fluke': {
      // a flatworm, far too big to swallow, with a sucker at each end of its belly
      const N = 18;
      const sx: number[] = [];
      const sy: number[] = [];
      for (let i = 0; i <= N; i++) {
        const u = i / N;
        sx.push(-r * 1.25 + u * r * 2.5);
        sy.push(Math.sin(u * 5 - t * 3.2 + ph) * r * 0.16 * (1 - u * 0.6));
      }
      const wid = (u: number) => r * (0.1 + 0.3 * Math.sin(Math.PI * (0.08 + 0.84 * u)));
      const side = (sgn: number, out: number[]) => {
        for (let i = 0; i <= N; i++) {
          const a = Math.max(0, i - 1);
          const b = Math.min(N, i + 1);
          const dx = sx[b] - sx[a];
          const dy = sy[b] - sy[a];
          const l = Math.hypot(dx, dy) || 1;
          const w = wid(i / N) * sgn;
          out.push(sx[i] - (dy / l) * w, sy[i] + (dx / l) * w);
        }
      };
      const L: number[] = [];
      const Rr: number[] = [];
      side(1, L);
      side(-1, Rr);
      ctx.beginPath();
      ctx.moveTo(L[0], L[1]);
      for (let i = 2; i < L.length; i += 2) ctx.lineTo(L[i], L[i + 1]);
      ctx.quadraticCurveTo(sx[N] + r * 0.22, sy[N], Rr[Rr.length - 2], Rr[Rr.length - 1]);
      for (let i = Rr.length - 4; i >= 0; i -= 2) ctx.lineTo(Rr[i], Rr[i + 1]);
      ctx.closePath();
      ctx.fillStyle = rgba(col, 0.16);
      ctx.fill();
      neon(ctx, col, 1.8);
      // gut
      ctx.beginPath();
      for (let i = 3; i <= N - 3; i++) {
        if (i === 3) ctx.moveTo(sx[i], sy[i]);
        else ctx.lineTo(sx[i], sy[i]);
      }
      ctx.strokeStyle = rgba(col, 0.45);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // oral and ventral suckers
      ctx.beginPath();
      dot(ctx, sx[N] - r * 0.08, sy[N], r * 0.12);
      const vi = Math.round(N * 0.72);
      dot(ctx, sx[vi], sy[vi], r * 0.14);
      ctx.fillStyle = rgba(col, 0.3);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.95);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      break;
    }
    case 'merozoite': {
      ctx.beginPath();
      ctx.moveTo(r * 1.15, 0);
      ctx.bezierCurveTo(r * 0.5, -r * 0.78, -r * 0.95, -r * 0.82, -r * 0.95, 0);
      ctx.bezierCurveTo(-r * 0.95, r * 0.82, r * 0.5, r * 0.78, r * 1.15, 0);
      ctx.closePath();
      ctx.fillStyle = rgba(col, 0.2);
      ctx.fill();
      neon(ctx, col, 1.3);
      ctx.beginPath();
      dot(ctx, -r * 0.3, 0, r * 0.3);
      ctx.fillStyle = rgba(col, 0.55);
      ctx.fill();
      ctx.beginPath();
      dot(ctx, r * 0.55, -r * 0.14, r * 0.1);
      dot(ctx, r * 0.55, r * 0.14, r * 0.1);
      ctx.fillStyle = 'rgba(255,255,255,0.8)';
      ctx.fill();
      break;
    }
    case 'iRBC': {
      ctx.beginPath();
      dot(ctx, 0, 0, r);
      ctx.fillStyle = rgba('#c0304a', 0.22);
      ctx.fill();
      neon(ctx, col, 1.6);
      // sticky knobs the parasite puts on the red cell's surface
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12 + ph;
        dot(ctx, Math.cos(a) * r * 1.04, Math.sin(a) * r * 1.04, r * 0.08);
      }
      ctx.fillStyle = rgba(col, 0.9);
      ctx.fill();
      ctx.beginPath();
      dot(ctx, 0, 0, r * 0.56);
      ctx.strokeStyle = rgba(col, 0.3);
      ctx.lineWidth = 1;
      ctx.stroke();
      const mc = GERMS.merozoite.color;
      const ripe = clamp01(look.ripe ?? 0);
      if (ripe < 0.55) {
        // the young parasite: a "signet ring"
        ctx.beginPath();
        ctx.arc(r * 0.15, -r * 0.08, r * 0.3, 0, TAU);
        ctx.strokeStyle = rgba(mc, 0.95);
        ctx.lineWidth = 1.4;
        ctx.stroke();
        ctx.beginPath();
        dot(ctx, r * 0.15 + r * 0.3 * Math.cos(-0.8), -r * 0.08 + r * 0.3 * Math.sin(-0.8), r * 0.11);
        ctx.fillStyle = rgba(mc, 1);
        ctx.fill();
      } else {
        // new parasites packed inside, about to burst out
        const n = ripe > 0.85 ? 6 : 4;
        ctx.beginPath();
        for (let i = 0; i < n; i++) {
          const a = (i * TAU) / n + ph + Math.sin(t * 6) * 0.05 * ripe;
          dot(ctx, Math.cos(a) * r * 0.4, Math.sin(a) * r * 0.4, r * 0.15);
        }
        ctx.fillStyle = rgba(mc, 0.95);
        ctx.fill();
      }
      break;
    }
    case 'pollen': {
      const R = r * 0.82;
      const n = 14;
      ctx.beginPath();
      for (let i = 0; i < n; i++) {
        const a = (i * TAU) / n + ph;
        ctx.moveTo(Math.cos(a - 0.13) * R, Math.sin(a - 0.13) * R);
        ctx.lineTo(Math.cos(a) * r * 1.28, Math.sin(a) * r * 1.28);
        ctx.lineTo(Math.cos(a + 0.13) * R, Math.sin(a + 0.13) * R);
      }
      ctx.fillStyle = rgba(col, 0.85);
      ctx.fill();
      ctx.beginPath();
      dot(ctx, 0, 0, R);
      ctx.fillStyle = rgba(col, 0.18);
      ctx.fill();
      neon(ctx, col, 1.4);
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const a = ph + (k * TAU) / 3;
        dot(ctx, Math.cos(a) * R * 0.48, Math.sin(a) * R * 0.48, R * 0.17);
      }
      ctx.strokeStyle = rgba(col, 0.7);
      ctx.lineWidth = 1;
      ctx.stroke();
      break;
    }
    case 'autoT': {
      const calm = !!look.suppressed;
      if (calm) {
        ctx.save();
        ctx.setLineDash([3, 4]);
        ctx.lineDashOffset = t * 6;
        ctx.beginPath();
        ctx.arc(0, 0, r * 1.55, 0, TAU);
        ctx.strokeStyle = rgba(CELLS.treg.color, 0.85);
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.restore();
      }
      blob(ctx, 0, 0, r, t * (calm ? 0.4 : 1.4), ph, 0.07, 7);
      ctx.fillStyle = rgba(col, 0.13);
      ctx.fill();
      neon(ctx, col, 1.8, calm ? 0.6 : 1);
      ctx.beginPath();
      dot(ctx, 0, 0, r * 0.55);
      ctx.fillStyle = rgba(col, 0.22);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      // receptors aimed at your own tissue, with angry red tips
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12 + ph;
        ctx.moveTo(Math.cos(a) * r * 1.02, Math.sin(a) * r * 1.02);
        ctx.lineTo(Math.cos(a) * r * 1.24, Math.sin(a) * r * 1.24);
      }
      ctx.strokeStyle = rgba(col, 0.8);
      ctx.lineWidth = 1.3;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 12; i++) {
        const a = (i * TAU) / 12 + ph;
        dot(ctx, Math.cos(a) * r * 1.32, Math.sin(a) * r * 1.32, r * 0.08);
      }
      ctx.fillStyle = rgba('#ff5a5a', calm ? 0.3 : 0.95);
      ctx.fill();
      break;
    }
    case 'tumor':
    case 'stealthTumor': {
      const stealth = type === 'stealthTumor';
      blob(ctx, 0, 0, r, t * 0.6, ph, 0.1, 5, 26);
      ctx.fillStyle = rgba(col, 0.14);
      ctx.fill();
      if (stealth) ctx.setLineDash([5, 4]);
      neon(ctx, col, 1.7);
      ctx.setLineDash([]);
      // a big, misshapen nucleus with several nucleoli
      blob(ctx, r * 0.05, 0, r * 0.55, t * 0.8, ph * 1.7, 0.14, 3, 16);
      ctx.fillStyle = rgba(col, 0.28);
      ctx.fill();
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.beginPath();
      for (let i = 0; i < 3; i++) {
        const a = ph * 2 + i * 2.1;
        dot(ctx, Math.cos(a) * r * 0.22, Math.sin(a) * r * 0.22, r * 0.09);
      }
      ctx.fillStyle = rgba(col, 0.9);
      ctx.fill();
      badges(ctx, r, t, ph, stealth ? null : col, col);
      break;
    }
  }
  if (look.opsonized) {
    // antibodies stuck on the surface
    ctx.beginPath();
    for (let i = 0; i < 4; i++) {
      const a = ph + i * 1.57;
      const bx = Math.cos(a) * r * 1.05;
      const by = Math.sin(a) * r * 0.85;
      const ox = Math.cos(a);
      const oy = Math.sin(a);
      ctx.moveTo(bx, by);
      ctx.lineTo(bx + ox * r * 0.35, by + oy * r * 0.35);
      ctx.moveTo(bx + ox * r * 0.35, by + oy * r * 0.35);
      ctx.lineTo(bx + Math.cos(a + 0.6) * r * 0.55, by + Math.sin(a + 0.6) * r * 0.55);
      ctx.moveTo(bx + ox * r * 0.35, by + oy * r * 0.35);
      ctx.lineTo(bx + Math.cos(a - 0.6) * r * 0.55, by + Math.sin(a - 0.6) * r * 0.55);
    }
    ctx.strokeStyle = rgba(CELLS.bcell.color, 0.95);
    ctx.lineWidth = 1.2;
    ctx.lineCap = 'round';
    ctx.stroke();
  }
  ctx.restore();
  if (look.flash && look.flash > 0) {
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.beginPath();
    ctx.arc(x, y, r * 1.35 * sc, 0, TAU);
    const g = ctx.createRadialGradient(x, y, 0, x, y, r * 1.5 * sc);
    const k = Math.min(1, look.flash / 0.14);
    g.addColorStop(0, `rgba(255,255,255,${0.85 * k})`);
    g.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = g;
    ctx.fill();
    ctx.restore();
  }
  if (look.slowed) {
    ctx.beginPath();
    ctx.arc(x, y, r * 1.6 * sc, 0, TAU);
    ctx.strokeStyle = 'rgba(245,168,74,0.35)';
    ctx.lineWidth = 1;
    ctx.setLineDash([2, 4]);
    ctx.stroke();
    ctx.setLineDash([]);
  }
}

// ------------------------------------------------------------------ organs

export const ORGAN_COLOR = '#ff8fb8';

/** Draws an organ in neon line art, centred at (x, y), roughly `size` tall. */
export function drawOrgan(ctx: Ctx, organ: OrganId, x: number, y: number, size: number, t: number, health = 1, hit = 0) {
  const s = size / 2;
  ctx.save();
  ctx.translate(x, y);
  const beat = organ === 'heart' ? 1 + 0.035 * Math.max(0, Math.sin(t * 7)) * Math.max(0, Math.sin(t * 3.5)) : 1 + 0.012 * Math.sin(t * 1.4);
  const shake = hit > 0 ? Math.sin(t * 90) * hit * 10 : 0;
  ctx.translate(shake, 0);
  ctx.scale(s * beat, s * beat);
  const col = health > 0.5 ? ORGAN_COLOR : health > 0.25 ? '#ff7a8a' : '#ff5a5a';
  const lw = 2.4 / s;
  const fill = 'rgba(28,10,30,0.92)';
  const outline = () => {
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = rgba(col, 0.25);
    ctx.lineWidth = lw * 4;
    ctx.stroke();
    ctx.strokeStyle = col;
    ctx.lineWidth = lw;
    ctx.stroke();
  };
  const detail = (a = 0.75) => {
    ctx.strokeStyle = rgba(col, a);
    ctx.lineWidth = lw * 0.8;
    ctx.stroke();
  };
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  switch (organ) {
    case 'heart': {
      // hollow neon tube for the great vessels
      const tube = (draw: () => void, w: number) => {
        ctx.beginPath();
        draw();
        ctx.lineWidth = w;
        ctx.strokeStyle = rgba(col, 0.95);
        ctx.stroke();
        ctx.lineWidth = w - lw * 2.2;
        ctx.strokeStyle = fill;
        ctx.stroke();
      };
      // superior vena cava and aortic arch sit behind the heart
      tube(() => {
        ctx.moveTo(-0.44, -0.3);
        ctx.lineTo(-0.44, -0.9);
      }, 0.17);
      tube(() => {
        ctx.moveTo(-0.04, -0.3);
        ctx.bezierCurveTo(-0.08, -0.78, 0.18, -0.98, 0.42, -0.8);
        ctx.bezierCurveTo(0.56, -0.7, 0.54, -0.52, 0.52, -0.38);
      }, 0.2);
      // three arteries leaving the top of the arch
      ctx.beginPath();
      ctx.moveTo(0.02, -0.8);
      ctx.lineTo(-0.02, -1.0);
      ctx.moveTo(0.14, -0.88);
      ctx.lineTo(0.14, -1.04);
      ctx.moveTo(0.27, -0.89);
      ctx.lineTo(0.31, -1.03);
      ctx.lineWidth = lw * 2.4;
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.stroke();
      // the ventricles, apex pointing down and to the side
      ctx.beginPath();
      ctx.moveTo(-0.52, -0.4);
      ctx.bezierCurveTo(-0.9, -0.22, -0.78, 0.46, 0.2, 0.94);
      ctx.bezierCurveTo(0.6, 0.78, 0.9, 0.22, 0.66, -0.3);
      ctx.bezierCurveTo(0.5, -0.58, -0.22, -0.64, -0.52, -0.4);
      ctx.closePath();
      outline();
      // pulmonary trunk crosses in front
      tube(() => {
        ctx.moveTo(0.22, -0.36);
        ctx.bezierCurveTo(0.16, -0.62, -0.02, -0.7, -0.26, -0.66);
      }, 0.16);
      // grooves and coronary arteries
      ctx.beginPath();
      ctx.moveTo(0.1, -0.3);
      ctx.bezierCurveTo(0.02, 0.1, 0.2, 0.5, 0.2, 0.86);
      detail(0.85);
      ctx.beginPath();
      ctx.moveTo(-0.5, -0.18);
      ctx.bezierCurveTo(-0.3, -0.12, -0.16, 0.06, -0.22, 0.5);
      ctx.moveTo(0.08, 0.05);
      ctx.quadraticCurveTo(0.3, 0.12, 0.46, 0.0);
      ctx.moveTo(0.14, 0.42);
      ctx.quadraticCurveTo(0.34, 0.46, 0.5, 0.36);
      ctx.moveTo(-0.24, 0.24);
      ctx.quadraticCurveTo(-0.42, 0.3, -0.5, 0.22);
      detail(0.5);
      break;
    }
    case 'kidney': {
      ctx.beginPath();
      ctx.moveTo(-0.1, -0.95);
      ctx.bezierCurveTo(-0.78, -0.95, -0.85, 0.92, -0.1, 0.95);
      ctx.bezierCurveTo(0.42, 0.95, 0.55, 0.45, 0.3, 0.25);
      ctx.bezierCurveTo(0.12, 0.1, 0.12, -0.1, 0.3, -0.25);
      ctx.bezierCurveTo(0.55, -0.45, 0.42, -0.95, -0.1, -0.95);
      ctx.closePath();
      outline();
      ctx.beginPath();
      ctx.moveTo(0.22, 0);
      ctx.quadraticCurveTo(-0.05, -0.05, -0.28, -0.45);
      ctx.moveTo(0.22, 0);
      ctx.lineTo(-0.38, 0);
      ctx.moveTo(0.22, 0);
      ctx.quadraticCurveTo(-0.05, 0.05, -0.28, 0.45);
      detail();
      ctx.beginPath();
      ctx.moveTo(0.24, 0.05);
      ctx.bezierCurveTo(0.5, 0.2, 0.35, 0.7, 0.55, 1.0);
      detail(0.9);
      break;
    }
    case 'bladder': {
      ctx.beginPath();
      ctx.moveTo(-0.55, -0.42);
      ctx.bezierCurveTo(-0.6, -0.7, -0.75, -0.85, -0.78, -0.98);
      ctx.moveTo(0.55, -0.42);
      ctx.bezierCurveTo(0.6, -0.7, 0.75, -0.85, 0.78, -0.98);
      detail(0.9);
      ctx.beginPath();
      ctx.moveTo(0, -0.62);
      ctx.bezierCurveTo(0.78, -0.66, 0.88, 0.35, 0.25, 0.6);
      ctx.lineTo(0.12, 0.74);
      ctx.lineTo(-0.12, 0.74);
      ctx.lineTo(-0.25, 0.6);
      ctx.bezierCurveTo(-0.88, 0.35, -0.78, -0.66, 0, -0.62);
      ctx.closePath();
      outline();
      ctx.beginPath();
      ctx.moveTo(0, 0.74);
      ctx.lineTo(0, 1.0);
      detail(0.9);
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        const yy = -0.3 + k * 0.28;
        ctx.moveTo(-0.5 + k * 0.05, yy);
        ctx.bezierCurveTo(-0.2, yy - 0.08, 0.2, yy + 0.08, 0.5 - k * 0.05, yy);
      }
      detail(0.45);
      break;
    }
    case 'lungs': {
      ctx.beginPath();
      ctx.moveTo(0, -0.98);
      ctx.lineTo(0, -0.38);
      ctx.moveTo(0, -0.38);
      ctx.quadraticCurveTo(-0.12, -0.3, -0.3, -0.12);
      ctx.moveTo(0, -0.38);
      ctx.quadraticCurveTo(0.12, -0.3, 0.3, -0.12);
      ctx.lineWidth = 0.09;
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(side * 0.13, -0.55);
        ctx.bezierCurveTo(side * 0.5, -0.85, side * 0.9, -0.1, side * 0.82, 0.62);
        ctx.bezierCurveTo(side * 0.78, 0.9, side * 0.32, 0.88, side * 0.14, 0.62);
        ctx.bezierCurveTo(side * 0.2, 0.3, side * 0.08, -0.1, side * 0.13, -0.55);
        ctx.closePath();
        outline();
        ctx.beginPath();
        ctx.moveTo(side * 0.3, -0.12);
        ctx.quadraticCurveTo(side * 0.45, 0.05, side * 0.5, 0.35);
        ctx.moveTo(side * 0.4, 0.0);
        ctx.lineTo(side * 0.62, -0.05);
        ctx.moveTo(side * 0.46, 0.2);
        ctx.lineTo(side * 0.66, 0.3);
        ctx.moveTo(side * 0.5, 0.35);
        ctx.lineTo(side * 0.42, 0.6);
        detail(0.7);
      }
      break;
    }
    case 'intestines': {
      ctx.beginPath();
      ctx.moveTo(-0.62, 0.86);
      ctx.lineTo(-0.7, -0.55);
      ctx.quadraticCurveTo(-0.7, -0.78, -0.45, -0.78);
      ctx.lineTo(0.45, -0.78);
      ctx.quadraticCurveTo(0.72, -0.78, 0.72, -0.55);
      ctx.lineTo(0.7, 0.6);
      ctx.quadraticCurveTo(0.66, 0.85, 0.35, 0.86);
      ctx.lineWidth = 0.28;
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.stroke();
      ctx.lineWidth = 0.2;
      ctx.strokeStyle = fill;
      ctx.stroke();
      ctx.beginPath();
      for (let k = 0; k < 9; k++) {
        const u = k / 8;
        ctx.moveTo(-0.81, -0.6 + u * 1.35);
        ctx.lineTo(-0.59, -0.6 + u * 1.35);
      }
      detail(0.5);
      ctx.beginPath();
      ctx.moveTo(-0.4, -0.45);
      for (let row = 0; row < 5; row++) {
        const yy = -0.45 + row * 0.22;
        const dir = row % 2 === 0 ? 1 : -1;
        for (let k = 0; k <= 8; k++) {
          const u = k / 8;
          const xx = dir > 0 ? -0.4 + u * 0.8 : 0.4 - u * 0.8;
          ctx.lineTo(xx, yy + Math.sin(u * Math.PI * 3) * 0.045);
        }
      }
      ctx.lineWidth = 0.08;
      ctx.strokeStyle = rgba(col, 0.85);
      ctx.stroke();
      ctx.lineWidth = 0.035;
      ctx.strokeStyle = fill;
      ctx.stroke();
      break;
    }
    case 'brain': {
      ctx.beginPath();
      ctx.moveTo(0.2, 0.42);
      ctx.quadraticCurveTo(0.24, 0.7, 0.14, 0.98);
      ctx.lineWidth = 0.14;
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.stroke();
      ctx.lineWidth = 0.07;
      ctx.strokeStyle = fill;
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(0.5, 0.45, 0.28, 0.2, -0.2, 0, TAU);
      outline();
      ctx.beginPath();
      for (let k = 0; k < 3; k++) {
        ctx.moveTo(0.3, 0.38 + k * 0.08);
        ctx.quadraticCurveTo(0.5, 0.3 + k * 0.1, 0.72, 0.4 + k * 0.07);
      }
      detail(0.55);
      ctx.beginPath();
      ctx.moveTo(-0.88, 0.12);
      ctx.bezierCurveTo(-0.92, -0.62, -0.2, -0.96, 0.35, -0.82);
      ctx.bezierCurveTo(0.86, -0.68, 0.98, 0.0, 0.72, 0.28);
      ctx.bezierCurveTo(0.52, 0.48, 0.12, 0.42, -0.1, 0.48);
      ctx.bezierCurveTo(-0.42, 0.56, -0.82, 0.5, -0.88, 0.12);
      ctx.closePath();
      outline();
      ctx.beginPath();
      ctx.moveTo(-0.05, -0.82);
      ctx.bezierCurveTo(0.05, -0.5, -0.12, -0.25, 0.05, 0.1);
      ctx.moveTo(-0.65, -0.35);
      ctx.bezierCurveTo(-0.45, -0.5, -0.4, -0.2, -0.22, -0.32);
      ctx.moveTo(-0.7, 0.1);
      ctx.bezierCurveTo(-0.5, -0.05, -0.38, 0.22, -0.2, 0.1);
      ctx.moveTo(0.25, -0.55);
      ctx.bezierCurveTo(0.42, -0.4, 0.3, -0.2, 0.5, -0.12);
      ctx.moveTo(0.55, -0.5);
      ctx.bezierCurveTo(0.7, -0.38, 0.62, -0.18, 0.78, -0.08);
      ctx.moveTo(-0.45, 0.32);
      ctx.bezierCurveTo(-0.3, 0.2, -0.15, 0.36, 0.05, 0.25);
      detail(0.6);
      break;
    }
    case 'airway': {
      // windpipe with rings of cartilage, splitting into the two main bronchi
      const tubes: [() => void, number][] = [
        [() => {
          ctx.moveTo(0, -0.98);
          ctx.lineTo(0, 0.02);
        }, 0.36],
        [() => {
          ctx.moveTo(0, -0.02);
          ctx.quadraticCurveTo(-0.08, 0.2, -0.42, 0.4);
          ctx.moveTo(0, -0.02);
          ctx.quadraticCurveTo(0.08, 0.2, 0.42, 0.4);
        }, 0.24],
        [() => {
          ctx.moveTo(-0.42, 0.4);
          ctx.quadraticCurveTo(-0.62, 0.55, -0.74, 0.9);
          ctx.moveTo(-0.42, 0.4);
          ctx.quadraticCurveTo(-0.34, 0.62, -0.26, 0.9);
          ctx.moveTo(0.42, 0.4);
          ctx.quadraticCurveTo(0.62, 0.55, 0.74, 0.9);
          ctx.moveTo(0.42, 0.4);
          ctx.quadraticCurveTo(0.34, 0.62, 0.26, 0.9);
        }, 0.16],
      ];
      for (const [d, w] of tubes) {
        ctx.beginPath();
        d();
        ctx.lineWidth = w + lw * 3;
        ctx.strokeStyle = rgba(col, 0.25);
        ctx.stroke();
        ctx.lineWidth = w;
        ctx.strokeStyle = rgba(col, 0.95);
        ctx.stroke();
      }
      for (const [d, w] of tubes) {
        ctx.beginPath();
        d();
        ctx.lineWidth = w - lw * 2.2;
        ctx.strokeStyle = fill;
        ctx.stroke();
      }
      ctx.beginPath();
      for (let k = 0; k < 7; k++) {
        const yy = -0.86 + k * 0.13;
        ctx.moveTo(-0.15, yy);
        ctx.quadraticCurveTo(0, yy + 0.05, 0.15, yy);
      }
      detail(0.8);
      break;
    }
    case 'liver': {
      ctx.beginPath();
      ctx.moveTo(-0.95, -0.2);
      ctx.bezierCurveTo(-0.95, -0.75, -0.3, -0.8, 0.2, -0.64);
      ctx.bezierCurveTo(0.6, -0.52, 0.95, -0.5, 0.98, -0.32);
      ctx.bezierCurveTo(0.92, -0.1, 0.4, 0.15, 0.05, 0.3);
      ctx.bezierCurveTo(-0.3, 0.48, -0.7, 0.55, -0.86, 0.36);
      ctx.bezierCurveTo(-0.96, 0.2, -0.97, 0.0, -0.95, -0.2);
      ctx.closePath();
      outline();
      // gallbladder tucked underneath
      ctx.beginPath();
      ctx.moveTo(-0.32, 0.42);
      ctx.bezierCurveTo(-0.42, 0.62, -0.3, 0.8, -0.16, 0.72);
      ctx.bezierCurveTo(-0.05, 0.64, -0.08, 0.48, -0.12, 0.4);
      detail(0.85);
      // ligament between the lobes, and vessels branching inside
      ctx.beginPath();
      ctx.moveTo(0.08, -0.62);
      ctx.quadraticCurveTo(0.0, -0.2, 0.04, 0.26);
      ctx.moveTo(-0.3, 0.3);
      ctx.quadraticCurveTo(-0.45, 0.05, -0.6, -0.15);
      ctx.moveTo(-0.45, 0.06);
      ctx.lineTo(-0.3, -0.18);
      ctx.moveTo(-0.55, -0.06);
      ctx.lineTo(-0.75, 0.05);
      ctx.moveTo(0.3, 0.0);
      ctx.quadraticCurveTo(0.5, -0.15, 0.7, -0.28);
      detail(0.5);
      break;
    }
    case 'spleen': {
      ctx.beginPath();
      ctx.moveTo(-0.55, -0.76);
      ctx.bezierCurveTo(0.2, -0.96, 0.86, -0.36, 0.72, 0.34);
      ctx.bezierCurveTo(0.62, 0.86, -0.05, 0.96, -0.46, 0.7);
      ctx.bezierCurveTo(-0.2, 0.4, -0.06, 0.06, -0.26, -0.2);
      ctx.bezierCurveTo(-0.46, -0.42, -0.86, -0.5, -0.55, -0.76);
      ctx.closePath();
      outline();
      // notches on the top edge
      ctx.beginPath();
      ctx.moveTo(0.18, -0.8);
      ctx.lineTo(0.12, -0.66);
      ctx.moveTo(0.52, -0.56);
      ctx.lineTo(0.42, -0.46);
      detail(0.8);
      // vessels at the hilum
      ctx.beginPath();
      ctx.moveTo(-0.2, 0.1);
      ctx.quadraticCurveTo(-0.5, 0.15, -0.8, 0.05);
      ctx.moveTo(-0.22, 0.2);
      ctx.quadraticCurveTo(-0.5, 0.3, -0.78, 0.28);
      detail(0.75);
      // white pulp: clusters of B and T cells
      ctx.beginPath();
      for (const [px, py] of [[0.2, -0.45], [0.45, -0.1], [0.15, 0.05], [0.4, 0.35], [0.1, 0.55], [-0.1, -0.45]]) {
        ctx.moveTo(px + 0.08, py);
        ctx.arc(px, py, 0.08, 0, TAU);
      }
      detail(0.55);
      break;
    }
    case 'nerve': {
      // a nerve cell: branching dendrites, a cell body and a long insulated axon
      const cx = 0.32;
      const cy = -0.42;
      ctx.beginPath();
      for (const [a, l] of [[-2.0, 0.5], [-1.2, 0.52], [-0.4, 0.5], [0.4, 0.46], [-2.8, 0.36]] as [number, number][]) {
        const x0 = cx + Math.cos(a) * 0.18;
        const y0 = cy + Math.sin(a) * 0.18;
        const x1 = cx + Math.cos(a) * l;
        const y1 = cy + Math.sin(a) * l;
        ctx.moveTo(x0, y0);
        ctx.lineTo(x1, y1);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(a + 0.6) * 0.15, y1 + Math.sin(a + 0.6) * 0.15);
        ctx.moveTo(x1, y1);
        ctx.lineTo(x1 + Math.cos(a - 0.6) * 0.15, y1 + Math.sin(a - 0.6) * 0.15);
      }
      ctx.lineWidth = lw * 1.6;
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(cx - 0.2, cy);
      ctx.bezierCurveTo(cx - 0.22, cy - 0.22, cx + 0.08, cy - 0.3, cx + 0.18, cy - 0.12);
      ctx.bezierCurveTo(cx + 0.28, cy + 0.04, cx + 0.12, cy + 0.24, cx - 0.04, cy + 0.2);
      ctx.bezierCurveTo(cx - 0.14, cy + 0.18, cx - 0.2, cy + 0.1, cx - 0.2, cy);
      ctx.closePath();
      outline();
      ctx.beginPath();
      dot(ctx, cx, cy - 0.02, 0.08);
      detail(0.85);
      // the axon, wrapped in myelin, running down to its terminals
      const P = [cx - 0.08, cy + 0.2, -0.05, 0.1, -0.2, 0.25, -0.58, 0.62];
      ctx.beginPath();
      ctx.moveTo(P[0], P[1]);
      ctx.bezierCurveTo(P[2], P[3], P[4], P[5], P[6], P[7]);
      ctx.lineWidth = lw * 1.4;
      ctx.strokeStyle = rgba(col, 0.9);
      ctx.stroke();
      const bez = (u: number) => {
        const w = 1 - u;
        return [
          w * w * w * P[0] + 3 * w * w * u * P[2] + 3 * w * u * u * P[4] + u * u * u * P[6],
          w * w * w * P[1] + 3 * w * w * u * P[3] + 3 * w * u * u * P[5] + u * u * u * P[7],
        ];
      };
      for (let k = 0; k < 4; k++) {
        const [ax, ay] = bez(0.14 + k * 0.21);
        const [bx, by] = bez(0.14 + k * 0.21 + 0.14);
        ctx.beginPath();
        ctx.moveTo(ax, ay);
        ctx.lineTo(bx, by);
        ctx.lineWidth = 0.12;
        ctx.strokeStyle = rgba(col, 0.9);
        ctx.stroke();
        ctx.lineWidth = 0.12 - lw * 2;
        ctx.strokeStyle = fill;
        ctx.stroke();
      }
      ctx.beginPath();
      for (const a of [1.7, 2.3, 2.9]) {
        ctx.moveTo(P[6], P[7]);
        const ex = P[6] + Math.cos(a) * 0.26;
        const ey = P[7] + Math.sin(a) * 0.26;
        ctx.lineTo(ex, ey);
        ctx.moveTo(ex + 0.05, ey);
        ctx.arc(ex, ey, 0.05, 0, TAU);
      }
      detail(0.9);
      break;
    }
    case 'pancreas': {
      ctx.beginPath();
      ctx.moveTo(-0.85, 0.05);
      ctx.bezierCurveTo(-0.92, -0.38, -0.55, -0.44, -0.34, -0.24);
      ctx.bezierCurveTo(0.0, -0.1, 0.45, -0.46, 0.86, -0.4);
      ctx.bezierCurveTo(1.02, -0.38, 1.0, -0.16, 0.86, -0.12);
      ctx.bezierCurveTo(0.45, -0.02, 0.12, 0.24, -0.3, 0.34);
      ctx.bezierCurveTo(-0.6, 0.52, -0.84, 0.38, -0.85, 0.05);
      ctx.closePath();
      outline();
      // the duct running through it
      ctx.beginPath();
      ctx.moveTo(0.84, -0.27);
      ctx.bezierCurveTo(0.4, -0.22, 0.0, 0.04, -0.6, 0.1);
      detail(0.6);
      // islets: the clusters that make insulin
      ctx.beginPath();
      for (const [px, py] of [[-0.55, -0.12], [-0.25, 0.14], [0.15, -0.12], [0.5, -0.28], [-0.6, 0.25]]) {
        ctx.moveTo(px + 0.065, py);
        ctx.arc(px, py, 0.065, 0, TAU);
      }
      ctx.fillStyle = rgba(col, 0.3);
      ctx.fill();
      detail(0.85);
      // the duodenum curling around its head
      ctx.beginPath();
      ctx.moveTo(-0.35, -0.7);
      ctx.bezierCurveTo(-1.15, -0.7, -1.2, 0.7, -0.4, 0.72);
      ctx.lineWidth = 0.16;
      ctx.strokeStyle = rgba(col, 0.6);
      ctx.stroke();
      ctx.lineWidth = 0.16 - lw * 2;
      ctx.strokeStyle = fill;
      ctx.stroke();
      break;
    }
    case 'lymphNode': {
      // lymph vessels bring lymph in on the curved side
      ctx.beginPath();
      for (const [a, l] of [[-0.8, 0.3], [0.0, 0.28], [0.75, 0.3]] as [number, number][]) {
        const x0 = 0.1 + Math.cos(a) * 0.86;
        const y0 = Math.sin(a) * 0.86;
        ctx.moveTo(x0 + Math.cos(a) * l, y0 + Math.sin(a) * l);
        ctx.lineTo(x0, y0);
        // valves
        const vx = x0 + Math.cos(a) * l * 0.5;
        const vy = y0 + Math.sin(a) * l * 0.5;
        ctx.moveTo(vx + Math.cos(a + 2.4) * 0.07, vy + Math.sin(a + 2.4) * 0.07);
        ctx.lineTo(vx, vy);
        ctx.lineTo(vx + Math.cos(a - 2.4) * 0.07, vy + Math.sin(a - 2.4) * 0.07);
      }
      detail(0.85);
      ctx.beginPath();
      ctx.moveTo(0.1, -0.8);
      ctx.bezierCurveTo(0.76, -0.8, 0.96, -0.1, 0.86, 0.3);
      ctx.bezierCurveTo(0.72, 0.86, 0.04, 0.92, -0.36, 0.7);
      ctx.bezierCurveTo(-0.7, 0.5, -0.84, 0.16, -0.6, 0.06);
      ctx.bezierCurveTo(-0.46, 0.0, -0.46, -0.2, -0.62, -0.3);
      ctx.bezierCurveTo(-0.8, -0.6, -0.46, -0.8, 0.1, -0.8);
      ctx.closePath();
      outline();
      // follicles, where B cells gather, each with a bright centre
      ctx.beginPath();
      for (const [px, py] of [[-0.25, -0.55], [0.22, -0.6], [0.6, -0.3], [0.68, 0.18], [0.42, 0.56], [-0.05, 0.62]]) {
        ctx.moveTo(px + 0.13, py);
        ctx.arc(px, py, 0.13, 0, TAU);
        ctx.moveTo(px + 0.06, py);
        ctx.arc(px, py, 0.06, 0, TAU);
      }
      detail(0.65);
      // the way out, at the dimple
      ctx.beginPath();
      ctx.moveTo(-0.55, -0.08);
      ctx.quadraticCurveTo(-0.8, -0.1, -0.98, -0.02);
      ctx.moveTo(-0.55, 0.0);
      ctx.quadraticCurveTo(-0.8, 0.06, -0.98, 0.14);
      detail(0.85);
      break;
    }
  }
  ctx.restore();
}

// ------------------------------------------------------------------ icons for the DOM

const iconCache = new Map<string, string>();

function iconCanvas(size: number, draw: (ctx: Ctx) => void): string {
  const c = document.createElement('canvas');
  const dpr = 2;
  c.width = size * dpr;
  c.height = size * dpr;
  const ctx = c.getContext('2d')!;
  ctx.scale(dpr, dpr);
  draw(ctx);
  return c.toDataURL();
}

export function cellIcon(type: CellType, size = 64): string {
  const key = `c:${type}:${size}`;
  let u = iconCache.get(key);
  if (!u) {
    const r = type === 'dendritic' ? size * 0.25 : size * 0.33;
    u = iconCanvas(size, (ctx) => drawCell(ctx, type, size / 2, size / 2, type === 'bcell' ? r * 0.82 : r, 1.3, 2.1, { level: 1 }));
    iconCache.set(key, u);
  }
  return u;
}

export function germIcon(type: GermType, size = 64): string {
  const key = `g:${type}:${size}`;
  let u = iconCache.get(key);
  if (!u) {
    u = iconCanvas(size, (ctx) => drawGerm(ctx, type, size * 0.56, size / 2, size * 0.22, 0.5, 1.0, { angle: Math.PI }));
    iconCache.set(key, u);
  }
  return u;
}

export function organIcon(organ: OrganId, size = 96): string {
  const key = `o:${organ}:${size}`;
  let u = iconCache.get(key);
  if (!u) {
    u = iconCanvas(size, (ctx) => drawOrgan(ctx, organ, size / 2, size / 2, size * 0.78, 0, 1));
    iconCache.set(key, u);
  }
  return u;
}
