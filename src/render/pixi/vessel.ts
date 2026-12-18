// The vessel walls for the WebGL renderer. Their shapes are worked out once per level and
// stored on the graphics card; the slow wobble of the walls is then done by the graphics card
// too (in a vertex shader), so redrawing the walls costs the processor almost nothing.
//
// The look follows the canvas renderer layer by layer. Each translucent layer is drawn solid
// into a scratch texture and laid on the scene once at its own strength, like the canvas
// version does, so where a branch and the main vessel overlap the walls never look doubled.
import { Container, Mesh, MeshGeometry, RenderTexture, Shader, Sprite, type Renderer } from 'pixi.js';
import type { Vessel } from '../../core/vessel';
import { TAU, untangle } from '../base';

const WALL = 22;

const VERT = `
attribute vec2 aPosition;
attribute vec2 aNormal;
attribute vec3 aCenter;
uniform mat3 uProjectionMatrix;
uniform mat3 uWorldTransformMatrix;
uniform mat3 uTransformMatrix;
uniform float uTime;
float wob(vec2 c, float side) {
  if (side < 1.5) return 5.0 * sin(c.x * 0.011 + c.y * 0.004 + uTime * 0.8) + 3.0 * sin(c.x * 0.027 - c.y * 0.006 - uTime * 1.25);
  return 5.0 * sin(c.x * 0.012 - c.y * 0.005 - uTime * 0.7 + 2.0) + 3.0 * sin(c.x * 0.025 + c.y * 0.008 + uTime * 1.1 + 4.0);
}
void main() {
  vec2 p = aPosition + aNormal * wob(aCenter.xy, aCenter.z);
  mat3 mvp = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix;
  gl_Position = vec4((mvp * vec3(p, 1.0)).xy, 0.0, 1.0);
}
`;

const FRAG = `
uniform vec4 uRGBA;
void main() {
  gl_FragColor = vec4(uRGBA.rgb * uRGBA.a, uRGBA.a);
}
`;

/** Vertices for one layer: base position, the direction the wobble moves it, and what drives the wobble. */
class Build {
  pos: number[] = [];
  nrm: number[] = [];
  cen: number[] = [];
  idx: number[] = [];
  vert(x: number, y: number, nx: number, ny: number, cx: number, cy: number, side: number) {
    this.pos.push(x, y);
    this.nrm.push(nx, ny);
    this.cen.push(cx, cy, side);
    return this.pos.length / 2 - 1;
  }
  mesh(shader: Shader) {
    const geometry = new MeshGeometry({
      positions: new Float32Array(this.pos),
      uvs: new Float32Array(this.pos.length),
      indices: new Uint32Array(this.idx),
    });
    geometry.addAttribute('aNormal', { buffer: new Float32Array(this.nrm), format: 'float32x2' });
    geometry.addAttribute('aCenter', { buffer: new Float32Array(this.cen), format: 'float32x3' });
    return new Mesh<MeshGeometry, Shader>({ geometry, shader });
  }
}

/** A line along the vessel: points at rest, plus for each point the vessel point it hangs from. */
interface Edge {
  pts: number[];
  /** Per point: normal x, y (pointing out of the lumen on this side), centre x, y. */
  ref: number[];
  side: number;
}

function makeShader(r: number, g: number, b: number, a: number) {
  return Shader.from({
    gl: { vertex: VERT, fragment: FRAG, name: 'vessel' },
    resources: {
      vesselUniforms: {
        uTime: { value: 0, type: 'f32' },
        uRGBA: { value: new Float32Array([r / 255, g / 255, b / 255, a]), type: 'vec4<f32>' },
      },
    },
  });
}

/** Adds a thick line along `e` (width in world units), as a strip of triangles. */
function strip(b: Build, e: Edge, width: number, wobbles = true) {
  const p = e.pts;
  const n = p.length / 2;
  if (n < 2) return;
  const hw = width / 2;
  let prev = -1;
  for (let i = 0; i < n; i++) {
    const a = Math.max(0, i - 1);
    const c = Math.min(n - 1, i + 1);
    let tx = p[c * 2] - p[a * 2];
    let ty = p[c * 2 + 1] - p[a * 2 + 1];
    const tl = Math.hypot(tx, ty) || 1;
    tx /= tl;
    ty /= tl;
    // the strip's own sideways direction, widened at corners (capped so sharp corners don't spike)
    let mx = -ty;
    let my = tx;
    if (i > 0 && i < n - 1) {
      const ux = p[i * 2] - p[a * 2];
      const uy = p[i * 2 + 1] - p[a * 2 + 1];
      const ul = Math.hypot(ux, uy) || 1;
      const dot = (-uy / ul) * mx + (ux / ul) * my;
      const k = 1 / Math.max(0.5, dot);
      mx *= k;
      my *= k;
    }
    const x = p[i * 2];
    const y = p[i * 2 + 1];
    const r = e.ref;
    const nx = wobbles ? r[i * 4] : 0;
    const ny = wobbles ? r[i * 4 + 1] : 0;
    const v0 = b.vert(x + mx * hw, y + my * hw, nx, ny, r[i * 4 + 2], r[i * 4 + 3], e.side);
    b.vert(x - mx * hw, y - my * hw, nx, ny, r[i * 4 + 2], r[i * 4 + 3], e.side);
    if (prev >= 0) b.idx.push(prev, prev + 1, v0, prev + 1, v0 + 1, v0);
    prev = v0;
  }
}

/**
 * A round end cap for a strip that doesn't wobble (the plasma sheen): the half disc beyond the
 * strip's end, facing direction `dir`, so it doesn't overlap the strip.
 */
function cap(b: Build, x: number, y: number, rad: number, dir: number) {
  const c = b.vert(x, y, 0, 0, 0, 0, 1);
  const seg = 12;
  for (let i = 0; i <= seg; i++) {
    const a = dir - Math.PI / 2 + (i / seg) * Math.PI;
    b.vert(x + Math.cos(a) * rad, y + Math.sin(a) * rad, 0, 0, 0, 0, 1);
    if (i > 0) b.idx.push(c, c + i, c + i + 1);
  }
}

/** Fills the band between two lines that run the same way (a vessel's two sides), zipping them together. */
function zip(b: Build, top: Edge, bot: Edge) {
  const add = (e: Edge) => {
    const n = e.pts.length / 2;
    const base = b.pos.length / 2;
    const len: number[] = [0];
    for (let i = 0; i < n; i++) {
      b.vert(e.pts[i * 2], e.pts[i * 2 + 1], e.ref[i * 4], e.ref[i * 4 + 1], e.ref[i * 4 + 2], e.ref[i * 4 + 3], e.side);
      if (i > 0) len.push(len[i - 1] + Math.hypot(e.pts[i * 2] - e.pts[i * 2 - 2], e.pts[i * 2 + 1] - e.pts[i * 2 - 1]));
    }
    const tot = len[n - 1] || 1;
    return { base, n, f: len.map((l) => l / tot) };
  };
  const T = add(top);
  const B = add(bot);
  let i = 0;
  let j = 0;
  while (i < T.n - 1 || j < B.n - 1) {
    const advT = j >= B.n - 1 || (i < T.n - 1 && T.f[i + 1] <= B.f[j + 1]);
    if (advT) {
      b.idx.push(T.base + i, B.base + j, T.base + i + 1);
      i++;
    } else {
      b.idx.push(T.base + i, B.base + j, B.base + j + 1);
      j++;
    }
  }
}

function inPoly(x: number, y: number, poly: number[]) {
  let inside = false;
  const n = poly.length / 2;
  for (let i = 0, j = n - 1; i < n; j = i++) {
    const xi = poly[i * 2];
    const yi = poly[i * 2 + 1];
    const xj = poly[j * 2];
    const yj = poly[j * 2 + 1];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

/** Splits an edge into the runs that lie outside every polygon in `holes`. */
function outside(e: Edge, holes: number[][]): Edge[] {
  const out: Edge[] = [];
  let cur: Edge | null = null;
  const n = e.pts.length / 2;
  for (let i = 0; i < n; i++) {
    const x = e.pts[i * 2];
    const y = e.pts[i * 2 + 1];
    if (holes.some((h) => inPoly(x, y, h))) {
      if (cur && cur.pts.length >= 4) out.push(cur);
      cur = null;
      continue;
    }
    cur ??= { pts: [], ref: [], side: e.side };
    cur.pts.push(x, y);
    cur.ref.push(e.ref[i * 4], e.ref[i * 4 + 1], e.ref[i * 4 + 2], e.ref[i * 4 + 3]);
  }
  if (cur && cur.pts.length >= 4) out.push(cur);
  return out;
}

interface Layer {
  mesh: Mesh<MeshGeometry, Shader>;
  shader: Shader;
  /** Drawn solid into the scratch texture, then laid on at this colour and strength. */
  tint?: number;
  alpha?: number;
}

export class VesselView {
  private layers: Layer[] = [];
  private scratch: RenderTexture | null = null;
  private holder = new Container();
  private sprite = new Sprite();

  constructor(v: Vessel) {
    const step = 1;
    const window = 90;
    // edges at rest (no wobble) for each path: inner (lumen) and outer (wall) lines, both sides
    type PathEdges = { top: Edge; bot: Edge; topO: Edge; botO: Edge; ownTop: Edge; ownBot: Edge };
    const paths: PathEdges[] = [];
    const edge = (g: Vessel['paths'][number], side: number, d: number, count: number): Edge => {
      const raw: number[] = [];
      const idx: number[] = [];
      for (let i = 0; i < count; i += step) {
        raw.push(g.x[i] + side * g.nx[i] * (g.hw[i] + d), g.y[i] + side * g.ny[i] * (g.hw[i] + d));
        idx.push(i);
      }
      const src: number[] = [];
      const pts = untangle(raw, window, src);
      const ref: number[] = [];
      for (const k of src) {
        const i = idx[k];
        ref.push(side * g.nx[i], side * g.ny[i], g.x[i], g.y[i]);
      }
      return { pts, ref, side: side > 0 ? 1 : 2 };
    };
    for (const g of v.paths) {
      const own = g.joinPath >= 0 ? Math.min(g.n, Math.round(g.joinS / 5) + 1) : g.n;
      paths.push({
        top: edge(g, 1, 0, g.n),
        bot: edge(g, -1, 0, g.n),
        topO: edge(g, 1, WALL, g.n),
        botO: edge(g, -1, WALL, g.n),
        ownTop: edge(g, 1, 0, own),
        ownBot: edge(g, -1, 0, own),
      });
    }
    // 'once': drawn solid into the scratch texture and laid on at `alpha`, so overlaps never
    // look doubled (two full-screen passes). 'direct': drawn straight onto the scene, for
    // shapes that don't overlap themselves. 'add': added onto the scene, like the canvas's 'lighter'.
    const layer = (build: (b: Build) => void, rgb: [number, number, number], alpha: number, mode: 'once' | 'direct' | 'add' = 'once') => {
      const b = new Build();
      build(b);
      if (!b.idx.length) return;
      const shader = mode === 'once' ? makeShader(255, 255, 255, 1) : makeShader(rgb[0], rgb[1], rgb[2], alpha);
      const mesh = b.mesh(shader);
      if (mode === 'add') mesh.blendMode = 'add';
      this.layers.push(mode === 'once' ? { mesh, shader, tint: (rgb[0] << 16) | (rgb[1] << 8) | rgb[2], alpha } : { mesh, shader });
    };
    // 1. wall bands
    layer((b) => paths.forEach((p) => zip(b, p.topO, p.botO)), [40, 86, 170], 0.55);
    // 2. soft outer glow along the walls
    layer((b) => paths.forEach((p) => (strip(b, p.top, 30), strip(b, p.bot, 30))), [120, 180, 255], 0.18);
    // 3. endothelial cell nuclei lining the wall
    layer(
      (b) =>
        v.paths.forEach((g) => {
          const last = g.joinPath >= 0 ? Math.round(g.joinS / 5) - 6 : g.n;
          for (let i = 4; i < last; i += 7) {
            const a = Math.max(0, i - 2);
            const c = Math.min(g.n - 1, i + 2);
            const k = (g.tx[a] * g.ty[c] - g.ty[a] * g.tx[c]) / Math.max(1, (c - a) * 5);
            for (const side of [1, -1]) {
              const off = g.hw[i] + 10;
              if (side * k * off > 0.7) continue;
              const ex = g.x[i] + g.nx[i] * off * side;
              const ey = g.y[i] + g.ny[i] * off * side;
              const ang = Math.atan2(g.ty[i], g.tx[i]);
              const ca = Math.cos(ang);
              const sa = Math.sin(ang);
              const nx = g.nx[i] * side;
              const ny = g.ny[i] * side;
              const sd = side > 0 ? 1 : 2;
              const c0 = b.vert(ex, ey, nx, ny, g.x[i], g.y[i], sd);
              const seg = 10;
              for (let s = 0; s <= seg; s++) {
                const u = (s / seg) * TAU;
                const lx = Math.cos(u) * 4.2;
                const ly = Math.sin(u) * 1.8;
                b.vert(ex + lx * ca - ly * sa, ey + lx * sa + ly * ca, nx, ny, g.x[i], g.y[i], sd);
                if (s > 0) b.idx.push(c0, c0 + s, c0 + s + 1);
              }
            }
          }
        }),
      [170, 215, 255],
      0.35,
      'direct',
    );
    // 4. bright lumen edge: a wide soft line and a crisp core
    layer((b) => paths.forEach((p) => (strip(b, p.top, 9), strip(b, p.bot, 9))), [110, 175, 255], 0.35);
    layer((b) => paths.forEach((p) => (strip(b, p.top, 2.6), strip(b, p.bot, 2.6))), [170, 215, 255], 0.85);
    // 5. lumen (blood) on top, which hides walls where branches join
    layer((b) => paths.forEach((p) => zip(b, p.top, p.bot)), [0x0b, 0x1c, 0x40], 1, 'direct');
    // 6. a thin inner edge. A branch draws only its own part, and no edge is drawn across the
    // open mouth of another vessel.
    const ownLoops = paths.map((p) => {
      const loop = [...p.ownTop.pts];
      for (let i = p.ownBot.pts.length - 2; i >= 0; i -= 2) loop.push(p.ownBot.pts[i], p.ownBot.pts[i + 1]);
      return loop;
    });
    layer(
      (b) =>
        paths.forEach((p, pi) => {
          const holes = ownLoops.filter((_, qi) => qi !== pi && ownLoops[qi].length >= 6);
          for (const e of [p.ownTop, p.ownBot]) for (const run of outside(e, holes)) strip(b, run, 1.2);
        }),
      [150, 200, 255],
      0.25,
      'direct',
    );
    // 7. plasma sheen: a soft wide band along the centre of each path, added on
    layer(
      (b) =>
        v.paths.forEach((g) => {
          const last = g.joinPath >= 0 ? Math.round(g.joinS / 5) : g.n;
          const pts: number[] = [];
          const ref: number[] = [];
          for (let i = 0; i < last; i += 6) {
            pts.push(g.x[i], g.y[i]);
            ref.push(0, 0, 0, 0);
          }
          const n = pts.length / 2;
          if (n < 2) return;
          strip(b, { pts, ref, side: 1 }, 140, false);
          cap(b, pts[0], pts[1], 70, Math.atan2(pts[1] - pts[3], pts[0] - pts[2]));
          cap(b, pts[n * 2 - 2], pts[n * 2 - 1], 70, Math.atan2(pts[n * 2 - 1] - pts[n * 2 - 3], pts[n * 2 - 2] - pts[n * 2 - 4]));
        }),
      [40, 80, 160],
      0.09,
      'add',
    );
    this.holder.addChild(this.sprite);
  }

  /**
   * Draws the walls at time t into `target` (which already holds the background). `world`
   * (inside `root`) gives the world's place on screen; the target is in CSS pixels.
   */
  render(r: Renderer, target: RenderTexture, root: Container, world: Container, t: number, antialias: boolean) {
    const tw = target.width;
    const th = target.height;
    const res = target.source.resolution;
    if (!this.scratch || this.scratch.width !== tw || this.scratch.height !== th || this.scratch.source.resolution !== res || this.scratch.source.antialias !== antialias) {
      this.scratch?.destroy(true);
      this.scratch = RenderTexture.create({ width: tw, height: th, resolution: res, antialias });
      this.sprite.texture = this.scratch;
    }
    for (const l of this.layers) {
      l.shader.resources.vesselUniforms.uniforms.uTime = t;
      world.removeChildren();
      world.addChild(l.mesh);
      if (l.tint === undefined) {
        r.render({ container: root, target, clear: false });
        continue;
      }
      r.render({ container: root, target: this.scratch, clear: true, clearColor: [0, 0, 0, 0] });
      this.sprite.tint = l.tint;
      this.sprite.alpha = l.alpha!;
      r.render({ container: this.holder, target, clear: false });
    }
    world.removeChildren();
  }

  destroy() {
    for (const l of this.layers) {
      l.mesh.geometry.destroy();
      l.mesh.destroy();
      l.shader.destroy();
    }
    this.layers = [];
    this.scratch?.destroy(true);
    this.scratch = null;
    this.holder.destroy();
  }
}
