// The WebGL renderer, built on PixiJS. It draws the same picture as the canvas renderer
// (renderer.ts) but hands the work to the graphics card:
// - cells, germs, the organ and red blood cells are pictures drawn once from the same art
//   code and then moved, turned and played back as sprites;
// - the vessel walls are shapes built once per level and wobbled on the graphics card;
// - rings, bars, nets and antibodies are simple shapes redrawn each frame;
// - labels are small pictures kept while they stay the same.
// Game logic is untouched: this only reads the simulation, like the canvas renderer.
import { autoDetectRenderer, Container, Graphics, RenderTexture, RendererType, Sprite, Texture, type Renderer } from 'pixi.js';
import { tiredStage, type Antibody, type Cell, type Germ, type Net, type Sim } from '../../core/sim';
import type { CellType, GermType, OrganId } from '../../core/types';
import { Vessel, WORLD_W } from '../../core/vessel';
import { CELLS, CELL_TUNING, GERMS, GERM_TUNING, INFLAM } from '../../data/content';
import { drawCell, drawGerm, drawOrgan, drawTiredTag } from '../art';
import { RendererBase, TAU, cellRange, hash, hoverRange, shortGerm, type GameRenderer, type ViewState } from '../base';
import { ANIM_FRAMES, ArtCache, LabelCache, canvasTexture, ctx2d, discTexture, frameIndex, newCanvas, radialTexture } from './sprites';
import { VesselView } from './vessel';

const FONT = 'ui-rounded, "Nunito", system-ui, sans-serif';

const colorCache = new Map<string, number>();
function hex(c: string): number {
  let n = colorCache.get(c);
  if (n === undefined) {
    n = parseInt(c.slice(1), 16);
    colorCache.set(c, n);
  }
  return n;
}

function clamp01(v: number) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

/** Which of three drawn variants an entity uses, picked from its random phase. */
export function variant(ph: number) {
  return ((Math.floor(ph * 7) % 3) + 3) % 3;
}

/** A pool of sprites in one layer: taken in order each frame, and the rest hidden. */
class SpritePool {
  private items: Sprite[] = [];
  private used = 0;
  constructor(readonly layer: Container) {}
  begin() {
    this.used = 0;
  }
  take(tex: Texture): Sprite {
    let s = this.items[this.used];
    if (!s) {
      s = new Sprite();
      this.items.push(s);
      this.layer.addChild(s);
    }
    this.used++;
    s.texture = tex;
    s.anchor.set(0.5);
    s.visible = true;
    s.alpha = 1;
    s.tint = 0xffffff;
    s.rotation = 0;
    s.blendMode = 'normal';
    return s;
  }
  end() {
    for (let i = this.used; i < this.items.length; i++) this.items[i].visible = false;
  }
}

/** Adds a dashed circle to the path, the way the canvas draws one with setLineDash and lineDashOffset. */
function dashedCircle(g: Graphics, x: number, y: number, R: number, dash: number, gap: number, offset: number) {
  const circ = TAU * R;
  const period = dash + gap;
  if (circ / period > 400) {
    g.circle(x, y, R);
    return;
  }
  let s = -(((offset % period) + period) % period);
  for (; s < circ; s += period) {
    const a0 = Math.max(0, s);
    const a1 = Math.min(circ, s + dash);
    if (a1 <= a0) continue;
    g.moveTo(x + Math.cos(a0 / R) * R, y + Math.sin(a0 / R) * R);
    g.arc(x, y, R, a0 / R, a1 / R);
  }
}

export class PixiRenderer extends RendererBase implements GameRenderer {
  readonly kind = 'webgl' as const;
  readonly canvas: HTMLCanvasElement;
  private r: Renderer;
  private stage = new Container();
  private sceneSprite = new Sprite();
  private world = new Container();
  private rbcLayer = new Container();
  private auraLayer = new Container();
  private gUnder = new Graphics();
  private entityLayer = new Container();
  private gOver = new Graphics();
  private organLayer = new Container();
  private fxLayer = new Container();
  private gFx = new Graphics();
  private screen = new Container();
  private gScreen = new Graphics();
  private labelLayer = new Container();
  private inflamSprite = new Sprite();
  private vignetteSprite = new Sprite();

  private rbcPool = new SpritePool(this.rbcLayer);
  private auraPool = new SpritePool(this.auraLayer);
  private entityPool = new SpritePool(this.entityLayer);
  private organPool = new SpritePool(this.organLayer);
  private dotPool = new SpritePool(this.fxLayer);
  private labelPool = new SpritePool(this.labelLayer);
  private pools = [this.rbcPool, this.auraPool, this.entityPool, this.organPool, this.dotPool, this.labelPool];

  private art = new ArtCache();
  private labels = new LabelCache();
  private disc = discTexture();
  private flashTex = radialTexture(0, 128, 0.9);
  private auraTex = new Map<number, Texture>();
  private measure = newCanvas(4, 4).getContext('2d')!;

  // background and vessel, redrawn a few times a second like the canvas renderer's cache
  private bgTex: Texture | null = null;
  private bgSprite = new Sprite();
  private bgRoot = new Container();
  private sceneRT: RenderTexture | null = null;
  private sceneVessel: Vessel | null = null;
  private sceneT = -Infinity;
  private vessel: VesselView | null = null;
  private vesselOf: Vessel | null = null;
  private vesselRoot = new Container();
  private vesselWorld = new Container();
  private screenW = 0;
  private screenH = 0;

  static async create(canvas: HTMLCanvasElement): Promise<PixiRenderer> {
    const r = await autoDetectRenderer({
      preference: 'webgl',
      canvas,
      width: 16,
      height: 16,
      // Smoothing edges by multisampling costs fill rate at every pixel. On high-density
      // (Retina) screens edges are already fine, so it is only used on ordinary screens.
      antialias: PixiRenderer.smoothEdges(),
      autoDensity: false,
      background: '#03060f',
      powerPreference: 'low-power',
      preserveDrawingBuffer: false,
      hello: false,
      accessibilityOptions: { activateOnTab: false, enabledByDefault: false },
    } as Parameters<typeof autoDetectRenderer>[0]);
    if (r.type !== RendererType.WEBGL) {
      r.destroy();
      throw new Error('WebGL not available');
    }
    return new PixiRenderer(canvas, r);
  }

  /** Set by the drawing benchmark to compare with and without edge smoothing. */
  static smoothOverride: boolean | null = null;

  static smoothEdges() {
    return PixiRenderer.smoothOverride ?? (window.devicePixelRatio || 1) < 1.5;
  }

  private constructor(canvas: HTMLCanvasElement, r: Renderer) {
    super();
    this.canvas = canvas;
    this.r = r;
    // The game handles its own pointer and touch input on the canvas; Pixi's input system
    // would add listeners, a ticker and a touch-action style, so it is switched off.
    (r as unknown as { events?: { setTargetElement(e: HTMLElement | null): void } }).events?.setTargetElement(null);
    this.fxLayer.addChild(this.gFx);
    this.world.addChild(this.rbcLayer, this.auraLayer, this.gUnder, this.entityLayer, this.gOver, this.organLayer, this.fxLayer);
    this.screen.addChild(this.gScreen, this.labelLayer, this.inflamSprite, this.vignetteSprite);
    this.stage.addChild(this.sceneSprite, this.world, this.screen);
    this.vesselRoot.addChild(this.vesselWorld);
    this.bgRoot.addChild(this.bgSprite);
    canvas.addEventListener('webglcontextlost', (e) => e.preventDefault());
    this.resize();
  }

  resize() {
    this.layoutWorld();
    this.r.resize(this.w, this.h, this.dpr);
    this.canvas.style.width = this.w + 'px';
    this.canvas.style.height = this.h + 'px';
    this.art.setRes(this.scale * this.dpr);
    this.labels.clear();
    this.screenW = 0;
    this.sceneRT?.destroy(true);
    this.sceneRT = null;
  }

  destroy() {
    this.art.clear();
    this.labels.clear();
    this.vessel?.destroy();
    this.sceneRT?.destroy(true);
    this.bgTex?.destroy(true);
    for (const t of this.auraTex.values()) t.destroy(true);
    this.disc.destroy(true);
    this.flashTex.destroy(true);
    this.stage.destroy({ children: true });
    this.r.destroy({ removeView: false });
  }

  // ------------------------------------------------------------ world placement

  /** Puts a container where the world sits on screen (turned for portrait), offset by (dx, dy). */
  private place(c: Container, dx = 0, dy = 0) {
    const k = this.scale;
    if (this.rot) {
      c.rotation = -Math.PI / 2;
      c.position.set(this.ox + dx, this.oy + dy + WORLD_W * k);
    } else {
      c.rotation = 0;
      c.position.set(this.ox + dx, this.oy + dy);
    }
    c.scale.set(k);
  }

  /**
   * A label that reads upright on screen at world point (x, y), offset by (ox, oy) in
   * screen-aligned world units and enlarged on small screens, like the canvas renderer's.
   */
  private label(text: string, x: number, y: number, size: number, weight: number, color: number, alpha: number, ox = 0, oy = 0, family = FONT) {
    const px = size * this.scale * this.textK * this.dpr;
    if (px < 3) return;
    const pxq = Math.round(px * 2) / 2;
    const l = this.labels.get(`${weight} ${pxq}px ${family}`, pxq, text);
    const p = this.toScreen(x, y);
    const s = this.labelPool.take(l.tex);
    s.anchor.set(l.ax, l.ay);
    s.position.set(p.x + this.shakeX + ox * this.scale, p.y + this.shakeY + oy * this.scale);
    s.scale.set(px / pxq / this.dpr);
    s.tint = color;
    s.alpha = alpha;
  }

  // ------------------------------------------------------------ background and vessel

  private screenTextures() {
    if (this.screenW === this.w && this.screenH === this.h && this.bgTex) return;
    this.screenW = this.w;
    this.screenH = this.h;
    // background: the same gradient and faint tissue cells as the canvas renderer
    const W = Math.round(this.w * this.dpr);
    const H = Math.round(this.h * this.dpr);
    const c = newCanvas(W, H);
    const g = ctx2d(c);
    const grad = g.createRadialGradient(W * 0.5, H * 0.45, 0, W * 0.5, H * 0.5, Math.max(W, H) * 0.75);
    grad.addColorStop(0, '#0c1733');
    grad.addColorStop(0.6, '#070f24');
    grad.addColorStop(1, '#03060f');
    g.fillStyle = grad;
    g.fillRect(0, 0, W, H);
    for (let i = 0; i < 70; i++) {
      const x = hash(i * 3.1) * W;
      const y = hash(i * 7.7) * H;
      const r = (12 + hash(i * 1.3) * 40) * this.dpr * this.scale * 1.4;
      g.beginPath();
      g.ellipse(x, y, r, r * (0.6 + hash(i) * 0.4), hash(i * 5) * 3, 0, TAU);
      g.strokeStyle = `rgba(90,130,220,${0.03 + hash(i * 9) * 0.05})`;
      g.lineWidth = 1.5 * this.dpr;
      g.stroke();
      g.fillStyle = `rgba(60,100,200,${0.015 + hash(i * 11) * 0.02})`;
      g.fill();
    }
    this.bgTex?.destroy(true);
    this.bgTex = canvasTexture(c);
    this.bgSprite.texture = this.bgTex;
    this.bgSprite.scale.set(1 / this.dpr);
    // inflammation and the hurt vignette: soft full-screen gradients, drawn small and stretched
    const sw = Math.max(16, Math.round(this.w / 4));
    const sh = Math.max(16, Math.round(this.h / 4));
    const grad2 = (s: Sprite, inner: number, outer: number, c0: string, c1: string) => {
      const cv = newCanvas(sw, sh);
      const x = ctx2d(cv);
      const gr = x.createRadialGradient(sw / 2, sh / 2, Math.min(sw, sh) * inner, sw / 2, sh / 2, Math.max(sw, sh) * outer);
      gr.addColorStop(0, c0);
      gr.addColorStop(1, c1);
      x.fillStyle = gr;
      x.fillRect(0, 0, sw, sh);
      if (s.texture !== Texture.EMPTY) s.texture.destroy(true);
      s.texture = canvasTexture(cv);
      s.width = this.w;
      s.height = this.h;
    };
    grad2(this.inflamSprite, 0.3, 0.75, 'rgba(255,120,60,0.05)', 'rgba(255,70,40,0.32)');
    grad2(this.vignetteSprite, 0.35, 0.7, 'rgba(255,0,40,0)', 'rgba(255,20,60,0.35)');
  }

  private drawScene(v: Vessel, t: number) {
    this.screenTextures();
    const aa = !this.saver && PixiRenderer.smoothEdges();
    if (!this.sceneRT || this.sceneRT.source.antialias !== aa) {
      this.sceneRT?.destroy(true);
      this.sceneRT = RenderTexture.create({ width: this.w, height: this.h, resolution: this.dpr, antialias: aa });
      this.sceneSprite.texture = this.sceneRT;
      this.sceneT = -Infinity;
    }
    if (this.vesselOf !== v) {
      this.vessel?.destroy();
      this.vessel = new VesselView(v);
      this.vesselOf = v;
    }
    // The walls move under 8 px a second, so 12 refreshes a second (6 in battery saver)
    // look the same as 60 or 120.
    const hz = this.saver ? 6 : 12;
    if (this.sceneVessel !== v || t < this.sceneT || t - this.sceneT >= 1 / hz) {
      this.r.render({ container: this.bgRoot, target: this.sceneRT, clear: true });
      this.place(this.vesselWorld);
      this.vessel!.render(this.r, this.sceneRT, this.vesselRoot, this.vesselWorld, t, aa);
      this.sceneVessel = v;
      this.sceneT = t;
    }
    this.sceneSprite.position.set(this.shakeX, this.shakeY);
  }

  // ------------------------------------------------------------ frame

  private begin() {
    this.art.beginFrame();
    this.labels.beginFrame();
    for (const p of this.pools) p.begin();
    this.gUnder.clear();
    this.gOver.clear();
    this.gFx.clear();
    this.gScreen.clear();
    this.inflamSprite.visible = false;
    this.vignetteSprite.visible = false;
    this.place(this.world, this.shakeX, this.shakeY);
  }

  private end() {
    for (const p of this.pools) p.end();
    this.r.render({ container: this.stage });
  }

  drawGame(sim: Sim, view: ViewState, t: number, dt: number) {
    this.tickFx(dt);
    const v = sim.vessel;
    this.drawScene(v, t);
    this.begin();
    this.drawRbcs(v, dt, t);

    for (const n of sim.nets) this.drawNet(n, t);

    // helper T auras and regulatory T cell glows
    for (const c of sim.cells) {
      if (c.type !== 'helperT' && c.type !== 'treg') continue;
      const helper = c.type === 'helperT';
      const R = helper ? sim.auraRadius(c) : sim.tregRadius(c);
      const col = helper ? 0x7fa8ff : 0x9ff0e6;
      const s = this.auraPool.take(this.aura(helper ? 0.2 : 0.15));
      s.position.set(c.x, c.y);
      s.width = s.height = R * 2;
      s.tint = col;
      s.alpha = 0.1;
      dashedCircle(this.gUnder, c.x, c.y, R, helper ? 6 : 3, helper ? 10 : 9, helper ? -t * 12 : t * 8);
      this.gUnder.stroke({ width: 1.2, color: col, alpha: helper ? 0.28 : 0.3 });
    }

    if (sim.signal) this.drawSignal(sim.signal.x, sim.signal.y, t, view.hoverCard);

    const sel = view.selectedCell ? sim.cellById.get(view.selectedCell) : undefined;
    if (sel) this.drawRange(sim, sel, t);
    if (view.showRanges) for (const c of sim.cells) if (c !== sel && !c.resident && (c.type === 'bcell' || c.type === 'mast' || c.type === 'eosinophil')) this.drawRange(sim, c, t, 0.35);

    // germs (free ones first), then cells, then held germs on top of their holder
    for (const g of sim.germs) if (!g.heldBy) this.drawGermEntity(sim, g, t);
    for (const c of sim.cells) this.drawCellEntity(sim, c, t, c.id === view.selectedCell);
    for (const g of sim.germs) if (g.heldBy) this.drawGermEntity(sim, g, t);
    for (const a of sim.antibodies) this.drawAntibody(a, t);

    // the organ; live toxins in the blood make it glow sickly green
    const health = sim.organHp / sim.organMax;
    let toxic = 0;
    for (const g of sim.germs) if ((GERMS[g.type].toxin && g.neutralized <= 0) || g.type === 'hyphae') toxic++;
    if (toxic > 0) {
      const a = Math.min(0.5, 0.12 + toxic * 0.03) * (0.75 + 0.25 * Math.sin(t * 3));
      const s = this.organPool.take(this.aura(0.2));
      s.position.set(v.organX, v.organY);
      s.width = s.height = 300;
      s.tint = 0x96ff5a;
      s.alpha = a;
    }
    this.drawOrganSprite(sim.level.organ, v.organX, v.organY, 210, t, health, this.organHit);
    this.label(sim.level.organName.toUpperCase().split('').join(' '), v.organX, v.organY, 15, 600, 0xffaac8, 0.75, 0, this.rot ? -118 : 128);

    this.drawParticles(dt);

    // in the label layer, after every other label, so nothing in the vessel covers them
    for (const g of this.tiredTags(sim)) {
      const { tex, half } = this.art.still(`tag|${g.stage}|${g.word ? 1 : 0}|${this.textK}`, (g.word ? 52 : 18) * this.textK, (ctx) => {
        ctx.scale(this.textK, this.textK);
        drawTiredTag(ctx, g.stage, g.word);
      });
      const p = this.toScreen(g.x, g.y);
      const s = this.labelPool.take(tex);
      s.anchor.set(0.5);
      s.position.set(p.x + this.shakeX, p.y + this.shakeY + g.oy * this.scale);
      s.scale.set(((half * 2) / tex.width) * this.scale);
      s.tint = 0xffffff;
      s.alpha = 1;
    }

    // inflammation: the tissue flushes red as it builds up
    if (sim.inflamOn && sim.inflam > 20) {
      const over = sim.inflam > INFLAM.threshold;
      const k = Math.min(1, (sim.inflam - 20) / 80) * (over ? 0.85 + 0.15 * Math.sin(t * 5) : 1);
      this.inflamSprite.visible = true;
      this.inflamSprite.alpha = k;
    }
    // red vignette when the organ is hurt
    if (this.vignette > 0.01) {
      this.vignetteSprite.visible = true;
      this.vignetteSprite.alpha = Math.min(1, this.vignette);
    }
    this.end();
  }

  private aura(inner: number) {
    let tex = this.auraTex.get(inner);
    if (!tex) {
      tex = radialTexture(inner, 256);
      this.auraTex.set(inner, tex);
    }
    return tex;
  }

  private drawRbcs(v: Vessel, dt: number, t: number) {
    this.updateRbcs(v, dt);
    const { tex, half } = this.art.still('rbc', 10, (ctx) => {
      ctx.beginPath();
      ctx.arc(0, 0, 8, 0, TAU);
      ctx.fillStyle = 'rgba(160,40,80,0.12)';
      ctx.fill();
      ctx.strokeStyle = 'rgba(214,82,120,0.42)';
      ctx.lineWidth = 1.6;
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 0, 8 * 0.35, 0, TAU);
      ctx.strokeStyle = 'rgba(214,82,120,0.25)';
      ctx.lineWidth = 1;
      ctx.stroke();
    });
    const px = (half * 2) / tex.width;
    for (const r of this.rbcs) {
      const a = r.rot + t * 0.3;
      const s = this.rbcPool.take(tex);
      s.position.set(r.x, r.y);
      s.rotation = a * 0.2;
      const k = (r.size / 8) * px;
      s.scale.set(k, k * (0.55 + 0.35 * Math.abs(Math.sin(a))));
    }
  }

  /** Shows loop picture `f` of a look as a sprite at (x, y), `scale` times its drawn size. */
  private entity(key: string, f: number, guess: number, draw: (ctx: CanvasRenderingContext2D, t: number) => void, x: number, y: number, scale = 1) {
    const { tex, half } = this.art.get(key, f, ANIM_FRAMES, guess, draw);
    const s = this.entityPool.take(tex);
    s.position.set(x, y);
    s.scale.set(((half * 2) / tex.width) * scale);
    return s;
  }

  private germSprite(type: GermType, x: number, y: number, r: number, t: number, phase: number, angle: number, opts: { opsonized?: boolean; neutralized?: boolean; src?: GermType | null; ripe?: number; growth?: number; suppressed?: boolean; scale?: number; alpha?: number }) {
    const pv = variant(phase);
    const ph = pv * 2.1;
    const rq = Math.round(r * 2) / 2;
    const ripe = Math.round(clamp01(opts.ripe ?? 0) * 8);
    const grow = Math.round(clamp01(opts.growth ?? 0.5) * 8);
    const key = `g|${type}|${rq}|${pv}|${opts.opsonized ? 1 : 0}|${opts.neutralized ? 1 : 0}|${opts.src ?? ''}|${ripe}|${grow}|${opts.suppressed ? 1 : 0}`;
    const s = this.entity(
      key,
      frameIndex(t, phase * 5),
      r * 2,
      (ctx, tk) =>
        drawGerm(ctx, type, 0, 0, rq, tk, ph, {
          // the art turns the germ by a small wobble; cancel it here and turn the sprite instead
          angle: -Math.sin(tk * 2.2 + ph) * 0.12,
          opsonized: opts.opsonized,
          neutralized: opts.neutralized,
          src: opts.src,
          ripe: ripe / 8,
          growth: grow / 8,
          suppressed: opts.suppressed,
        }),
      x,
      y,
      ((opts.scale ?? 1) * r) / rq,
    );
    s.rotation = angle + Math.sin(t * 2.2 + phase) * 0.12;
    s.alpha = opts.alpha ?? 1;
    return s;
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
    const sc = g.heldBy ? 0.75 : 1;
    this.germSprite(g.type, g.x, g.y, g.r, t, g.phase, ang, {
      opsonized: g.opsonized > 0,
      neutralized: g.neutralized > 0,
      src: g.src,
      ripe,
      growth,
      suppressed: g.suppressed > 0,
      scale: sc,
      alpha: g.heldBy ? 0.8 : 1,
    });
    if (g.flash > 0) {
      const f = this.entityPool.take(this.flashTex);
      f.position.set(g.x, g.y);
      f.width = f.height = g.r * 3 * sc;
      f.blendMode = 'add';
      f.alpha = 0.85 * Math.min(1, g.flash / 0.14);
    }
    const o = this.gOver;
    if (g.slowT > 0 && !g.heldBy) {
      dashedCircle(o, g.x, g.y, g.r * 1.6, 2, 4, 0);
      o.stroke({ width: 1, color: 0xf5a84a, alpha: 0.35 });
    }
    if (!g.heldBy && g.hp < g.maxHp) {
      const w = Math.max(22, g.r * 1.7);
      const k = Math.max(0, g.hp / g.maxHp);
      o.rect(g.x - w / 2, g.y - g.r - 12, w, 3).fill({ color: 0x000000, alpha: 0.45 });
      o.rect(g.x - w / 2, g.y - g.r - 12, w * k, 3).fill({ color: k > 0.5 ? 0x9cf7b6 : k > 0.25 ? 0xffd166 : 0xff6b6b });
    }
    if (sim.focusId === g.id) {
      // the focus marker: a dashed ring and four ticks, turning slowly
      const rot = t * 1.5;
      const R = g.r + 12;
      const circ = TAU * R;
      for (let s = 0; s < circ; s += 10) {
        const a0 = s / R + rot;
        const a1 = Math.min(circ, s + 5) / R + rot;
        o.moveTo(g.x + Math.cos(a0) * R, g.y + Math.sin(a0) * R);
        o.arc(g.x, g.y, R, a0, a1);
      }
      for (let i = 0; i < 4; i++) {
        const a = (i * Math.PI) / 2 + rot;
        o.moveTo(g.x + Math.cos(a) * (g.r + 8), g.y + Math.sin(a) * (g.r + 8));
        o.lineTo(g.x + Math.cos(a) * (g.r + 18), g.y + Math.sin(a) * (g.r + 18));
      }
      o.stroke({ width: 2, color: 0xfff096, alpha: 0.95 });
    }
  }

  private cellSprite(type: CellType, x: number, y: number, r: number, t: number, phase: number, look: { level?: number; carrying?: GermType | null; charge?: number; resident?: boolean; calm?: boolean; tired?: number; aim?: number; alpha?: number }) {
    const pv = variant(phase);
    const ph = pv * 2.1;
    const rq = Math.round(r * 2) / 2;
    const granules = type === 'mast' || type === 'eosinophil' ? Math.round(4 + 12 * clamp01(look.charge ?? 1)) : 0;
    const killer = type === 'killerT';
    const key = `c|${type}|${rq}|${pv}|${look.level ?? 1}|${look.carrying ?? ''}|${granules}|${look.resident ? 1 : 0}|${look.calm ? 1 : 0}|${look.tired ?? 0}`;
    const s = this.entity(
      key,
      frameIndex(t, phase * 5),
      r * 1.6,
      (ctx, tk) =>
        drawCell(ctx, type, 0, 0, rq, tk, ph, {
          level: look.level,
          carrying: look.carrying,
          charge: granules ? (granules - 4) / 12 : 1,
          resident: look.resident,
          calm: look.calm,
          tired: look.tired,
          // a killer T cell's granules face its target: drawn facing right, and the sprite turns
          aim: killer ? 0 : undefined,
        }),
      x,
      y,
      r / rq,
    );
    if (killer) s.rotation = look.aim ?? phase + t * 0.25;
    s.alpha = look.alpha ?? 1;
    return s;
  }

  private drawCellEntity(sim: Sim, c: Cell, t: number, selected: boolean) {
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
    const u = this.gUnder;
    if (selected) u.circle(c.x, c.y, c.r + 10).stroke({ width: 2, color: 0xfff096, alpha: 0.9 });
    if (c.buffPhago > 1 || c.buffB > 1 || c.buffKill > 1 || c.buffEo > 1) {
      u.circle(c.x, c.y, c.r + 5).stroke({ width: 2, color: 0x7fa8ff, alpha: 0.35 + 0.2 * Math.sin(t * 4 + c.phase) });
    }
    if (c.calm && c.type !== 'treg') u.circle(c.x, c.y, c.r + 7).stroke({ width: 1.5, color: 0x9ff0e6, alpha: 0.3 + 0.15 * Math.sin(t * 2 + c.phase) });
    const alpha = fade * (c.type === 'dendritic' && c.state === 'migrate' ? 0.75 : 1);
    this.cellSprite(c.type, c.x, c.y, c.r, t, c.phase, {
      level: c.level,
      carrying: c.type === 'dendritic' && c.state !== 'go' ? c.antigen : null,
      charge,
      resident: c.resident,
      calm: c.calm,
      tired: tiredStage(c),
      aim,
      alpha,
    });
    if (c.flash > 0) {
      const f = this.entityPool.take(this.disc);
      f.position.set(c.x, c.y);
      f.width = f.height = c.r * 2.1;
      f.tint = 0xff5a5a;
      f.alpha = Math.min(0.5, c.flash * 3) * alpha;
    }
    const o = this.gOver;
    // life ring (cells that live here don't wear out)
    if (!c.resident) {
      o.moveTo(c.x, c.y - (c.r + 4));
      o.arc(c.x, c.y, c.r + 4, -Math.PI / 2, -Math.PI / 2 + TAU * lifeLeft);
      o.stroke({ width: 1.5, color: hex(def.color), alpha: 0.35 });
    }
    if (c.hp < c.maxHp) {
      const w = 26;
      const k = Math.max(0, c.hp / c.maxHp);
      o.rect(c.x - w / 2, c.y + c.r + 7, w, 3).fill({ color: 0x000000, alpha: 0.45 });
      o.rect(c.x - w / 2, c.y + c.r + 7, w * k, 3).fill({ color: k > 0.5 ? 0x7ef0c0 : k > 0.25 ? 0xffd166 : 0xff6b6b });
    }
    if (c.level > 1) this.label('★'.repeat(c.level - 1), c.x, c.y, 11, 700, 0xffd34d, 1, 0, -c.r - 8, 'system-ui, sans-serif');
    if (c.type === 'bcell' && c.antigen) this.label('anti-' + shortGerm(c.antigen), c.x, c.y, 11, 600, hex(GERMS[c.antigen].color), 0.9, 0, c.r + 22);
    if (c.type === 'dendritic' && c.state === 'go' && c.antigen) this.label('seeking ' + shortGerm(c.antigen), c.x, c.y, 11, 600, hex(GERMS[c.antigen].color), 0.85, 0, c.r + 24);
    if (c.type === 'dendritic' && c.state === 'migrate') this.label('to lymph node', c.x, c.y, 11, 600, 0xffd65c, 0.85, 0, c.r + 24);
  }

  private drawOrganSprite(organ: OrganId, x: number, y: number, size: number, t: number, health: number, hit: number) {
    const bucket = health > 0.5 ? 0 : health > 0.25 ? 1 : 2;
    const hp = [1, 0.4, 0.1][bucket];
    const { tex, half } = this.art.still(`o|${organ}|${size}|${bucket}`, size * 0.7, (ctx) => drawOrgan(ctx, organ, 0, 0, size, 0, hp, 0));
    const beat = organ === 'heart' ? 1 + 0.035 * Math.max(0, Math.sin(t * 7)) * Math.max(0, Math.sin(t * 3.5)) : 1 + 0.012 * Math.sin(t * 1.4);
    const shake = hit > 0 ? Math.sin(t * 90) * hit * 10 : 0;
    const s = this.organPool.take(tex);
    s.position.set(x + shake, y);
    s.scale.set(((half * 2) / tex.width) * beat);
  }

  private drawParticles(dt: number) {
    this.updateParticles(dt);
    const g = this.gFx;
    for (const p of this.particles) {
      const k = Math.max(0, p.life / p.max);
      if (p.kind === 'dot' || p.kind === 'spark') {
        const s = this.dotPool.take(this.disc);
        s.position.set(p.x, p.y);
        s.width = s.height = 2 * p.size * (0.5 + 0.5 * k);
        s.tint = hex(p.color);
        s.alpha = k;
      } else if (p.kind === 'ring') {
        const r = p.r0! + (p.r1! - p.r0!) * (1 - k * k);
        g.circle(p.x, p.y, r).stroke({ width: p.width! * (0.5 + k), color: hex(p.color), alpha: k * 0.9 });
      } else if (p.kind === 'text') {
        this.label(p.text!, p.x, p.y, p.size, 700, hex(p.color), Math.min(1, k * 2));
      }
    }
    this.pruneParticles();
  }

  private drawRange(sim: Sim, c: Cell, t: number, alpha = 1) {
    const R = cellRange(sim, c);
    const col = hex(CELLS[c.type].color);
    const u = this.gUnder;
    u.circle(c.x, c.y, R).fill({ color: col, alpha: 0.05 * alpha });
    dashedCircle(u, c.x, c.y, R, 4, 8, -t * 10);
    u.stroke({ width: 1.5, color: col, alpha: 0.45 * alpha });
  }

  private drawSignal(x: number, y: number, t: number, hover: CellType | null) {
    const u = this.gUnder;
    for (let i = 0; i < 3; i++) {
      const k = (t * 0.7 + i / 3) % 1;
      u.circle(x, y, 8 + k * 46).stroke({ width: 2, color: 0x78ffd2, alpha: 0.55 * (1 - k) });
    }
    u.circle(x, y, 5).fill({ color: 0xa0ffe1, alpha: 0.95 });
    // label on a dark pill below the rings, upright on screen
    const label = 'chemokine signal';
    this.measure.font = `600 12px ${FONT}`;
    const lw = this.measure.measureText(label).width + 16;
    const p = this.toScreen(x, y);
    const k = this.textK * this.scale;
    const cx = p.x + this.shakeX;
    const top = p.y + this.shakeY + 58 * this.scale;
    this.gScreen
      .roundRect(cx - (lw / 2) * k, top, lw * k, 20 * k, 10 * k)
      .fill({ color: 0x061228, alpha: 0.72 })
      .stroke({ width: 1, color: 0x78ffd2, alpha: 0.35 });
    // the canvas centres this text on the pill's middle line; this label sits on its baseline
    this.label(label, x, y, 12, 600, 0xaaffe4, 0.92, 0, 58 + (10.5 + 12 * 0.36) * this.textK);
    if (hover) {
      const R = hoverRange(hover);
      dashedCircle(u, x, y, R, 4, 8, 0);
      u.stroke({ width: 1.5, color: hex(CELLS[hover].color), alpha: 0.5 });
    }
  }

  private drawNet(n: Net, t: number) {
    const k = Math.min(1, n.age / 0.4) * Math.min(1, (n.life - n.age) / 1.5);
    const u = this.gUnder;
    const px: number[] = [];
    const py: number[] = [];
    for (let i = 0; i < 16; i++) {
      const a = hash(n.seed + i) * TAU;
      const r = Math.sqrt(hash(n.seed * 1.7 + i)) * n.r;
      px.push(n.x + Math.cos(a) * r + Math.sin(t * 1.5 + i) * 2);
      py.push(n.y + Math.sin(a) * r + Math.cos(t * 1.3 + i) * 2);
    }
    const lim = (n.r * 0.75) ** 2;
    for (let i = 0; i < 16; i++) {
      for (let j = i + 1; j < 16; j++) {
        const dx = px[i] - px[j];
        const dy = py[i] - py[j];
        if (dx * dx + dy * dy < lim) {
          u.moveTo(px[i], py[i]);
          const mx = (px[i] + px[j]) / 2 + Math.sin(t + i + j) * 4;
          const my = (py[i] + py[j]) / 2 + Math.cos(t + i * j) * 4;
          u.quadraticCurveTo(mx, my, px[j], py[j]);
        }
      }
    }
    u.stroke({ width: 1, color: 0xaaf5ff, alpha: 0.4 * k });
    u.circle(n.x, n.y, n.r).fill({ color: 0x78e6ff, alpha: 0.05 * k }).stroke({ width: 1, color: 0x96f0ff, alpha: 0.2 * k });
  }

  private drawAntibody(a: Antibody, t: number) {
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
    const o = this.gOver;
    const u = Math.min(1, a.t);
    // fading trail along the arc
    for (let k = 0; k <= 6; k++) {
      const p = pos(Math.max(0, u - 0.22 + (k / 6) * 0.22));
      if (k === 0) o.moveTo(p[0], p[1]);
      else o.lineTo(p[0], p[1]);
    }
    o.stroke({ width: 2, color: 0xbea0ff, alpha: 0.35 });
    const p1 = pos(Math.max(0, u - 0.03));
    const ang = Math.atan2(a.y - p1[1], a.x - p1[0]) + Math.PI / 2 + Math.sin(t * 20) * 0.1;
    const c = Math.cos(ang);
    const s = Math.sin(ang);
    const P = (x: number, y: number): [number, number] => [a.x + x * c - y * s, a.y + x * s + y * c];
    const shape = () => {
      o.moveTo(...P(0, 6));
      o.lineTo(...P(0, 0));
      o.lineTo(...P(-4.5, -5));
      o.moveTo(...P(0, 0));
      o.lineTo(...P(4.5, -5));
    };
    shape();
    o.stroke({ width: 5, color: 0xc8aaff, alpha: 0.35, cap: 'round', join: 'round' });
    shape();
    o.stroke({ width: 2, color: 0xe6d9ff, cap: 'round', join: 'round' });
  }

  // ------------------------------------------------------------ menu backdrop

  drawMenu(t: number, dt: number, organ: OrganId = 'heart') {
    this.rollShake();
    const placed: [string, string, number, number, number, number][] = [];
    const v = this.menuScene(t, dt, (d, x, y) => placed.push([d.kind, d.type, x, y, d.r, d.ph]));
    this.drawScene(v, t);
    this.begin();
    this.drawRbcs(v, dt, t);
    for (const [kind, type, x, y, r, ph] of placed) {
      if (kind === 'cell') this.cellSprite(type as CellType, x, y, r, t, ph, { alpha: 0.45 });
      else this.germSprite(type as GermType, x, y, r, t, ph, Math.PI, { alpha: 0.5 });
    }
    this.drawOrganSprite(organ, v.organX, v.organY, 200, t, 1, 0);
    this.drawParticles(dt);
    this.end();
  }
}
