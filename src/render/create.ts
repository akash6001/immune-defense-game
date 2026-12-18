import type { GameRenderer, RendererKind } from './base';
import { CanvasRenderer } from './renderer';

export type { GameRenderer, RendererKind } from './base';

/** The Graphics setting: WebGL when the browser has it, or always the 2D canvas. */
export type RendererPref = 'auto' | 'canvas';

let webgl: boolean | null = null;

/** True when this browser can give a WebGL context (asked once, on a throwaway canvas). */
export function webglAvailable(): boolean {
  if (webgl !== null) return webgl;
  try {
    const c = document.createElement('canvas');
    const gl = (c.getContext('webgl2') || c.getContext('webgl')) as WebGLRenderingContext | null;
    webgl = !!gl;
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  } catch {
    webgl = false;
  }
  return webgl;
}

/** A fresh game canvas, put just before `old` (which the caller removes once the swap is done). */
function newCanvas(old: HTMLCanvasElement) {
  const canvas = document.createElement('canvas');
  canvas.id = 'game-canvas';
  old.before(canvas);
  return canvas;
}

/** Which renderer a setting picks in this browser. */
export function wantedKind(pref: RendererPref): RendererKind {
  return pref !== 'canvas' && webglAvailable() ? 'webgl' : 'canvas';
}

/**
 * Makes the renderer the setting asks for, on a new canvas placed just before `old`. A canvas
 * that has had one kind of drawing context can't take another, so a change of renderer
 * always gets a fresh canvas. If WebGL fails to start, the 2D canvas renderer is used.
 */
export async function createRenderer(pref: RendererPref, old: HTMLCanvasElement): Promise<GameRenderer> {
  if (wantedKind(pref) === 'webgl') {
    const canvas = newCanvas(old);
    try {
      const { PixiRenderer } = await import('./pixi/PixiRenderer');
      return await PixiRenderer.create(canvas);
    } catch (e) {
      console.warn('WebGL renderer failed to start; using the canvas renderer', e);
      canvas.remove();
    }
  }
  return new CanvasRenderer(newCanvas(old));
}
