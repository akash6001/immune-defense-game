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
}

export function drawCell(ctx: Ctx, type: CellType, x: number, y: number, r: number, t: number, ph: number, look: CellLook = {}) {
  const col = CELLS[type].color;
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
