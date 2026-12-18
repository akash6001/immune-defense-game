import './styles.css';
import { Game } from './game/game';
import { audio } from './game/audio';
import { loadSave, resetSave, writeSave, type SaveData } from './game/save';
import { LEVEL_BY_ID, WORLDS } from './data/levels';
import { Renderer } from './render/renderer';
import { clear, h } from './ui/dom';
import { renderHome, renderMap } from './ui/screens';

export class App {
  save: SaveData;
  renderer: Renderer;
  stage: HTMLElement;
  /** The current screen (home, map or game UI). */
  screen: HTMLElement;
  /** Modals that sit above every screen (guide, settings). */
  overlay: HTMLElement;
  game: Game | null = null;
  /** The sound engine, reachable from the console as immuneDefense.audio for debugging. */
  readonly audio = audio;
  mode: 'home' | 'map' | 'game' = 'home';
  mapWorld = 0;
  private last = performance.now();
  private t = 0;

  constructor() {
    this.save = loadSave();
    audio.sfxOn = this.save.settings.sfx;
    audio.musicOn = this.save.settings.music;
    audio.volume = this.save.settings.volume;
    audio.musicVolume = this.save.settings.musicVolume;
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    this.renderer = new Renderer(canvas);
    this.renderer.saver = this.save.settings.batterySaver;
    const root = document.getElementById('ui-root')!;
    this.stage = h('div', { id: 'stage' });
    this.screen = h('div', { class: 'layer', style: 'position:absolute;inset:0' });
    this.overlay = h('div', { class: 'layer', style: 'position:absolute;inset:0' });
    this.stage.append(this.screen, this.overlay);
    root.appendChild(this.stage);
    this.layout();
    window.addEventListener('resize', () => this.layout());
    canvas.addEventListener('pointerdown', (e) => {
      audio.unlock();
      if (this.mode === 'game' && this.game) {
        const p = this.renderer.toWorld(e.clientX, e.clientY);
        this.game.pointerDown(p.x, p.y);
      }
    });
    canvas.addEventListener('pointermove', (e) => {
      if (this.mode === 'game' && this.game) {
        const p = this.renderer.toWorld(e.clientX, e.clientY);
        canvas.style.cursor = this.game.hover(p.x, p.y);
      } else canvas.style.cursor = 'default';
    });
    window.addEventListener('pointerdown', () => audio.unlock(), { once: true });
    this.showHome();
    requestAnimationFrame((ts) => this.loop(ts));
  }

  layout() {
    this.renderer.resize();
    const r = this.renderer;
    this.stage.style.transform = `translate(${r.ox}px, ${r.oy}px) scale(${r.scale})`;
    // How far the window reaches past the stage on each side, in stage pixels (for the HUD bands).
    this.stage.style.setProperty('--bx', `${Math.ceil(r.ox / r.scale) + 1}px`);
    this.stage.style.setProperty('--by', `${Math.ceil(r.oy / r.scale) + 1}px`);
  }

  stageRect() {
    return { left: this.renderer.ox, top: this.renderer.oy, scale: this.renderer.scale };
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
