import type { Antibody, Cell, Germ, Net, Sim, SimEvent } from '../core/sim';
import { MAX_ANTIGEN } from '../core/sim';
import type { CellType, GermType, OrganId } from '../core/types';
import { Vessel, WORLD_H, WORLD_W } from '../core/vessel';
import { CELLS, CELL_TUNING, GERMS, GERM_TUNING, INFLAM } from '../data/content';
import { drawCell, drawGerm, drawOrgan, rgba } from './art';

type Ctx = CanvasRenderingContext2D;
const TAU = Math.PI * 2;

interface Particle {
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

interface Rbc {
  path: number;
  s: number;
  d: number;
  speed: number;
  rot: number;
  size: number;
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

const tmp = { x: 0, y: 0 };

/**
 * On the inside of a bend tighter than the wall's offset, an offset curve folds back over
 * itself and draws a small notch. Cut each fold out at the point where the curve crosses
 * itself, then round off the corner that leaves. Points are flat [x0, y0, x1, y1, ...];
 * folds are short, so only nearby segments are checked.
 */
function untangle(p: number[], window = 30): number[] {
  const n = p.length / 2;
  if (n < 4) return p;
  const out: number[] = [];
  const corners: number[] = [];
  let i = 0;
  while (i < n - 1) {
    const ax = p[i * 2];
    const ay = p[i * 2 + 1];
    const rx = p[i * 2 + 2] - ax;
    const ry = p[i * 2 + 3] - ay;
    out.push(ax, ay);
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
        next = j + 1;
        break;
      }
    }
    i = next;
  }
  out.push(p[(n - 1) * 2], p[(n - 1) * 2 + 1]);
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

function hash(n: number) {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
}

export class Renderer {
  canvas: HTMLCanvasElement;
  ctx: Ctx;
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
  private bg: HTMLCanvasElement | null = null;
  /**
   * The background and the vessel, drawn together into one canvas and redrawn only a few
   * times a second. The vessel walls are the most expensive thing on screen (five soft
   * full-screen layers), but they wobble slowly, so redrawing them every frame was wasted work.
   */
  private scene: HTMLCanvasElement | null = null;
  private sceneVessel: Vessel | null = null;
  private sceneT = -Infinity;
  /** Battery saver: draw at 1x pixel density and refresh the vessel less often. */
  saver = false;
  private shakeX = 0;
  private shakeY = 0;
  private layer: HTMLCanvasElement | null = null;
  private lctx: CanvasRenderingContext2D | null = null;
  private particles: Particle[] = [];
  private rbcs: Rbc[] = [];
  private rbcVessel: Vessel | null = null;
  organHit = 0;
  vignette = 0;
  private shake = 0;

  constructor(canvas: HTMLCanvasElement) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d')!;
    this.resize();
  }

  resize() {
    this.dpr = this.saver ? 1 : Math.min(2, window.devicePixelRatio || 1);
    this.w = window.innerWidth;
    this.h = window.innerHeight;
    this.canvas.width = Math.round(this.w * this.dpr);
    this.canvas.height = Math.round(this.h * this.dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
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
    this.bg = null;
    this.scene = null;
  }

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

  /** Picks this frame's screen-shake offset (call once per frame, before drawing). */
  private rollShake() {
    this.shakeX = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 6 : 0;
    this.shakeY = this.shake > 0 ? (Math.random() - 0.5) * this.shake * 6 : 0;
  }

  /** Sets ctx to draw in world units (turned a quarter turn when the screen is portrait). */
  private setWorldMatrix(ctx: CanvasRenderingContext2D, dx = 0, dy = 0) {
    const k = this.dpr * this.scale;
    const e = this.dpr * (this.ox + dx);
    const f = this.dpr * (this.oy + dy);
    // turned: world x runs up the screen (germs enter at the top), world y runs left to right
    if (this.rot) ctx.setTransform(0, -k, k, 0, e, f + WORLD_W * k);
    else ctx.setTransform(k, 0, 0, k, e, f);
  }

  private worldTransform() {
    this.setWorldMatrix(this.ctx, this.shakeX, this.shakeY);
  }

  /**
   * Draws text at a world point so it reads upright on screen, offset by (ox, oy) in
   * screen-aligned world units, and enlarged on small screens.
   */
  private uprightText(ctx: Ctx, text: string, x: number, y: number, ox = 0, oy = 0) {
    if (!this.rot && this.textK === 1) {
      ctx.fillText(text, x + ox, y + oy);
      return;
    }
    ctx.save();
    ctx.translate(x, y);
    if (this.rot) ctx.rotate(Math.PI / 2);
    ctx.translate(ox, oy);
    ctx.scale(this.textK, this.textK);
    ctx.fillText(text, 0, 0);
    ctx.restore();
  }

  // ------------------------------------------------------------ background

  private drawBackground(ctx: CanvasRenderingContext2D) {
    if (!this.bg) {
      const c = document.createElement('canvas');
      c.width = this.canvas.width;
      c.height = this.canvas.height;
      const g = c.getContext('2d')!;
      const grad = g.createRadialGradient(c.width * 0.5, c.height * 0.45, 0, c.width * 0.5, c.height * 0.5, Math.max(c.width, c.height) * 0.75);
      grad.addColorStop(0, '#0c1733');
      grad.addColorStop(0.6, '#070f24');
      grad.addColorStop(1, '#03060f');
      g.fillStyle = grad;
      g.fillRect(0, 0, c.width, c.height);
      // faint tissue cells in the background
      for (let i = 0; i < 70; i++) {
        const x = hash(i * 3.1) * c.width;
        const y = hash(i * 7.7) * c.height;
        const r = (12 + hash(i * 1.3) * 40) * this.dpr * this.scale * 1.4;
        g.beginPath();
        g.ellipse(x, y, r, r * (0.6 + hash(i) * 0.4), hash(i * 5) * 3, 0, TAU);
        g.strokeStyle = `rgba(90,130,220,${0.03 + hash(i * 9) * 0.05})`;
        g.lineWidth = 1.5 * this.dpr;
        g.stroke();
        g.fillStyle = `rgba(60,100,200,${0.015 + hash(i * 11) * 0.02})`;
        g.fill();
      }
      this.bg = c;
    }
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(this.bg, 0, 0);
  }

  /** Draws the background and vessel from the cached scene, refreshing it a few times a second. */
  private drawScene(v: Vessel, t: number) {
    const W = this.canvas.width;
    const H = this.canvas.height;
    if (!this.scene || this.scene.width !== W || this.scene.height !== H) {
      this.scene = document.createElement('canvas');
      this.scene.width = W;
      this.scene.height = H;
      this.sceneT = -Infinity;
    }
    // The walls move under 8 px a second, so 12 refreshes a second (6 in battery saver)
    // look the same as 60 or 120.
    const hz = this.saver ? 6 : 12;
    if (this.sceneVessel !== v || t < this.sceneT || t - this.sceneT >= 1 / hz) {
      const sc = this.scene.getContext('2d')!;
      this.drawBackground(sc);
      this.setWorldMatrix(sc);
      this.drawVessel(sc, v, t);
      this.sceneVessel = v;
      this.sceneT = t;
    }
    const ctx = this.ctx;
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    if (this.shakeX || this.shakeY) {
      ctx.fillStyle = '#03060f';
      ctx.fillRect(0, 0, W, H);
    }
    ctx.drawImage(this.scene, this.shakeX * this.dpr, this.shakeY * this.dpr);
  }

  // ------------------------------------------------------------ vessel

  /**
   * Draws into an offscreen layer at full strength, then lays the layer on the canvas once
   * at `alpha`. Overlapping shapes (a branch and the main vessel share walls) therefore
   * never look doubled.
   */
  private withLayer(main: CanvasRenderingContext2D, alpha: number, draw: (c: CanvasRenderingContext2D) => void) {
    if (!this.layer || this.layer.width !== this.canvas.width || this.layer.height !== this.canvas.height) {
      this.layer = document.createElement('canvas');
      this.layer.width = this.canvas.width;
      this.layer.height = this.canvas.height;
      this.lctx = this.layer.getContext('2d')!;
    }
    const l = this.lctx!;
    l.setTransform(1, 0, 0, 1, 0, 0);
    l.clearRect(0, 0, this.layer.width, this.layer.height);
    l.setTransform(main.getTransform());
    l.lineCap = 'round';
    l.lineJoin = 'round';
    draw(l);
    main.save();
    main.setTransform(1, 0, 0, 1, 0, 0);
    main.globalAlpha = alpha;
    main.drawImage(this.layer, 0, 0);
    main.restore();
  }

  private drawVessel(ctx: CanvasRenderingContext2D, v: Vessel, t: number) {
    const WALL = 22;
    // The walls wobble as a function of position (not of distance along a path), so a
    // branch and the main vessel move identically where they share a wall.
    const wob1 = (x: number, y: number) => 5 * Math.sin(x * 0.011 + y * 0.004 + t * 0.8) + 3 * Math.sin(x * 0.027 - y * 0.006 - t * 1.25);
    const wob2 = (x: number, y: number) => 5 * Math.sin(x * 0.012 - y * 0.005 - t * 0.7 + 2) + 3 * Math.sin(x * 0.025 + y * 0.008 + t * 1.1 + 4);
    type Poly = { outer: number[]; inner: number[]; edges: number[][]; ownInner: number[]; ownEdges: number[][] };
    const polys: Poly[] = [];
    v.paths.forEach((g) => {
      const step = 3;
      const top: number[] = [];
      const bot: number[] = [];
      const topO: number[] = [];
      const botO: number[] = [];
      // a branch's own part ends at its junction; after that it is the main vessel
      const own = g.joinPath >= 0 ? Math.round(g.joinS / 5) : g.n;
      let ownLen = 0;
      for (let i = 0; i < g.n; i += step) {
        const x = g.x[i];
        const y = g.y[i];
        const w1 = wob1(x, y);
        const w2 = wob2(x, y);
        const hw = g.hw[i];
        const nx = g.nx[i];
        const ny = g.ny[i];
        top.push(x + nx * (hw + w1), y + ny * (hw + w1));
        bot.push(x - nx * (hw + w2), y - ny * (hw + w2));
        topO.push(x + nx * (hw + w1 + WALL), y + ny * (hw + w1 + WALL));
        botO.push(x - nx * (hw + w2 + WALL), y - ny * (hw + w2 + WALL));
        if (i <= own) ownLen = top.length;
      }
      const loop = (a: number[], b: number[]) => {
        const out = [...a];
        for (let i = b.length - 2; i >= 0; i -= 2) out.push(b[i], b[i + 1]);
        return out;
      };
      const topOwn = untangle(top.slice(0, ownLen));
      const botOwn = untangle(bot.slice(0, ownLen));
      const topIn = untangle(top);
      const botIn = untangle(bot);
      polys.push({
        outer: loop(untangle(topO), untangle(botO)),
        inner: loop(topIn, botIn),
        edges: [topIn, botIn],
        ownInner: loop(topOwn, botOwn),
        ownEdges: [topOwn, botOwn],
      });
    });
    const smoothPoly = (c: CanvasRenderingContext2D, p: number[]) => {
      c.beginPath();
      const n = p.length / 2;
      c.moveTo((p[0] + p[2]) / 2, (p[1] + p[3]) / 2);
      for (let i = 1; i < n; i++) {
        const j = (i + 1) % n;
        c.quadraticCurveTo(p[i * 2], p[i * 2 + 1], (p[i * 2] + p[j * 2]) / 2, (p[i * 2 + 1] + p[j * 2 + 1]) / 2);
      }
      c.closePath();
    };
    const smoothLine = (c: CanvasRenderingContext2D, p: number[]) => {
      c.beginPath();
      const n = p.length / 2;
      if (n < 2) return;
      c.moveTo(p[0], p[1]);
      for (let i = 1; i < n - 1; i++) {
        c.quadraticCurveTo(p[i * 2], p[i * 2 + 1], (p[i * 2] + p[i * 2 + 2]) / 2, (p[i * 2 + 1] + p[i * 2 + 3]) / 2);
      }
      c.lineTo(p[(n - 1) * 2], p[(n - 1) * 2 + 1]);
    };
    // 1. wall bands
    this.withLayer(ctx, 0.55, (c) => {
      c.fillStyle = 'rgb(40,86,170)';
      for (const p of polys) {
        smoothPoly(c, p.outer);
        c.fill();
      }
    });
    // 2. soft outer glow along the walls
    this.withLayer(ctx, 0.18, (c) => {
      c.strokeStyle = 'rgb(120,180,255)';
      c.lineWidth = 30;
      for (const p of polys)
        for (const e of p.edges) {
          smoothLine(c, e);
          c.stroke();
        }
    });
    // 3. endothelial cell nuclei lining the wall
    this.withLayer(ctx, 0.35, (c) => {
      c.fillStyle = 'rgb(170,215,255)';
      v.paths.forEach((g) => {
        const last = g.joinPath >= 0 ? Math.round(g.joinS / 5) - 6 : g.n;
        for (let i = 4; i < last; i += 7) {
          // signed curvature: positive when the vessel bends towards the +normal side
          const a = Math.max(0, i - 2);
          const b = Math.min(g.n - 1, i + 2);
          const k = (g.tx[a] * g.ty[b] - g.ty[a] * g.tx[b]) / Math.max(1, (b - a) * 5);
          for (const side of [1, -1]) {
            const w = side > 0 ? wob1(g.x[i], g.y[i]) : wob2(g.x[i], g.y[i]);
            const off = g.hw[i] + w + 10;
            // on the inside of a tight bend the nuclei would crowd together, so leave them out
            if (side * k * off > 0.7) continue;
            const x = g.x[i] + g.nx[i] * off * side;
            const y = g.y[i] + g.ny[i] * off * side;
            c.beginPath();
            c.ellipse(x, y, 4.2, 1.8, Math.atan2(g.ty[i], g.tx[i]), 0, TAU);
            c.fill();
          }
        }
      });
    });
    // 4. bright lumen edge: a wide soft line and a crisp core
    this.withLayer(ctx, 0.35, (c) => {
      c.strokeStyle = 'rgb(110,175,255)';
      c.lineWidth = 9;
      for (const p of polys)
        for (const e of p.edges) {
          smoothLine(c, e);
          c.stroke();
        }
    });
    this.withLayer(ctx, 0.85, (c) => {
      c.strokeStyle = 'rgb(170,215,255)';
      c.lineWidth = 2.6;
      for (const p of polys)
        for (const e of p.edges) {
          smoothLine(c, e);
          c.stroke();
        }
    });
    // 5. lumen (blood) on top, which hides walls where branches join
    ctx.fillStyle = '#0b1c40';
    for (const p of polys) {
      smoothPoly(ctx, p.inner);
      ctx.fill();
    }
    // 6. a thin inner edge so the lumen boundary reads crisply. A branch draws only its own
    // part, and no edge is drawn across the open mouth of another vessel.
    polys.forEach((p, pi) => {
      ctx.save();
      polys.forEach((q, qi) => {
        if (qi === pi) return;
        ctx.beginPath();
        ctx.rect(-400, -400, WORLD_W + 800, WORLD_H + 800);
        const n = q.ownInner.length / 2;
        if (n < 3) return;
        ctx.moveTo(q.ownInner[0], q.ownInner[1]);
        for (let i = 1; i < n; i++) ctx.lineTo(q.ownInner[i * 2], q.ownInner[i * 2 + 1]);
        ctx.closePath();
        ctx.clip('evenodd');
      });
      ctx.strokeStyle = 'rgba(150,200,255,0.25)';
      ctx.lineWidth = 1.2;
      for (const e of p.ownEdges) {
        smoothLine(ctx, e);
        ctx.stroke();
      }
      ctx.restore();
    });
    // 7. plasma sheen: soft gradient bands along the centre
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    for (const g of v.paths) {
      ctx.beginPath();
      const last = g.joinPath >= 0 ? Math.round(g.joinS / 5) : g.n;
      for (let i = 0; i < last; i += 6) {
        const x = g.x[i];
        const y = g.y[i];
        if (i === 0) ctx.moveTo(x, y);
        else ctx.lineTo(x, y);
      }
      ctx.strokeStyle = 'rgba(40,80,160,0.09)';
      ctx.lineWidth = 140;
      ctx.lineCap = 'round';
      ctx.stroke();
    }
    ctx.restore();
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
        });
      }
    });
  }

  private drawRbcs(v: Vessel, dt: number, t: number) {
    if (this.rbcVessel !== v) this.seedRbcs(v);
    const ctx = this.ctx;
    ctx.beginPath();
    for (const r of this.rbcs) {
      const g = v.paths[r.path];
      r.s += r.speed * dt;
      if (r.s > g.endS + 80) r.s = -20;
      const hw = g.hw[v.index(r.path, r.s)];
      v.point(r.path, r.s, r.d * (hw - 14), tmp);
      const a = r.rot + t * 0.3;
      ctx.moveTo(tmp.x + r.size, tmp.y);
      ctx.ellipse(tmp.x, tmp.y, r.size, r.size * (0.55 + 0.35 * Math.abs(Math.sin(a))), a * 0.2, 0, TAU);
    }
    ctx.strokeStyle = 'rgba(214,82,120,0.42)';
    ctx.lineWidth = 1.6;
    ctx.stroke();
    ctx.fillStyle = 'rgba(160,40,80,0.12)';
    ctx.fill();
    ctx.beginPath();
    for (const r of this.rbcs) {
      const g = v.paths[r.path];
      const hw = g.hw[v.index(r.path, r.s)];
      v.point(r.path, r.s, r.d * (hw - 14), tmp);
      ctx.moveTo(tmp.x + r.size * 0.35, tmp.y);
      ctx.arc(tmp.x, tmp.y, r.size * 0.35, 0, TAU);
    }
    ctx.strokeStyle = 'rgba(214,82,120,0.25)';
    ctx.lineWidth = 1;
    ctx.stroke();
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

  private burst(x: number, y: number, color: string, n: number, dist: number, life: number) {
    for (let i = 0; i < n; i++) {
      const a = Math.random() * TAU;
      const sp = (dist / life) * (0.4 + Math.random() * 0.6);
      this.particles.push({ x, y, vx: Math.cos(a) * sp, vy: Math.sin(a) * sp, life, max: life, size: 1.5 + Math.random() * 2, color, kind: 'dot' });
    }
  }

  private ring(x: number, y: number, r0: number, r1: number, color: string, life: number, width: number) {
    this.particles.push({ x, y, vx: 0, vy: 0, life, max: life, size: 0, color, kind: 'ring', r0, r1, width });
  }

  text(x: number, y: number, text: string, color: string) {
    this.particles.push({ x, y, vx: 0, vy: -28, life: 1.6, max: 1.6, size: 20, color, kind: 'text', text });
  }

  private drawParticles(dt: number) {
    const ctx = this.ctx;
    for (const p of this.particles) {
      p.life -= dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.vx *= 1 - 2.5 * dt;
      p.vy *= 1 - 2.5 * dt;
      const k = Math.max(0, p.life / p.max);
      if (p.kind === 'dot' || p.kind === 'spark') {
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * (0.5 + 0.5 * k), 0, TAU);
        ctx.fillStyle = rgba(p.color, k);
        ctx.fill();
      } else if (p.kind === 'ring') {
        const r = p.r0! + (p.r1! - p.r0!) * (1 - k * k);
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, TAU);
        ctx.strokeStyle = rgba(p.color, k * 0.9);
        ctx.lineWidth = p.width! * (0.5 + k);
        ctx.stroke();
      } else if (p.kind === 'text') {
        ctx.font = `700 ${p.size}px ui-rounded, "Nunito", system-ui, sans-serif`;
        ctx.textAlign = 'center';
        ctx.fillStyle = rgba(p.color, Math.min(1, k * 2));
        this.uprightText(ctx, p.text!, p.x, p.y);
      }
    }
    this.particles = this.particles.filter((p) => p.life > 0);
  }

  // ------------------------------------------------------------ frame

  drawGame(sim: Sim, view: ViewState, t: number, dt: number) {
    const ctx = this.ctx;
    this.shake = Math.max(0, this.shake - dt * 2);
    this.organHit = Math.max(0, this.organHit - dt);
    this.vignette = Math.max(0, this.vignette - dt * 0.8);
    this.rollShake();
    const v = sim.vessel;
    this.drawScene(v, t);
    this.worldTransform();
    this.drawRbcs(v, dt, t);

    // NETs under everything
    for (const n of sim.nets) this.drawNet(n, t);

    // helper T auras
    for (const c of sim.cells) {
      if (c.type !== 'helperT') continue;
      const R = sim.auraRadius(c);
      const g = ctx.createRadialGradient(c.x, c.y, R * 0.2, c.x, c.y, R);
      g.addColorStop(0, 'rgba(127,168,255,0.10)');
      g.addColorStop(1, 'rgba(127,168,255,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, R, 0, TAU);
      ctx.fill();
      ctx.setLineDash([6, 10]);
      ctx.lineDashOffset = -t * 12;
      ctx.strokeStyle = 'rgba(127,168,255,0.28)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // regulatory T cell glows
    for (const c of sim.cells) {
      if (c.type !== 'treg') continue;
      const R = sim.tregRadius(c);
      const g = ctx.createRadialGradient(c.x, c.y, R * 0.15, c.x, c.y, R);
      g.addColorStop(0, 'rgba(159,240,230,0.10)');
      g.addColorStop(1, 'rgba(159,240,230,0)');
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(c.x, c.y, R, 0, TAU);
      ctx.fill();
      ctx.setLineDash([3, 9]);
      ctx.lineDashOffset = t * 8;
      ctx.strokeStyle = 'rgba(159,240,230,0.3)';
      ctx.lineWidth = 1.2;
      ctx.stroke();
      ctx.setLineDash([]);
    }

    // chemokine signal
    if (sim.signal) this.drawSignal(sim.signal.x, sim.signal.y, t, view.hoverCard);

    // selection range
    const sel = view.selectedCell ? sim.cellById.get(view.selectedCell) : undefined;
    if (sel) this.drawRange(sim, sel, t);
    if (view.showRanges) for (const c of sim.cells) if (c !== sel && !c.resident && (c.type === 'bcell' || c.type === 'mast' || c.type === 'eosinophil')) this.drawRange(sim, c, t, 0.35);

    // germs (free ones first), then cells, then held germs on top of their holder
    for (const g of sim.germs) if (!g.heldBy) this.drawGermEntity(sim, g, t);
    for (const c of sim.cells) this.drawCellEntity(sim, c, t, c.id === view.selectedCell);
    for (const g of sim.germs) if (g.heldBy) this.drawGermEntity(sim, g, t);
    for (const a of sim.antibodies) this.drawAntibody(a, t);

    // the organ sits at the end of the vessel; live toxins in the blood make it glow sickly green
    const health = sim.organHp / sim.organMax;
    let toxic = 0;
    for (const g of sim.germs) if ((GERMS[g.type].toxin && g.neutralized <= 0) || g.type === 'hyphae') toxic++;
    if (toxic > 0) {
      const a = Math.min(0.5, 0.12 + toxic * 0.03) * (0.75 + 0.25 * Math.sin(t * 3));
      const gl = ctx.createRadialGradient(v.organX, v.organY, 30, v.organX, v.organY, 150);
      gl.addColorStop(0, `rgba(150,255,90,${a})`);
      gl.addColorStop(1, 'rgba(150,255,90,0)');
      ctx.fillStyle = gl;
      ctx.beginPath();
      ctx.arc(v.organX, v.organY, 150, 0, TAU);
      ctx.fill();
    }
    drawOrgan(ctx, sim.level.organ, v.organX, v.organY, 210, t, health, this.organHit);
    ctx.font = '600 15px ui-rounded, "Nunito", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillStyle = 'rgba(255,170,200,0.75)';
    // turned for portrait, the organ sits at the bottom edge, so its name goes above it
    this.uprightText(ctx, sim.level.organName.toUpperCase().split('').join(' '), v.organX, v.organY, 0, this.rot ? -118 : 128);

    this.drawParticles(dt);

    // inflammation: the tissue flushes red and swells as it builds up
    if (sim.inflamOn && sim.inflam > 20) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const W = this.canvas.width;
      const H = this.canvas.height;
      const over = sim.inflam > INFLAM.threshold;
      const k = Math.min(1, (sim.inflam - 20) / 80) * (over ? 0.85 + 0.15 * Math.sin(t * 5) : 1);
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.3, W / 2, H / 2, Math.max(W, H) * 0.75);
      g.addColorStop(0, `rgba(255,120,60,${0.05 * k})`);
      g.addColorStop(1, `rgba(255,70,40,${0.32 * k})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
      this.worldTransform();
    }

    // red vignette when the organ is hurt
    if (this.vignette > 0.01) {
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      const W = this.canvas.width;
      const H = this.canvas.height;
      const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
      g.addColorStop(0, 'rgba(255,0,40,0)');
      g.addColorStop(1, `rgba(255,20,60,${0.35 * this.vignette})`);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, W, H);
    }
  }

  private drawGermEntity(sim: Sim, g: Germ, t: number) {
    let ang = g.heldBy ? g.phase : Math.atan2(g.vy, g.vx || -1);
    if (g.wall) {
      // stuck to the wall: face into the vessel
      const p = sim.vessel.paths[g.path];
      const i = sim.vessel.index(g.path, g.s);
      ang = Math.atan2(-g.wall * p.ny[i], -g.wall * p.nx[i]);
    }
    let ripe = 0;
    let growth = 0;
    if (g.type === 'infected' || g.type === 'hidden') {
      const T = GERM_TUNING[g.type];
      ripe = (g.count + 1 - Math.max(0, Math.min(1, g.actT / T.budEvery))) / (T.buds + 1);
    } else if (g.type === 'iRBC') ripe = 1 - g.actT / GERM_TUNING.iRBC.burstAfter[1];
    else if (g.type === 'hyphae') growth = (g.maxHp / (GERM_TUNING.hyphae.hp * sim.hpMul) - 1) / (GERM_TUNING.hyphae.maxGrow - 1);
    drawGerm(this.ctx, g.type, g.x, g.y, g.r, t, g.phase, {
      angle: ang,
      flash: g.flash,
      opsonized: g.opsonized > 0,
      neutralized: g.neutralized > 0,
      slowed: g.slowT > 0 && !g.heldBy,
      alpha: g.heldBy ? 0.8 : 1,
      scale: g.heldBy ? 0.75 : 1,
      src: g.src,
      ripe,
      growth,
      suppressed: g.suppressed > 0,
    });
    if (!g.heldBy && g.hp < g.maxHp) {
      const ctx = this.ctx;
      const w = Math.max(22, g.r * 1.7);
      const k = Math.max(0, g.hp / g.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(g.x - w / 2, g.y - g.r - 12, w, 3);
      ctx.fillStyle = k > 0.5 ? '#9cf7b6' : k > 0.25 ? '#ffd166' : '#ff6b6b';
      ctx.fillRect(g.x - w / 2, g.y - g.r - 12, w * k, 3);
    }
    if (sim.focusId === g.id) {
      const ctx = this.ctx;
      ctx.save();
      ctx.translate(g.x, g.y);
      ctx.rotate(t * 1.5);
      ctx.beginPath();
      ctx.arc(0, 0, g.r + 12, 0, TAU);
      ctx.setLineDash([5, 5]);
      ctx.strokeStyle = 'rgba(255,240,150,0.95)';
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.setLineDash([]);
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2;
        ctx.beginPath();
        ctx.moveTo(Math.cos(a) * (g.r + 8), Math.sin(a) * (g.r + 8));
        ctx.lineTo(Math.cos(a) * (g.r + 18), Math.sin(a) * (g.r + 18));
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  private drawCellEntity(sim: Sim, c: Cell, t: number, selected: boolean) {
    const ctx = this.ctx;
    const def = CELLS[c.type];
    const lifeLeft = Math.max(0, 1 - c.age / c.life);
    const fade = c.life - c.age < 1.5 ? 0.55 + 0.45 * Math.abs(Math.sin(t * 10)) : 1;
    let charge = 1;
    if (c.type === 'mast') charge = c.resident ? (c.actT > 0 ? 0.35 : 1) : (c.charges - (c.actT > 0 ? Math.min(1, c.actT / CELL_TUNING.mast.cooldown) * 0.5 : 0)) / (CELL_TUNING.mast.granules + (c.level >= 2 ? 1 : 0));
    else if (c.type === 'eosinophil') charge = c.charges / (CELL_TUNING.eosinophil.granules + (c.level >= 2 ? 3 : 0));
    let aim: number | undefined;
    if (c.type === 'killerT' || c.type === 'nk') {
      const tg = c.latch ? sim.germById.get(c.latch) : c.target ? sim.germById.get(c.target) : undefined;
      if (tg) aim = Math.atan2(tg.y - c.y, tg.x - c.x);
    }
    if (selected) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r + 10, 0, TAU);
      ctx.strokeStyle = 'rgba(255,240,150,0.9)';
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (c.buffPhago > 1 || c.buffB > 1) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r + 5, 0, TAU);
      ctx.strokeStyle = `rgba(127,168,255,${0.35 + 0.2 * Math.sin(t * 4 + c.phase)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    if (c.calm && c.type !== 'treg') {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r + 7, 0, TAU);
      ctx.strokeStyle = `rgba(159,240,230,${0.3 + 0.15 * Math.sin(t * 2 + c.phase)})`;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    if (c.buffKill > 1 || c.buffEo > 1) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r + 5, 0, TAU);
      ctx.strokeStyle = `rgba(127,168,255,${0.35 + 0.2 * Math.sin(t * 4 + c.phase)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    drawCell(ctx, c.type, c.x, c.y, c.r, t, c.phase, {
      level: c.level,
      flash: c.flash,
      carrying: c.type === 'dendritic' && c.state !== 'go' ? c.antigen : null,
      charge,
      alpha: fade * (c.type === 'dendritic' && c.state === 'migrate' ? 0.75 : 1),
      resident: c.resident,
      calm: c.calm,
      aim,
    });
    // life ring (cells that live here don't wear out)
    if (!c.resident) {
      ctx.beginPath();
      ctx.arc(c.x, c.y, c.r + 4, -Math.PI / 2, -Math.PI / 2 + TAU * lifeLeft);
      ctx.strokeStyle = rgba(def.color, 0.35);
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    // HP pips when hurt
    if (c.hp < c.maxHp) {
      const w = 26;
      const k = Math.max(0, c.hp / c.maxHp);
      ctx.fillStyle = 'rgba(0,0,0,0.45)';
      ctx.fillRect(c.x - w / 2, c.y + c.r + 7, w, 3);
      ctx.fillStyle = k > 0.5 ? '#7ef0c0' : k > 0.25 ? '#ffd166' : '#ff6b6b';
      ctx.fillRect(c.x - w / 2, c.y + c.r + 7, w * k, 3);
    }
    // stars for upgrades
    if (c.level > 1) {
      ctx.fillStyle = '#ffd34d';
      ctx.font = '700 11px system-ui, sans-serif';
      ctx.textAlign = 'center';
      this.uprightText(ctx, '★'.repeat(c.level - 1), c.x, c.y, 0, -c.r - 8);
    }
    // B cell antigen label / DC target
    if (c.type === 'bcell' && c.antigen) {
      ctx.font = '600 11px ui-rounded, "Nunito", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(GERMS[c.antigen].color, 0.9);
      this.uprightText(ctx, 'anti-' + shortGerm(c.antigen), c.x, c.y, 0, c.r + 22);
    }
    if (c.type === 'dendritic' && c.state === 'go' && c.antigen) {
      ctx.font = '600 11px ui-rounded, "Nunito", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = rgba(GERMS[c.antigen].color, 0.85);
      this.uprightText(ctx, 'seeking ' + shortGerm(c.antigen), c.x, c.y, 0, c.r + 24);
    }
    if (c.type === 'dendritic' && c.state === 'migrate') {
      ctx.font = '600 11px ui-rounded, "Nunito", system-ui, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = 'rgba(255,214,92,0.85)';
      this.uprightText(ctx, 'to lymph node', c.x, c.y, 0, c.r + 24);
    }
  }

  private drawRange(sim: Sim, c: Cell, t: number, alpha = 1) {
    const ctx = this.ctx;
    let R = CELLS[c.type].aggro;
    if (c.type === 'mast') R = sim.mastRadius(c);
    if (c.type === 'helperT') R = sim.auraRadius(c);
    if (c.type === 'treg') R = sim.tregRadius(c);
    if (c.type === 'bcell') R = CELLS.bcell.range;
    if (c.type === 'eosinophil') R = CELLS.eosinophil.range * (c.level >= 3 ? 1.4 : 1);
    ctx.beginPath();
    ctx.arc(c.x, c.y, R, 0, TAU);
    ctx.fillStyle = rgba(CELLS[c.type].color, 0.05 * alpha);
    ctx.fill();
    ctx.setLineDash([4, 8]);
    ctx.lineDashOffset = -t * 10;
    ctx.strokeStyle = rgba(CELLS[c.type].color, 0.45 * alpha);
    ctx.lineWidth = 1.5;
    ctx.stroke();
    ctx.setLineDash([]);
  }

  private drawSignal(x: number, y: number, t: number, hover: CellType | null) {
    const ctx = this.ctx;
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.7 + i / 3) % 1;
      ctx.beginPath();
      ctx.arc(x, y, 8 + k * 46, 0, TAU);
      ctx.strokeStyle = `rgba(120,255,210,${0.55 * (1 - k)})`;
      ctx.lineWidth = 2;
      ctx.stroke();
    }
    ctx.beginPath();
    ctx.arc(x, y, 5, 0, TAU);
    ctx.fillStyle = 'rgba(160,255,225,0.95)';
    ctx.fill();
    // label on a dark pill below the rings, where arriving cells won't cover it
    ctx.font = '600 12px ui-rounded, "Nunito", system-ui, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    const label = 'chemokine signal';
    const lw = ctx.measureText(label).width + 16;
    // drawn in a screen-aligned frame, so it stays upright and readable when the world is turned
    ctx.save();
    ctx.translate(x, y);
    if (this.rot) ctx.rotate(Math.PI / 2);
    ctx.translate(0, 58);
    ctx.scale(this.textK, this.textK);
    ctx.beginPath();
    ctx.roundRect(-lw / 2, 0, lw, 20, 10);
    ctx.fillStyle = 'rgba(6,18,40,0.72)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(120,255,210,0.35)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.fillStyle = 'rgba(170,255,228,0.92)';
    ctx.fillText(label, 0, 10.5);
    ctx.restore();
    ctx.textBaseline = 'alphabetic';
    if (hover) {
      let R = CELLS[hover].aggro;
      if (hover === 'bcell' || hover === 'mast' || hover === 'helperT' || hover === 'treg' || hover === 'eosinophil') R = CELLS[hover].range;
      ctx.beginPath();
      ctx.arc(x, y, R, 0, TAU);
      ctx.setLineDash([4, 8]);
      ctx.strokeStyle = rgba(CELLS[hover].color, 0.5);
      ctx.lineWidth = 1.5;
      ctx.stroke();
      ctx.setLineDash([]);
    }
  }

  private drawNet(n: Net, t: number) {
    const ctx = this.ctx;
    const k = Math.min(1, n.age / 0.4) * Math.min(1, (n.life - n.age) / 1.5);
    const pts: [number, number][] = [];
    for (let i = 0; i < 16; i++) {
      const a = hash(n.seed + i) * TAU;
      const r = Math.sqrt(hash(n.seed * 1.7 + i)) * n.r;
      pts.push([n.x + Math.cos(a) * r + Math.sin(t * 1.5 + i) * 2, n.y + Math.sin(a) * r + Math.cos(t * 1.3 + i) * 2]);
    }
    ctx.beginPath();
    for (let i = 0; i < pts.length; i++) {
      for (let j = i + 1; j < pts.length; j++) {
        const dx = pts[i][0] - pts[j][0];
        const dy = pts[i][1] - pts[j][1];
        if (dx * dx + dy * dy < (n.r * 0.75) ** 2) {
          ctx.moveTo(pts[i][0], pts[i][1]);
          const mx = (pts[i][0] + pts[j][0]) / 2 + Math.sin(t + i + j) * 4;
          const my = (pts[i][1] + pts[j][1]) / 2 + Math.cos(t + i * j) * 4;
          ctx.quadraticCurveTo(mx, my, pts[j][0], pts[j][1]);
        }
      }
    }
    ctx.strokeStyle = `rgba(170,245,255,${0.4 * k})`;
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(n.x, n.y, n.r, 0, TAU);
    ctx.fillStyle = `rgba(120,230,255,${0.05 * k})`;
    ctx.fill();
    ctx.strokeStyle = `rgba(150,240,255,${0.2 * k})`;
    ctx.stroke();
  }

  private drawAntibody(a: Antibody, t: number) {
    const ctx = this.ctx;
    const pos = (u: number) => {
      const mx = (a.x0 + a.tx) / 2;
      const my = (a.y0 + a.ty) / 2;
      const dx = a.tx - a.x0;
      const dy = a.ty - a.y0;
      const l = Math.hypot(dx, dy) || 1;
      const cx = mx + (-dy / l) * a.bulge;
      const cy = my + (dx / l) * a.bulge;
      const w = 1 - u;
      return [w * w * a.x0 + 2 * w * u * cx + u * u * a.tx, w * w * a.y0 + 2 * w * u * cy + u * u * a.ty];
    };
    const u = Math.min(1, a.t);
    // fading trail along the arc
    ctx.beginPath();
    for (let k = 0; k <= 6; k++) {
      const p = pos(Math.max(0, u - 0.22 + (k / 6) * 0.22));
      if (k === 0) ctx.moveTo(p[0], p[1]);
      else ctx.lineTo(p[0], p[1]);
    }
    ctx.strokeStyle = 'rgba(190,160,255,0.35)';
    ctx.lineWidth = 2;
    ctx.stroke();
    const p1 = pos(Math.max(0, u - 0.03));
    const ang = Math.atan2(a.y - p1[1], a.x - p1[0]);
    ctx.save();
    ctx.translate(a.x, a.y);
    ctx.rotate(ang + Math.PI / 2 + Math.sin(t * 20) * 0.1);
    ctx.beginPath();
    ctx.moveTo(0, 6);
    ctx.lineTo(0, 0);
    ctx.lineTo(-4.5, -5);
    ctx.moveTo(0, 0);
    ctx.lineTo(4.5, -5);
    ctx.lineCap = 'round';
    ctx.strokeStyle = 'rgba(200,170,255,0.35)';
    ctx.lineWidth = 5;
    ctx.stroke();
    ctx.strokeStyle = '#e6d9ff';
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.restore();
  }

  // ------------------------------------------------------------ menu backdrop

  private menuVessel: Vessel | null = null;
  private deco: { kind: 'cell' | 'germ'; type: string; s: number; d: number; speed: number; ph: number; r: number }[] = [];

  drawMenu(t: number, dt: number, organ: OrganId = 'heart') {
    if (!this.menuVessel) {
      this.menuVessel = new Vessel([{ pts: [[1720, 520], [1300, 470], [900, 560], [520, 470], [240, 500], [-80, 500]], hw: [190, 200, 220, 200, 180, 180] }]);
      const cellTypes: CellType[] = ['neutrophil', 'macrophage', 'killerT', 'mast', 'dendritic', 'nk', 'bcell', 'eosinophil', 'helperT', 'treg'];
      const germTypes: GermType[] = ['bacteria', 'virus', 'encapsulated', 'flu', 'yeast', 'toxin', 'merozoite', 'pollen', 'hiv', 'spore'];
      for (let i = 0; i < 18; i++) {
        const isCell = i % 2 === 0;
        this.deco.push({
          kind: isCell ? 'cell' : 'germ',
          type: isCell ? cellTypes[(i / 2) % cellTypes.length] : germTypes[((i - 1) / 2) % germTypes.length],
          s: Math.random() * 1500,
          d: (Math.random() * 2 - 1) * 150,
          speed: 10 + Math.random() * 14,
          ph: Math.random() * 100,
          r: isCell ? 16 : 11,
        });
      }
    }
    const v = this.menuVessel;
    this.rollShake();
    this.drawScene(v, t);
    this.worldTransform();
    this.drawRbcs(v, dt, t);
    const g = v.paths[0];
    for (const d of this.deco) {
      d.s += d.speed * dt;
      if (d.s > g.endS + 40) d.s = -40;
      v.point(0, d.s, d.d + Math.sin(t * 0.4 + d.ph) * 20, tmp);
      if (d.kind === 'cell') drawCell(this.ctx, d.type as CellType, tmp.x, tmp.y, d.r, t, d.ph, { alpha: 0.45 });
      else drawGerm(this.ctx, d.type as GermType, tmp.x, tmp.y, d.r, t, d.ph, { angle: Math.PI, alpha: 0.5 });
    }
    drawOrgan(this.ctx, organ, v.organX, v.organY, 200, t, 1);
    this.drawParticles(dt);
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

export { MAX_ANTIGEN };
