import './styles.css';
import { Game } from './game/game';
import { audio } from './game/audio';
import { loadSave, resetSave, writeSave, type SaveData } from './game/save';
import { LEVEL_BY_ID, WORLDS } from './data/levels';
import { CanvasRenderer } from './render/renderer';
import { createRenderer, wantedKind, type GameRenderer } from './render/create';
import { clear, h } from './ui/dom';
import { renderHome, renderMap } from './ui/screens';
import { PHONE_SHORT, PORTRAIT_COL, PORTRAIT_HINT, PORTRAIT_TOP, PORTRAIT_UNDER, needsTurning, wantsPhone } from './ui/phone';

export class App {
  save: SaveData;
  renderer: GameRenderer;
  stage: HTMLElement;
  /** The current screen (home, map or game UI). */
  screen: HTMLElement;
  /** Modals that sit above every screen (guide, settings). */
  overlay: HTMLElement;
  game: Game | null = null;
  /** Losses in a row on the same level, to know when to offer an easier game. */
  losses = { level: '', n: 0 };
  /** The sound engine, reachable from the console as immuneDefense.audio for debugging. */
  readonly audio = audio;
  mode: 'home' | 'map' | 'game' = 'home';
  mapWorld = 0;
  /** True when the phone layout is in use, and whether the screen is portrait. */
  phone = false;
  portrait = false;
  /** A phone held upright: play is paused until it is turned sideways. */
  turnPhone = false;
  private turnNote!: HTMLElement;
  /** The stage's size in its own units: 1600 x 900 on desktop, the screen's shape on phones. */
  stageW = 1600;
  stageH = 900;
  private uiScale = 1;
  private uiLeft = 0;
  private uiTop = 0;
  private started = false;
  private last = performance.now();
  private t = 0;

  constructor() {
    this.save = loadSave();
    audio.sfxOn = this.save.settings.sfx;
    audio.musicOn = this.save.settings.music;
    audio.volume = this.save.settings.volume;
    audio.musicVolume = this.save.settings.musicVolume;
    // The 2D canvas renderer starts at once; the WebGL one takes over a moment later, once it
    // has started up, if the Graphics setting and the browser allow it.
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new CanvasRenderer(canvas);
    this.renderer.saver = this.save.settings.batterySaver;
    this.attachInput(canvas);
    const root = document.getElementById('ui-root')!;
    this.stage = h('div', { id: 'stage' });
    this.screen = h('div', { class: 'layer', style: 'position:absolute;inset:0' });
    this.overlay = h('div', { class: 'layer', style: 'position:absolute;inset:0' });
    this.stage.append(this.screen, this.overlay);
    root.appendChild(this.stage);
    this.turnNote = h(
      'div',
      { class: 'turn-note', style: 'display:none' },
      h('div', { class: 'turn-phone' }),
      h('div', { class: 'turn-title' }, 'Turn your phone sideways'),
      h('div', { class: 'turn-text' }, 'Immune Defense plays in landscape. The game is paused until you turn it.'),
    );
    document.body.appendChild(this.turnNote);
    this.layout();
    window.addEventListener('resize', () => this.layout());
    window.addEventListener('orientationchange', () => setTimeout(() => this.layout(), 250));
    window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
    this.showHome();
    this.started = true;
    requestAnimationFrame((ts) => this.loop(ts));
    void this.applyRenderer();
  }

  /** Game input on the canvas: taps and clicks pick cells and place them; hovering sets the cursor. */
  private attachInput(canvas: HTMLCanvasElement) {
    canvas.addEventListener('pointerdown', (e) => {
      audio.unlock();
      if (this.mode === 'game' && this.game) {
        const p = this.renderer.toWorld(e.clientX, e.clientY);
        // a fingertip covers far more of the world than a mouse pointer, so taps pick from further away
        this.game.pointerDown(p.x, p.y, e.pointerType === 'touch' || e.pointerType === 'pen' ? this.touchSlop() : 0);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.mode === 'game' && this.game) {
        const p = this.renderer.toWorld(e.clientX, e.clientY);
        canvas.style.cursor = this.game.hover(p.x, p.y);
      } else canvas.style.cursor = 'default';
    });
  }

  private rendererSwap = 0;

  /**
   * Switches to the renderer the Graphics setting asks for (WebGL, or the 2D canvas), on a
   * fresh canvas in the same place. Nothing in the game changes; only the drawing does.
   */
  async applyRenderer() {
    const pref = this.save.settings.renderer;
    if (wantedKind(pref) === this.renderer.kind) return;
    const token = ++this.rendererSwap;
    const old = this.renderer;
    const next = await createRenderer(pref, old.canvas);
    if (token !== this.rendererSwap || this.renderer !== old) {
      next.destroy();
      next.canvas.remove();
      return;
    }
    next.setSaver(this.save.settings.batterySaver);
    this.attachInput(next.canvas);
    this.renderer = next;
    old.destroy();
    old.canvas.remove();
    this.layout();
  }

  layout() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    const wasPhone = this.phone;
    const wasPortrait = this.portrait;
    const oldW = this.stageW;
    const oldH = this.stageH;
    // phones play sideways only: held upright, the game pauses behind a note asking to turn the phone
    this.turnPhone = needsTurning(w, h);
    this.turnNote.style.display = this.turnPhone ? '' : 'none';
    this.phone = wantsPhone(this.save.settings.layout, w, h);
    this.portrait = this.phone && h > w;
    document.body.classList.toggle('phone', this.phone);
    document.body.classList.toggle('portrait', this.portrait);
    document.body.classList.toggle('landscape', this.phone && !this.portrait);
    const r = this.renderer;
    if (this.phone) {
      // The UI gets its own scale, so text and buttons stay big enough to read and tap,
      // and the stage covers the whole screen instead of a letterboxed 16:9 box.
      const k = Math.min(w, h) / PHONE_SHORT;
      this.uiScale = k;
      this.stageW = w / k;
      this.stageH = h / k;
      this.uiLeft = 0;
      this.uiTop = 0;
      r.setView(
        this.portrait
          ? { rotate: true, left: PORTRAIT_COL * k, right: 0, top: PORTRAIT_TOP * k, bottom: PORTRAIT_HINT * k, underLeft: PORTRAIT_UNDER }
          : { rotate: false, left: 0, right: 0, top: 0, bottom: 0, underLeft: 0 },
      );
    } else {
      r.setView({ rotate: false, left: 0, right: 0, top: 0, bottom: 0, underLeft: 0 });
      this.uiScale = r.scale;
      this.stageW = 1600;
      this.stageH = 900;
      this.uiLeft = r.ox;
      this.uiTop = r.oy;
    }
    const st = this.stage.style;
    st.width = `${this.stageW}px`;
    st.height = `${this.stageH}px`;
    st.setProperty('--stage-w', `${this.stageW}px`);
    st.setProperty('--stage-h', `${this.stageH}px`);
    st.transform = `translate(${this.uiLeft}px, ${this.uiTop}px) scale(${this.uiScale})`;
    // How far the window reaches past the stage on each side, in stage pixels (for the HUD bands).
    // A phone's stage already covers the whole screen.
    st.setProperty('--bx', `${Math.ceil(this.uiLeft / this.uiScale) + 1}px`);
    st.setProperty('--by', `${Math.ceil(this.uiTop / this.uiScale) + 1}px`);
    // screens laid out for a particular shape are drawn again when the shape changes
    const shapeChanged = wasPhone !== this.phone || wasPortrait !== this.portrait;
    const sizeChanged = Math.abs(oldW - this.stageW) > 1 || Math.abs(oldH - this.stageH) > 1;
    if (this.started && (shapeChanged || sizeChanged)) {
      if (this.mode === 'map') renderMap(this, this.mapWorld);
      else if (this.mode === 'game' && this.game) this.game.onLayout();
    }
  }

  /** Where the stage sits on screen and how much it is scaled, for turning screen points into stage points. */
  stageRect() {
    return { left: this.uiLeft, top: this.uiTop, scale: this.uiScale };
  }

  /** A world point in stage coordinates (the two differ on phones, and the world may be turned). */
  worldToStage(x: number, y: number) {
    const p = this.renderer.toScreen(x, y);
    return { x: (p.x - this.uiLeft) / this.uiScale, y: (p.y - this.uiTop) / this.uiScale };
  }

  /** How many stage units one world unit covers. */
  worldScaleOnStage() {
    return this.renderer.scale / this.uiScale;
  }

  /** A rectangle in world units, as the rectangle it covers on the stage. */
  worldRectToStage(x: number, y: number, w: number, h: number) {
    const a = this.worldToStage(x, y);
    const b = this.worldToStage(x + w, y + h);
    return { x: Math.min(a.x, b.x), y: Math.min(a.y, b.y), w: Math.abs(b.x - a.x), h: Math.abs(b.y - a.y) };
  }

  /** Extra pick distance for a touch, in world units: about 12 CSS px on screen. */
  touchSlop() {
    return Math.min(40, 12 / this.renderer.scale);
  }

  persist() {
    writeSave(this.save);
  }

  private endGame() {
    this.game?.destroy();
    this.game = null;
    clear(this.overlay);
  }

  showHome() {
    this.endGame();
    this.mode = 'home';
    audio.setTrack('menu');
    renderHome(this);
  }

  showMap(world?: number) {
    this.endGame();
    if (world !== undefined) this.mapWorld = Math.max(0, Math.min(WORLDS.length - 1, world));
    this.mode = 'map';
    audio.setTrack('menu');
    renderMap(this, this.mapWorld);
  }

  startLevel(id: string, forceTutorial = false) {
    this.endGame();
    clear(this.screen);
    if (!LEVEL_BY_ID[id]) return this.showMap();
    this.mode = 'game';
    this.mapWorld = LEVEL_BY_ID[id].world - 1;
    this.game = new Game(this, id, forceTutorial);
  }

  /** Re-draw the current menu screen after a settings change. */
  refresh() {
    this.persist();
    if (this.mode === 'home') renderHome(this);
    else if (this.mode === 'map') renderMap(this, this.mapWorld);
  }

  resetProgress() {
    this.save = resetSave(this.save.settings);
    this.refresh();
  }

  /**
   * Frames per second to draw. Browsers call requestAnimationFrame at the display's rate,
   * which is 120 Hz on ProMotion Macs: twice the work for no visible gain in this game.
   * Menus and a paused game only animate the backdrop, so they get fewer frames still.
   */
  private targetFps(): number {
    const saver = this.save.settings.batterySaver;
    const idle = this.mode !== 'game' || !this.game || this.game.paused;
    if (idle) return saver ? 20 : 30;
    return saver ? 30 : 60;
  }

  private loop(ts: number) {
    requestAnimationFrame((t) => this.loop(t));
    // skip this display refresh if the last frame was drawn too recently (2 ms of slack
    // so a 60 Hz display isn't held to every other frame by timer jitter)
    if (ts - this.last < 1000 / this.targetFps() - 2) return;
    const dt = Math.min(0.1, (ts - this.last) / 1000);
    this.last = ts;
    this.t += dt;
    if (this.mode === 'game' && this.game) this.game.frame(dt);
    else this.renderer.drawMenu(this.t, dt, 'heart');
  }
}

const app = new App();
// handy for debugging from the browser console
Object.assign(window, { immuneDefense: app });
