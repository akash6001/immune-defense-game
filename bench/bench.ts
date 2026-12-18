// Drawing benchmark, served by `npm run dev` at /bench/index.html (not part of the game build).
// Plays a level with the expert bot up to a busy moment, then draws frames and times them.
// URL options: level=3-3 t=60 r=canvas|webgl saver=1 frames=300 rot=1
import './shim';
import { Sim } from '../src/core/sim';
import { LEVEL_BY_ID } from '../src/data/levels';
import { makeBot } from '../sim/bots';
import { PixiRenderer } from '../src/render/pixi/PixiRenderer';
import { createRenderer, type GameRenderer, type RendererPref } from '../src/render/create';

const q = new URLSearchParams(location.search);
const level = q.get('level') ?? '3-3';
const T = +(q.get('t') ?? 60);
const kind: RendererPref = q.get('r') === 'webgl' ? 'auto' : 'canvas';
const frames = +(q.get('frames') ?? 300);
const warm = +(q.get('warm') ?? 30);
const saver = q.get('saver') === '1';
const rot = q.get('rot') === '1';
if (q.has('aa')) PixiRenderer.smoothOverride = q.get('aa') === '1';

const out: Record<string, unknown> = { level, T, kind, saver };

// Counts drawing operations per frame: 2D canvas raster operations and path pieces, and
// WebGL draw calls and texture uploads. Counting starts with the measured frames.
const ops: Record<string, number> = {};
let counting = false;
function countCalls(proto: object | undefined, names: string[], bucket: (n: string) => string) {
  if (!proto) return;
  for (const n of names) {
    const f = (proto as Record<string, unknown>)[n];
    if (typeof f !== 'function') continue;
    (proto as Record<string, unknown>)[n] = function (this: unknown, ...a: unknown[]) {
      if (counting) ops[bucket(n)] = (ops[bucket(n)] ?? 0) + 1;
      return (f as (...a: unknown[]) => unknown).apply(this, a);
    };
  }
}
if (q.get('count') === '1') {
  countCalls(CanvasRenderingContext2D.prototype, ['fill', 'stroke', 'fillRect', 'drawImage', 'fillText', 'clip', 'clearRect'], (n) => '2d raster: ' + n);
  countCalls(CanvasRenderingContext2D.prototype, ['arc', 'ellipse', 'lineTo', 'quadraticCurveTo', 'bezierCurveTo', 'roundRect', 'rect'], () => '2d path pieces');
  for (const P of [globalThis.WebGL2RenderingContext?.prototype, globalThis.WebGLRenderingContext?.prototype]) {
    countCalls(P, ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced'], () => 'gl draw calls');
    countCalls(P, ['texImage2D', 'texSubImage2D'], () => 'gl texture uploads');
    countCalls(P, ['bufferData', 'bufferSubData'], () => 'gl buffer uploads');
  }
}
(window as unknown as { bench: typeof out }).bench = out;

async function main() {
  const sim = new Sim(LEVEL_BY_ID[level], { difficulty: 'fever', seed: 5001, memory: [] });
  const bot = makeBot('expert', 5001);
  const every = Math.max(1, Math.round(bot.every * 60));
  let tick = 0;
  const step = () => {
    if (tick % every === 0) bot.act(sim);
    sim.step();
    tick++;
  };
  while (sim.t < T - 2 && sim.state === 'playing') {
    step();
    sim.events.length = 0;
  }
  const slot = document.getElementById('game-canvas') as HTMLCanvasElement;
  const r: GameRenderer = await createRenderer(kind, slot);
  slot.remove();
  out.actual = r.kind;
  r.setSaver(saver);
  if (rot) r.setView({ rotate: true, left: 60, right: 0, top: 60, bottom: 30, underLeft: 0 });
  const view = { selectedCell: sim.cells[0]?.id ?? 0, hoverCard: null, showRanges: true };
  let time = sim.t;
  const times: number[] = [];
  let n = 0;
  await new Promise<void>((done) => {
    const frame = () => {
      step();
      step();
      for (const e of sim.events) r.handle(e, sim);
      sim.events.length = 0;
      time += 1 / 30;
      const a = performance.now();
      r.drawGame(sim, view, time, 1 / 30);
      const b = performance.now();
      if (n >= warm) times.push(b - a);
      if (n === warm) {
        counting = true;
        out.measuring = true;
        out.t0 = performance.now();
      }
      n++;
      if (n < frames + warm) requestAnimationFrame(frame);
      else done();
    };
    requestAnimationFrame(frame);
  });
  out.wall = (performance.now() - (out.t0 as number)) / 1000;
  counting = false;
  if (Object.keys(ops).length) out.opsPerFrame = Object.fromEntries(Object.entries(ops).map(([k, v]) => [k, Math.round(v / frames)]));
  times.sort((x, y) => x - y);
  out.cells = sim.cells.length;
  out.germs = sim.germs.length;
  out.mean = times.reduce((x, y) => x + y, 0) / times.length;
  out.p50 = times[Math.floor(times.length * 0.5)];
  out.p95 = times[Math.floor(times.length * 0.95)];
  out.done = true;
}
main().catch((e) => {
  out.error = String(e && (e as Error).stack || e);
});
