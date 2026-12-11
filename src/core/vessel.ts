import type { PathDef } from './types';

/** World size in game units. The whole game is laid out on this canvas. */
export const WORLD_W = 1600;
export const WORLD_H = 900;
/** Germs that get this far left reach the organ. */
export const ORGAN_FACE_X = 250;
export const ORGAN_X = 128;

const STEP = 5;
const GRID = 10;
const GRID_X0 = -120;
const GRID_Y0 = -40;
const GRID_W = 1880;
const GRID_H = 980;

export interface PathGeom {
  n: number;
  x: Float32Array;
  y: Float32Array;
  tx: Float32Array;
  ty: Float32Array;
  nx: Float32Array;
  ny: Float32Array;
  hw: Float32Array;
  length: number;
  /** Arc length where the organ is reached. */
  endS: number;
  /** For a branch: the path it flows into (-1 for none)... */
  joinPath: number;
  /** ...the arc length on this path where the shared section begins... */
  joinS: number;
  /** ...and the same spot as an arc length on the path it joins. */
  joinAtS: number;
}

export interface Projection {
  path: number;
  i: number;
  /** Signed sideways offset from the centre line. */
  d: number;
  /** Arc length along the path. */
  s: number;
  hw: number;
  inside: boolean;
}

interface Dense {
  x: number[];
  y: number[];
  hw: number[];
  /** Dense index of each control point. */
  ctrl: number[];
}

function catmull(p0: number, p1: number, p2: number, p3: number, t: number): number {
  const t2 = t * t;
  const t3 = t2 * t;
  return 0.5 * (2 * p1 + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t2 + (-p0 + 3 * p1 - 3 * p2 + p3) * t3);
}

function denseSpline(pts: [number, number][], hws: number[], endPhantom?: [number, number]): Dense {
  const n = pts.length;
  const P = (i: number): [number, number] => {
    if (i < 0) return [2 * pts[0][0] - pts[1][0], 2 * pts[0][1] - pts[1][1]];
    if (i >= n) {
      if (endPhantom) return endPhantom;
      return [2 * pts[n - 1][0] - pts[n - 2][0], 2 * pts[n - 1][1] - pts[n - 2][1]];
    }
    return pts[i];
  };
  const out: Dense = { x: [], y: [], hw: [], ctrl: [] };
  const SUB = 60;
  for (let i = 0; i < n - 1; i++) {
    const p0 = P(i - 1);
    const p1 = P(i);
    const p2 = P(i + 1);
    const p3 = P(i + 2);
    out.ctrl.push(out.x.length);
    for (let k = 0; k < SUB; k++) {
      const t = k / SUB;
      out.x.push(catmull(p0[0], p1[0], p2[0], p3[0], t));
      out.y.push(catmull(p0[1], p1[1], p2[1], p3[1], t));
      const e = 0.5 - 0.5 * Math.cos(Math.PI * t);
      out.hw.push(hws[i] + (hws[i + 1] - hws[i]) * e);
    }
  }
  out.ctrl.push(out.x.length);
  out.x.push(pts[n - 1][0]);
  out.y.push(pts[n - 1][1]);
  out.hw.push(hws[n - 1]);
  return out;
}

function polyLength(xs: number[], ys: number[]): number {
  let l = 0;
  for (let i = 1; i < xs.length; i++) l += Math.hypot(xs[i] - xs[i - 1], ys[i] - ys[i - 1]);
  return l;
}

function resample(d: Dense): PathGeom {
  // cumulative length of the dense polyline
  const m = d.x.length;
  const cum = new Float64Array(m);
  for (let i = 1; i < m; i++) cum[i] = cum[i - 1] + Math.hypot(d.x[i] - d.x[i - 1], d.y[i] - d.y[i - 1]);
  const length = cum[m - 1];
  const n = Math.floor(length / STEP) + 1;
  const g: PathGeom = {
    n,
    x: new Float32Array(n),
    y: new Float32Array(n),
    tx: new Float32Array(n),
    ty: new Float32Array(n),
    nx: new Float32Array(n),
    ny: new Float32Array(n),
    hw: new Float32Array(n),
    length: (n - 1) * STEP,
    endS: 0,
    joinPath: -1,
    joinS: 0,
    joinAtS: 0,
  };
  let j = 0;
  for (let i = 0; i < n; i++) {
    const s = i * STEP;
    while (j < m - 2 && cum[j + 1] < s) j++;
    const seg = cum[j + 1] - cum[j] || 1;
    const t = Math.min(1, Math.max(0, (s - cum[j]) / seg));
    g.x[i] = d.x[j] + (d.x[j + 1] - d.x[j]) * t;
    g.y[i] = d.y[j] + (d.y[j + 1] - d.y[j]) * t;
    g.hw[i] = d.hw[j] + (d.hw[j + 1] - d.hw[j]) * t;
  }
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 2);
    const b = Math.min(n - 1, i + 2);
    let tx = g.x[b] - g.x[a];
    let ty = g.y[b] - g.y[a];
    const l = Math.hypot(tx, ty) || 1;
    tx /= l;
    ty /= l;
    g.tx[i] = tx;
    g.ty[i] = ty;
    g.nx[i] = -ty;
    g.ny[i] = tx;
  }
  g.endS = g.length;
  for (let i = 0; i < n; i++) {
    if (g.x[i] <= ORGAN_FACE_X) {
      g.endS = i * STEP;
      break;
    }
  }
  return g;
}

const cache = new Map<string, Vessel>();

export class Vessel {
  paths: PathGeom[] = [];
  organX = ORGAN_X;
  organY = 450;
  private gridPath: Int16Array;
  private gridIdx: Int32Array;
  private gcols: number;
  private grows: number;

  static forLevel(id: string, defs: PathDef[]): Vessel {
    let v = cache.get(id);
    if (!v) {
      v = new Vessel(defs);
      cache.set(id, v);
    }
    return v;
  }

  constructor(defs: PathDef[]) {
    const dense: Dense[] = [];
    const joins: { path: number; ownLen: number; from: number }[] = [];
    defs.forEach((def, pi) => {
      const hws = typeof def.hw === 'number' ? def.pts.map(() => def.hw as number) : def.hw;
      if (def.join) {
        const main = defs[def.join.path];
        const at = def.join.at;
        const mp = main.pts;
        const prev = def.pts[def.pts.length - 2];
        const phantom: [number, number] = [prev[0] + (mp[at + 1][0] - mp[at - 1][0]), prev[1] + (mp[at + 1][1] - mp[at - 1][1])];
        const own = denseSpline(def.pts, hws, phantom);
        const md = dense[def.join.path];
        const from = md.ctrl[at];
        own.x.pop();
        own.y.pop();
        own.hw.pop();
        joins[pi] = { path: def.join.path, ownLen: polyLength(own.x, own.y) + Math.hypot(md.x[from] - own.x[own.x.length - 1], md.y[from] - own.y[own.y.length - 1]), from };
        own.x.push(...md.x.slice(from));
        own.y.push(...md.y.slice(from));
        own.hw.push(...md.hw.slice(from));
        dense[pi] = own;
      } else {
        dense[pi] = denseSpline(def.pts, hws);
      }
    });
    this.paths = dense.map(resample);
    joins.forEach((j, pi) => {
      if (!j) return;
      const g = this.paths[pi];
      g.joinPath = j.path;
      g.joinS = j.ownLen;
      g.joinAtS = polyLength(dense[j.path].x.slice(0, j.from + 1), dense[j.path].y.slice(0, j.from + 1));
    });
    const main = this.paths[0];
    // organ sits around ORGAN_X on the main path
    for (let i = 0; i < main.n; i++) {
      if (main.x[i] <= ORGAN_X) {
        this.organY = main.y[i];
        break;
      }
    }
    this.gcols = Math.ceil(GRID_W / GRID);
    this.grows = Math.ceil(GRID_H / GRID);
    this.gridPath = new Int16Array(this.gcols * this.grows);
    this.gridIdx = new Int32Array(this.gcols * this.grows);
    this.buildGrid();
  }

  private buildGrid() {
    for (let r = 0; r < this.grows; r++) {
      for (let c = 0; c < this.gcols; c++) {
        const px = GRID_X0 + (c + 0.5) * GRID;
        const py = GRID_Y0 + (r + 0.5) * GRID;
        let best = Infinity;
        let bp = 0;
        let bi = 0;
        for (let p = 0; p < this.paths.length; p++) {
          const g = this.paths[p];
          for (let i = 0; i < g.n; i += 2) {
            const dx = px - g.x[i];
            const dy = py - g.y[i];
            const dd = Math.sqrt(dx * dx + dy * dy) - g.hw[i];
            if (dd < best) {
              best = dd;
              bp = p;
              bi = i;
            }
          }
        }
        const k = r * this.gcols + c;
        this.gridPath[k] = bp;
        this.gridIdx[k] = bi;
      }
    }
  }

  /** Index into a path's samples for arc length s. */
  index(path: number, s: number): number {
    const g = this.paths[path];
    const i = Math.round(s / STEP);
    return i < 0 ? 0 : i >= g.n ? g.n - 1 : i;
  }

  /** Point on path at arc length s, shifted sideways by d. */
  point(path: number, s: number, d: number, out: { x: number; y: number }) {
    const g = this.paths[path];
    let f = s / STEP;
    if (f < 0) f = 0;
    if (f > g.n - 1.001) f = g.n - 1.001;
    const i = Math.floor(f);
    const t = f - i;
    const x = g.x[i] + (g.x[i + 1] - g.x[i]) * t;
    const y = g.y[i] + (g.y[i + 1] - g.y[i]) * t;
    const nx = g.nx[i] + (g.nx[i + 1] - g.nx[i]) * t;
    const ny = g.ny[i] + (g.ny[i + 1] - g.ny[i]) * t;
    out.x = x + nx * d;
    out.y = y + ny * d;
    return out;
  }

  halfWidth(path: number, s: number): number {
    return this.paths[path].hw[this.index(path, s)];
  }

  project(x: number, y: number): Projection {
    let c = Math.floor((x - GRID_X0) / GRID);
    let r = Math.floor((y - GRID_Y0) / GRID);
    if (c < 0) c = 0;
    if (c >= this.gcols) c = this.gcols - 1;
    if (r < 0) r = 0;
    if (r >= this.grows) r = this.grows - 1;
    const k = r * this.gcols + c;
    const p = this.gridPath[k];
    const g = this.paths[p];
    const i0 = this.gridIdx[k];
    let bi = i0;
    let best = Infinity;
    const a = Math.max(0, i0 - 8);
    const b = Math.min(g.n - 1, i0 + 8);
    for (let i = a; i <= b; i++) {
      const dx = x - g.x[i];
      const dy = y - g.y[i];
      const dd = dx * dx + dy * dy;
      if (dd < best) {
        best = dd;
        bi = i;
      }
    }
    const dx = x - g.x[bi];
    const dy = y - g.y[bi];
    const d = dx * g.nx[bi] + dy * g.ny[bi];
    const along = dx * g.tx[bi] + dy * g.ty[bi];
    const hw = g.hw[bi];
    return { path: p, i: bi, d, s: bi * STEP + along, hw, inside: Math.abs(d) <= hw && bi * STEP + along <= g.endS + 40 };
  }

  /**
   * Arc length `s` on path `p`, expressed on path `q` when the spot lies in a section the two
   * paths share (a branch shares everything after its junction). Null when it doesn't.
   */
  onPath(p: number, s: number, q: number): number | null {
    if (p === q) return s;
    const P = this.paths[p];
    const Q = this.paths[q];
    if (P.joinPath === q) return s >= P.joinS ? s - P.joinS + P.joinAtS : null;
    if (Q.joinPath === p) return s >= Q.joinAtS ? s - Q.joinAtS + Q.joinS : null;
    if (P.joinPath >= 0 && P.joinPath === Q.joinPath) {
      const m = this.onPath(p, s, P.joinPath);
      return m === null ? null : this.onPath(P.joinPath, m, q);
    }
    return null;
  }

  /**
   * Where to steer when swimming from (x, y) to (tx, ty). Straight lines cut through the
   * wall at bends, so a far target is reached by following the vessel: the waypoint sits
   * `look` units further along it. Returns false when the target can be reached directly.
   */
  waypoint(x: number, y: number, tx: number, ty: number, look: number, margin: number, out: { x: number; y: number }): boolean {
    const a = this.project(x, y);
    const b = this.project(tx, ty);
    let path = a.path;
    let sa = a.s;
    let sb: number | null = this.onPath(b.path, b.s, a.path);
    let db = b.d;
    if (sb === null) {
      const conv = this.onPath(a.path, a.s, b.path);
      if (conv !== null) {
        path = b.path;
        sa = conv;
        sb = b.s;
      } else {
        // different arms of a fork: head for the junction first
        const A = this.paths[a.path];
        sb = A.joinPath >= 0 ? A.joinS : this.paths[b.path].joinAtS;
        db = a.d * 0.5;
      }
    }
    const ds = sb - sa;
    if (Math.abs(ds) <= look) return false;
    const s = sa + Math.sign(ds) * look;
    const g = this.paths[path];
    let d = a.d + (db - a.d) * (look / Math.abs(ds));
    const lim = Math.max(4, g.hw[this.index(path, s)] - margin);
    if (d > lim) d = lim;
    if (d < -lim) d = -lim;
    this.point(path, s, d, out);
    return true;
  }

  isInside(x: number, y: number, margin = 0): boolean {
    const pr = this.project(x, y);
    const g = this.paths[pr.path];
    if (pr.s < 0 || pr.s > g.endS + 30) return false;
    return Math.abs(pr.d) <= pr.hw - margin;
  }

  /** Push a point back inside the vessel, keeping `margin` from the wall. */
  clamp(x: number, y: number, margin: number, out: { x: number; y: number }) {
    const pr = this.project(x, y);
    const g = this.paths[pr.path];
    let s = pr.s;
    let d = pr.d;
    const lim = Math.max(4, pr.hw - margin);
    let moved = false;
    if (d > lim) {
      d = lim;
      moved = true;
    } else if (d < -lim) {
      d = -lim;
      moved = true;
    }
    const maxS = g.endS + 10;
    if (s > maxS) {
      s = maxS;
      moved = true;
    }
    if (s < -60) {
      s = -60;
      moved = true;
    }
    if (!moved) {
      out.x = x;
      out.y = y;
      return out;
    }
    return this.point(pr.path, s, d, out);
  }
}
