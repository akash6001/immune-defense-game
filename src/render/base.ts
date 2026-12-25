// What both renderers share: where the world sits on screen, the effects that game events
// set off, the drifting red blood cells and the menu backdrop's cells. The drawing itself is
// in renderer.ts (2D canvas) and pixi/PixiRenderer.ts (WebGL).
import { tiredStage, type Cell, type Sim, type SimEvent } from '../core/sim';
import type { CellType, GermType, OrganId } from '../core/types';
import { Vessel, WORLD_H, WORLD_W } from '../core/vessel';
import { CELLS, GERMS } from '../data/content';
import { TAG_H, TAG_W, TAG_WORD_W } from './art';

export const TAU = Math.PI * 2;

export interface Particle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  max: number;
  size: number;
  color: string;
  kind: 'dot' | 'ring' | 'text' | 'spark';
  r0?: number;
  r1?: number;
  text?: string;
  width?: number;
}

export interface Rbc {
  path: number;
  s: number;
  d: number;
  speed: number;
  rot: number;
  size: number;
  /** Where it is this frame, filled in by updateRbcs. */
  x: number;
  y: number;
}

export interface RenderView {
  rotate: boolean;
  left: number;
  right: number;
  top: number;
  bottom: number;
  /** World units along the world's top edge that may sit under the left inset when turned. */
  underLeft: number;
}

export interface ViewState {
  selectedCell: number;
  hoverCard: CellType | null;
  showRanges: boolean;
}

export interface MenuDeco {
  kind: 'cell' | 'germ';
  type: string;
  s: number;
  d: number;
  speed: number;
  ph: number;
  r: number;
}

export type RendererKind = 'canvas' | 'webgl';

/** What the game and the menus need from a renderer, whichever kind draws. */
export interface GameRenderer {
  readonly kind: RendererKind;
  readonly canvas: HTMLCanvasElement;
  scale: number;
  rot: boolean;
  ox: number;
  oy: number;
  saver: boolean;
  setView(view: RenderView): void;
  setSaver(on: boolean): void;
  resize(): void;
  toWorld(clientX: number, clientY: number): { x: number; y: number };
  toScreen(x: number, y: number): { x: number; y: number };
  handle(e: SimEvent, sim: Sim | null): void;
  text(x: number, y: number, text: string, color: string): void;
  drawGame(sim: Sim, view: ViewState, t: number, dt: number): void;
  drawMenu(t: number, dt: number, organ?: OrganId): void;
  clearFx(): void;
  destroy(): void;
}

const tmp = { x: 0, y: 0 };

export function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

/**
 * On the inside of a bend tighter than the wall's offset, an offset curve folds back over
 * itself and draws a small notch. Cut each fold out at the point where the curve crosses
 * itself, then round off the corner that leaves. Points are flat [x0, y0, x1, y1, ...];
 * folds are short, so only nearby segments are checked. When `src` is given, it receives
 * for each output point the index of the input point it came from (for the WebGL walls,
 * which need to know which part of the vessel each point belongs to).
 */
export function untangle(p: number[], window = 30, src?: number[]): number[] {
  const n = p.length / 2;
  if (n < 4) {
    if (src) for (let i = 0; i < n; i++) src.push(i);
    return p;
  }
  const out: number[] = [];
  const corners: number[] = [];
  let i = 0;
  while (i < n - 1) {
    const ax = p[i * 2];
    const ay = p[i * 2 + 1];
    const rx = p[i * 2 + 2] - ax;
    const ry = p[i * 2 + 3] - ay;
    out.push(ax, ay);
    src?.push(i);
    let next = i + 1;
    for (let j = Math.min(n - 2, i + window); j >= i + 2; j--) {
      const cx = p[j * 2];
      const cy = p[j * 2 + 1];
      const sx = p[j * 2 + 2] - cx;
      const sy = p[j * 2 + 3] - cy;
      const den = rx * sy - ry * sx;
      if (Math.abs(den) < 1e-9) continue;
      const qx = cx - ax;
      const qy = cy - ay;
      const t = (qx * sy - qy * sx) / den;
      const u = (qx * ry - qy * rx) / den;
      if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
        corners.push(out.length / 2);
        out.push(ax + rx * t, ay + ry * t);
        src?.push(t < 0.5 ? i : j + 1);
        next = j + 1;
        break;
      }
    }
    i = next;
  }
  out.push(p[(n - 1) * 2], p[(n - 1) * 2 + 1]);
  src?.push(n - 1);
  // round each cut corner a little, so the inside of the bend still reads as a curve
  const m = out.length / 2;
  for (const c of corners) {
    const lo = Math.max(1, c - 4);
    const hi = Math.min(m - 2, c + 4);
    for (let it = 0; it < 8; it++) {
      let px = out[(lo - 1) * 2];
      let py = out[(lo - 1) * 2 + 1];
      for (let k = lo; k <= hi; k++) {
        const x = out[k * 2];
        const y = out[k * 2 + 1];
        out[k * 2] = 0.25 * px + 0.5 * x + 0.25 * out[(k + 1) * 2];
        out[k * 2 + 1] = 0.25 * py + 0.5 * y + 0.25 * out[(k + 1) * 2 + 1];
        px = x;
        py = y;
      }
    }
  }
  return out;
}

/** The vessel walls' slow wobble, as a function of position, for each side of the vessel. */
export function wob1(x: number, y: number, t: number) {
  return 5 * Math.sin(x * 0.011 + y * 0.004 + t * 0.8) + 3 * Math.sin(x * 0.027 - y * 0.006 - t * 1.25);
}
export function wob2(x: number, y: number, t: number) {
  return 5 * Math.sin(x * 0.012 - y * 0.005 - t * 0.7 + 2) + 3 * Math.sin(x * 0.025 + y * 0.008 + t * 1.1 + 4);
}

const MENU_CELLS: CellType[] = ['neutrophil', 'macrophage', 'killerT', 'mast', 'dendritic', 'nk', 'bcell', 'eosinophil', 'helperT', 'treg'];
const MENU_GERMS: GermType[] = ['bacteria', 'virus', 'encapsulated', 'flu', 'yeast', 'toxin', 'merozoite', 'pollen', 'hiv', 'spore'];

export abstract class RendererBase {
  dpr = 1;
  scale = 1;
  /** True when the world is drawn turned a quarter turn, for portrait screens. */
  rot = false;
  /** How much larger than world size labels in the world are drawn. */
  textK = 1;
  view: RenderView = { rotate: false, left: 0, right: 0, top: 0, bottom: 0, underLeft: 0 };
  ox = 0;
  oy = 0;
  w = 0;
  h = 0;
  /** Battery saver: draw at 1x pixel density and refresh the vessel less often. */
  saver = false;
  protected shakeX = 0;
  protected shakeY = 0;
  protected particles: Particle[] = [];
  protected rbcs: Rbc[] = [];
  protected rbcVessel: Vessel | null = null;
  organHit = 0;
  vignette = 0;
  protected shake = 0;
  protected menuVessel: Vessel | null = null;
  protected deco: MenuDeco[] = [];

  /** Works out where the world sits on screen; subclasses then size their canvas. */
  protected layoutWorld() {
    this.dpr = this.saver ? 1 : Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    const v = this.view;
    this.rot = v.rotate;
    // the world's size on screen: turned on its side in portrait, so the vessel runs top to bottom
    const ww = this.rot ? WORLD_H : WORLD_W;
    const wh = this.rot ? WORLD_W : WORLD_H;
    const aw = this.w - v.left - v.right;
    const ah = this.h - v.top - v.bottom;
    // The strip along the world's top edge (the HUD's zone on desktop) may slide under the
    // left inset when the world is turned, so the card column there costs no room.
    const under = this.rot ? v.underLeft : 0;
    this.scale = Math.max(0.05, Math.min(ah / wh, (this.w - v.left - v.right) / (ww - under)));
    const s = this.scale;
    const lo = v.left - under * s;
    const hi = this.w - v.right - ww * s;
    this.ox = Math.max(lo, Math.min(hi, v.left + (aw - ww * s) / 2));
    this.oy = v.top + (ah - wh * s) / 2;
    // on small screens, world labels are drawn larger than their world size so they stay readable
    this.textK = Math.max(1, Math.min(2.2, 0.75 / s));
  }

  abstract resize(): void;

  /** Where the world is drawn: insets in CSS px, and whether it is turned for portrait screens. */
  setView(view: RenderView) {
    this.view = view;
    this.resize();
  }

  setSaver(on: boolean) {
    if (this.saver === on) return;
    this.saver = on;
    this.resize();
  }

  toWorld(clientX: number, clientY: number) {
    const sx = (clientX - this.ox) / this.scale;
    const sy = (clientY - this.oy) / this.scale;
    return this.rot ? { x: WORLD_W - sy, y: sx } : { x: sx, y: sy };
  }

  toScreen(x: number, y: number) {
    if (this.rot) return { x: y * this.scale + this.ox, y: (WORLD_W - x) * this.scale + this.oy };
    return { x: x * this.scale + this.ox, y: y * this.scale + this.oy };
  }

  /** Counts down the hit, vignette and shake timers and picks this frame's shake offset. */
  protected tickFx(dt: number) {
    this.shake = Math.max(0, this.shake - dt * 2);
    this.organHit = Math.max(0, this.organHit - dt);
    this.vignette = Math.max(0, this.vignette - dt * 0.8);
    this.rollShake();
  }

  /** Picks this frame's screen-shake offset (call once per frame, before drawing). */
  protected rollShake() {
    this.shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 6 : 0;
    this.shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 6 : 0;
  }

  // ------------------------------------------------------------ ambient blood

  private seedRbcs(v: Vessel) {
    this.rbcVessel = v;
    this.rbcs = [];
    v.paths.forEach((g, p) => {
      const n = Math.round(g.length / 26);
      for (let i = 0; i < n; i++) {
        this.rbcs.push({
          path: p,
          s: Math.random() * g.endS,
          d: (Math.random() * 2 - 1) * 0.9,
          speed: 14 + Math.random() * 16,
          rot: Math.random() * TAU,
          size: 6 + Math.random() * 4,
          x: 0,
          y: 0,
        });
      }
    });
  }

  /** Moves the red blood cells along the vessel and works out where each one is. */
  protected updateRbcs(v: Vessel, dt: number) {
    if (this.rbcVessel !== v) this.seedRbcs(v);
    for (const r of this.rbcs) {
      const g = v.paths[r.path];
      r.s += r.speed * dt;
      if (r.s > g.endS + 80) r.s = -20;
      const hw = g.hw[v.index(r.path, r.s)];
      v.point(r.path, r.s, r.d * (hw - 14), tmp);
      r.x = tmp.x;
      r.y = tmp.y;
    }
  }

  /**
   * The tags under tired killer T cells and NK cells, drawn above everything else so a crowd can't
   * hide them. Offsets are screen-aligned world units. Where two tags with words would overlap,
   * the later one shows only its battery, above the cell if a word is in the way below.
   */
  protected tiredTags(sim: Sim): { x: number; y: number; oy: number; stage: 1 | 2; word: boolean }[] {
    const k = this.textK;
    const out: { x: number; y: number; oy: number; stage: 1 | 2; word: boolean }[] = [];
    const words: { x: number; y: number }[] = [];
    for (const c of sim.cells) {
      const stage = c.dead ? 0 : tiredStage(c);
      if (!stage) continue;
      let oy = c.r + 12 + (TAG_H / 2) * k;
      // where the tag lands on screen, in world units
      const p = this.toScreen(c.x, c.y);
      const sx = p.x / this.scale;
      const sy = p.y / this.scale + oy;
      const word = stage === 2 && !words.some((q) => Math.abs(q.x - sx) < TAG_WORD_W * k && Math.abs(q.y - sy) < TAG_H * k);
      if (word) words.push({ x: sx, y: sy });
      else if (words.some((q) => Math.abs(q.x - sx) < ((TAG_WORD_W + TAG_W) / 2) * k && Math.abs(q.y - sy) < TAG_H * k)) oy = -oy;
      out.push({ x: c.x, y: c.y, oy, stage, word });
    }
    // the ones with words go on top
    return out.sort((a, b) => +a.word - +b.word);
  }

  // ------------------------------------------------------------ effects

  handle(e: SimEvent, sim: Sim | null) {
    switch (e.k) {
      case 'cellDeath': {
        const col = CELLS[e.type].color;
        this.burst(e.x, e.y, col, 12, e.r * 3.2, 0.5);
        this.ring(e.x, e.y, e.r * 0.8, e.r * 2.6, col, 0.45, 2);
        break;
      }
      case 'exhausted':
        this.ring(e.x, e.y, 8, 34, '#aeb8cc', 0.8, 1.5);
        break;
      case 'leave':
        this.ring(e.x, e.y, 6, 40, CELLS[e.type].color, 0.7, 1.5);
        break;
      case 'germDeath': {
        const col = GERMS[e.type].color;
        this.burst(e.x, e.y, col, 9, e.r * 3, 0.45);
        this.ring(e.x, e.y, e.r * 0.6, e.r * 2.4, col, 0.35, 1.5);
        break;
      }
      case 'pop':
        this.ring(e.x, e.y, 1, 11, '#e1d2ff', 0.32, 1.6);
        for (let i = 0; i < 5; i++) {
          const a = Math.atan2(e.ny, e.nx) + (Math.random() - 0.5) * 2.2;
          const sp = 60 + Math.random() * 70;
          this.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.3, max: 0.3, size: 1.6, color: '#d9c4ff', kind: 'spark' });
        }
        break;
      case 'engulf':
        this.ring(e.x, e.y, 4, 16, '#9ff5c8', 0.3, 1.4);
        break;
      case 'slip':
        this.ring(e.x, e.y, 6, 14, '#ff9ed8', 0.25, 1);
        break;
      case 'netosis':
        this.ring(e.x, e.y, 10, e.r, '#9ef3ff', 0.55, 2.5);
        this.burst(e.x, e.y, '#bff8ff', 16, e.r, 0.6);
        break;
      case 'histamine':
        this.ring(e.x, e.y, 10, e.r, '#ffc06b', 0.8, 3);
        this.ring(e.x, e.y, 10, e.r * 0.8, '#ffdca8', 0.65, 1.5);
        this.burst(e.x, e.y, '#ffb24a', 18, e.r * 0.9, 0.8);
        break;
      case 'toxin':
        this.ring(e.x, e.y, 6, e.r, '#ff7a45', 0.6, 1.5);
        break;
      case 'organHit':
        this.organHit = 0.35;
        this.vignette = Math.min(1, this.vignette + 0.35);
        this.shake = 0.6;
        this.burst(e.x, e.y, '#ff5a7a', 10, 50, 0.5);
        break;
      case 'divide':
        this.ring(e.x, e.y, 4, 18, '#d7a8ff', 0.35, 1);
        break;
      case 'spawn':
        this.ring(e.x, e.y, 4, 26, CELLS[e.type].color, 0.45, 1.5);
        break;
      case 'upgrade':
        for (let i = 0; i < 12; i++) {
          this.particles.push({ x: e.x + (Math.random() - 0.5) * 30, y: e.y + 10, vx: 0, vy: -40 - Math.random() * 40, life: 0.8, max: 0.8, size: 2, color: '#ffe48a', kind: 'dot' });
        }
        break;
      case 'bonus':
        if (sim) this.text(sim.vessel.paths[0].x[0] - 200, 170, `+${e.amount} ATP`, '#ffd34d');
        break;
      case 'infect':
        // a virus slips into a cell of the vessel wall
        this.ring(e.x, e.y, 22, 6, GERMS[e.germ].color, 0.5, 2);
        this.burst(e.x, e.y, GERMS[e.germ].color, 6, 22, 0.4);
        break;
      case 'bud':
        this.ring(e.x, e.y, 6, 26, '#ffa3b1', 0.4, 1.4);
        break;
      case 'lysis': {
        const col = GERMS[e.type].color;
        this.burst(e.x, e.y, col, 16, e.r * 3.6, 0.6);
        this.ring(e.x, e.y, e.r * 0.8, e.r * 3, col, 0.5, 2.2);
        break;
      }
      case 'apoptosis': {
        // a tidy, self-destruct death: the cell shrinks and breaks into little bubbles
        const col = GERMS[e.type].color;
        this.ring(e.x, e.y, e.r * 1.6, e.r * 0.3, col, 0.5, 2);
        for (let i = 0; i < 7; i++) {
          const a = (i / 7) * TAU + Math.random() * 0.5;
          const sp = 20 + Math.random() * 25;
          this.particles.push({ x: e.x, y: e.y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life: 0.7, max: 0.7, size: 3, color: col, kind: 'dot' });
        }
        break;
      }
      case 'invade':
        this.ring(e.x, e.y, 18, 4, '#ff7ab6', 0.45, 1.8);
        break;
      case 'sprout':
        this.ring(e.x, e.y, 4, 34, GERMS.hyphae.color, 0.6, 2);
        this.burst(e.x, e.y, GERMS.hyphae.color, 8, 30, 0.5);
        break;
      case 'degranulate':
        this.ring(e.x, e.y, 8, e.r, '#ff9466', 0.6, 2.6);
        this.burst(e.x, e.y, '#ff6a3d', 14, e.r * 0.9, 0.55);
        break;
      case 'hivInfect':
        this.ring(e.x, e.y, 34, 8, GERMS.hiv.color, 0.7, 2.6);
        this.burst(e.x, e.y, GERMS.hiv.color, 12, 40, 0.6);
        this.text(e.x, e.y - 40, 'helper T infected!', GERMS.hiv.color);
        break;
      case 'suppress':
        this.ring(e.x, e.y, 30, 10, CELLS.treg.color, 0.5, 1.8);
        break;
      case 'allergy':
        this.ring(e.x, e.y, 10, e.r, '#ffd84a', 0.7, 2.4);
        this.ring(e.x, e.y, 10, e.r * 0.75, '#ffc06b', 0.6, 1.4);
        this.burst(e.x, e.y, '#ffb24a', 12, e.r * 0.8, 0.7);
        break;
    }
  }

  protected burst(x: number, y: number, color: string, n: number, dist: number, life: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = (dist / life) * (0.4 + Math.random() * 0.6);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, size: 1.5 + Math.random() * 2, color, kind: 'dot' });
    }
  }

  protected ring(x: number, y: number, r0: number, r1: number, color: string, life: number, width: number) {
    this.particles.push({ x, y, vx: 0, vy: 0, life, max: life, size: 0, color, kind: 'ring', r0, r1, width });
  }

  text(x: number, y: number, text: string, color: string) {
    this.particles.push({ x, y, vx: 0, vy: -28, life: 1.6, max: 1.6, size: 20, color, kind: 'text', text });
  }

  /** Moves and ages the particles; the ones still alive are drawn after this. */
  protected updateParticles(dt: number) {
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.5 * dt;
      p.vy *= 1 - 2.5 * dt;
    }
  }

  protected pruneParticles() {
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // ------------------------------------------------------------ menu backdrop

  /** The menu's vessel, and the cells and germs drifting along it, moved on by dt. */
  protected menuScene(t: number, dt: number, place: (d: MenuDeco, x: number, y: number) => void) {
    if (!this.menuVessel) {
      this.menuVessel = new Vessel([{ pts: [[1720, 520], [1300, 470], [900, 560], [520, 470], [240, 500], [-80, 500]], hw: [190, 200, 220, 200, 180, 180] }]);
      for (let i = 0; i < 18; i++) {
        const isCell = i % 2 === 0;
        this.deco.push({
          kind: isCell ? 'cell' : 'germ',
          type: isCell ? MENU_CELLS[(i / 2) % MENU_CELLS.length] : MENU_GERMS[((i - 1) / 2) % MENU_GERMS.length],
          s: Math.random() * 1500,
          d: (Math.random() * 2 - 1) * 150,
          speed: 10 + Math.random() * 14,
          ph: Math.random() * 100,
          r: isCell ? 16 : 11,
        });
      }
    }
    const v = this.menuVessel;
    const g = v.paths[0];
    for (const d of this.deco) {
      d.s += d.speed * dt;
      if (d.s > g.endS + 40) d.s = -40;
      v.point(0, d.s, d.d + Math.sin(t * 0.4 + d.ph) * 20, tmp);
      place(d, tmp.x, tmp.y);
    }
    return v;
  }

  clearFx() {
    this.particles = [];
    this.vignette = 0;
    this.organHit = 0;
  }
}

const SHORT: Partial<Record<GermType, string>> = {
  encapsulated: 'capsule',
  fluDrift: 'new flu',
  infected: 'infected',
  hidden: 'hidden',
  merozoite: 'malaria',
  iRBC: 'malaria',
  pollen: 'allergen',
  autoT: 'rogue T',
  stealthTumor: 'tumour',
  tumor: 'tumour',
};

export function shortGerm(t: GermType) {
  return SHORT[t] ?? t;
}

/** Range ring radius for a cell, as the game shows it when the cell is selected. */
export function cellRange(sim: Sim, c: Cell) {
  let R = CELLS[c.type].aggro;
  if (c.type === 'mast') R = sim.mastRadius(c);
  if (c.type === 'helperT') R = sim.auraRadius(c);
  if (c.type === 'treg') R = sim.tregRadius(c);
  if (c.type === 'bcell') R = CELLS.bcell.range;
  if (c.type === 'eosinophil') R = CELLS.eosinophil.range * (c.level >= 3 ? 1.4 : 1);
  return R;
}

/** The ring shown around a chemokine signal while a card is hovered. */
export function hoverRange(hover: CellType) {
  if (hover === 'bcell' || hover === 'mast' || hover === 'helperT' || hover === 'treg' || hover === 'eosinophil') return CELLS[hover].range;
  return CELLS[hover].aggro;
}
