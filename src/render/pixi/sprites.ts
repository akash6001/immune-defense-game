// Pictures for the WebGL renderer. The cells, germs and organs keep their hand-drawn canvas
// art (art.ts): each look is drawn a handful of times into small pictures, uploaded to the
// graphics card once, and then just moved, turned and played back as a short loop. Drawing
// a germ then costs one sprite instead of dozens of canvas path operations every frame.
import { CanvasSource, Texture } from 'pixi.js';

import { frameTime } from './anim';
export { ANIM_FRAMES, ANIM_FPS, frameIndex, frameTime } from './anim';

/** Draws one picture centred on (0, 0) in world units, at loop time `t`. */
export type ArtDraw = (ctx: CanvasRenderingContext2D, t: number) => void;

interface Variant {
  /** Half the picture's width, in world units, measured once. */
  half: number;
  frames: (Texture | null)[];
  used: number;
}

function newCanvas(w: number, h: number) {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  return c;
}

/**
 * A 2D context drawn by the processor. These pictures are drawn once and then uploaded to the
 * graphics card; a context on the graphics card would have to be read back to upload it.
 */
function ctx2d(c: HTMLCanvasElement) {
  return c.getContext('2d', { willReadFrequently: true })!;
}

/** How far from the centre a drawing reaches (world units), found by drawing it once at low resolution. */
function measure(draw: ArtDraw, guess: number, times: number[]): number {
  const k = Math.max(0.5, Math.min(2, 48 / guess));
  const size = Math.ceil(guess * 2 * k);
  const c = newCanvas(size, size);
  const ctx = ctx2d(c);
  for (const t of times) {
    ctx.setTransform(k, 0, 0, k, size / 2, size / 2);
    draw(ctx, t);
  }
  const data = ctx.getImageData(0, 0, size, size).data;
  let far = 0;
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      if (data[(y * size + x) * 4 + 3] > 1) {
        const dx = Math.abs(x + 0.5 - size / 2);
        const dy = Math.abs(y + 0.5 - size / 2);
        if (dx > far) far = dx;
        if (dy > far) far = dy;
      }
    }
  }
  return far / k + 2;
}

/**
 * The cache of pictures. Pictures are drawn at `res` pixels per world unit (the world's
 * scale on screen times the pixel density) and dropped when that changes.
 */
export class ArtCache {
  private res = 0;
  private variants = new Map<string, Variant>();
  private extents = new Map<string, number>();
  /** New pictures allowed this frame; the rest wait, so a busy moment doesn't stall a frame. */
  private budget = 0;
  private tick = 0;

  setRes(res: number) {
    if (Math.abs(res - this.res) < 1e-3) return;
    this.res = res;
    this.clear();
  }

  beginFrame(budget = 24) {
    this.budget = budget;
    this.tick++;
    // forget looks not seen for a while (a mould that grew, a cell that left)
    if (this.tick % 600 === 0) {
      for (const [k, v] of this.variants) {
        if (this.tick - v.used > 1200) {
          for (const f of v.frames) f?.destroy(true);
          this.variants.delete(k);
        }
      }
    }
  }

  /**
   * The picture for look `key` at loop picture `f`, or the nearest one already drawn when this
   * frame's budget is spent. `guess` is roughly how far the drawing reaches, in world units.
   * The picture is (2 * half * res) pixels across; show it at 1 / res world units per pixel.
   */
  get(key: string, f: number, n: number, guess: number, draw: ArtDraw): { tex: Texture; half: number } {
    let v = this.variants.get(key);
    if (!v) {
      let half = this.extents.get(key);
      if (half === undefined) {
        half = measure(draw, guess * 2, n > 1 ? [frameTime(0), frameTime(n >> 1), frameTime(n - 1)] : [0]);
        this.extents.set(key, half);
      }
      v = { half, frames: new Array(n).fill(null), used: 0 };
      this.variants.set(key, v);
    }
    v.used = this.tick;
    let tex = v.frames[f];
    if (!tex) {
      const any = v.frames.some((x) => x);
      if (this.budget > 0 || !any) {
        this.budget--;
        tex = this.make(v.half, (ctx) => draw(ctx, frameTime(f)));
        v.frames[f] = tex;
      } else {
        for (let d = 1; d < n && !tex; d++) tex = v.frames[f - d] ?? v.frames[f + d] ?? null;
      }
    }
    return { tex: tex!, half: v.half };
  }

  /** A one-off picture (not animated), kept until the resolution changes. */
  still(key: string, guess: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    return this.get(key, 0, 1, guess, (ctx) => draw(ctx));
  }

  private make(half: number, draw: (ctx: CanvasRenderingContext2D) => void) {
    const size = Math.max(2, Math.ceil(half * 2 * this.res));
    const c = newCanvas(size, size);
    const ctx = ctx2d(c);
    const k = size / (half * 2);
    ctx.setTransform(k, 0, 0, k, size / 2, size / 2);
    draw(ctx);
    return new Texture({ source: new CanvasSource({ resource: c, resolution: 1, autoGenerateMipmaps: false }) });
  }

  clear() {
    for (const v of this.variants.values()) for (const f of v.frames) f?.destroy(true);
    this.variants.clear();
  }
}

/** A label drawn into its own small picture: white, so its colour comes from the sprite's tint. */
export interface LabelArt {
  tex: Texture;
  /** Where the text's baseline centre sits in the picture, as a fraction (for the sprite's anchor). */
  ax: number;
  ay: number;
  used: number;
}

export class LabelCache {
  private map = new Map<string, LabelArt>();
  private tick = 0;
  private scratch = ctx2d(newCanvas(4, 4));

  beginFrame() {
    this.tick++;
    if (this.map.size > 300) {
      for (const [k, l] of this.map) {
        if (this.tick - l.used > 120) {
          l.tex.destroy(true);
          this.map.delete(k);
        }
      }
    }
  }

  /** `font` is a CSS font with its size in device pixels already worked out. */
  get(font: string, px: number, text: string): LabelArt {
    const key = font + '|' + text;
    let l = this.map.get(key);
    if (!l) {
      const m = this.scratch;
      m.font = font;
      const w = Math.ceil(m.measureText(text).width) + 4;
      const h = Math.ceil(px * 1.6) + 4;
      const base = Math.ceil(px * 1.15) + 2;
      const c = newCanvas(w, h);
      const ctx = ctx2d(c);
      ctx.font = font;
      ctx.textAlign = 'center';
      ctx.fillStyle = '#fff';
      ctx.fillText(text, w / 2, base);
      l = { tex: new Texture({ source: new CanvasSource({ resource: c, resolution: 1, autoGenerateMipmaps: false }) }), ax: 0.5, ay: base / h, used: 0 };
      this.map.set(key, l);
    }
    l.used = this.tick;
    return l;
  }

  clear() {
    for (const l of this.map.values()) l.tex.destroy(true);
    this.map.clear();
  }
}

/** A white soft radial gradient: solid inside `inner` (a fraction of the radius), fading to clear at the edge. */
export function radialTexture(inner: number, size = 128, clipAt = 1) {
  const c = newCanvas(size, size);
  const ctx = ctx2d(c);
  const h = size / 2;
  const g = ctx.createRadialGradient(h, h, h * inner, h, h, h);
  g.addColorStop(0, 'rgba(255,255,255,1)');
  g.addColorStop(1, 'rgba(255,255,255,0)');
  ctx.fillStyle = g;
  ctx.beginPath();
  ctx.arc(h, h, h * clipAt, 0, Math.PI * 2);
  ctx.fill();
  return new Texture({ source: new CanvasSource({ resource: c, resolution: 1 }) });
}

/** A white disc, for dots and flashes. */
export function discTexture(size = 64) {
  const c = newCanvas(size, size);
  const ctx = ctx2d(c);
  ctx.fillStyle = '#fff';
  ctx.beginPath();
  ctx.arc(size / 2, size / 2, size / 2 - 1, 0, Math.PI * 2);
  ctx.fill();
  return new Texture({ source: new CanvasSource({ resource: c, resolution: 1 }) });
}

export function canvasTexture(c: HTMLCanvasElement) {
  return new Texture({ source: new CanvasSource({ resource: c, resolution: 1, autoGenerateMipmaps: false }) });
}

export { ctx2d, newCanvas };
