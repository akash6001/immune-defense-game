// Checks for the parts of drawing that can be tested without a browser. Run with `npm test`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { RendererBase, untangle } from '../src/render/base';
import { ANIM_FRAMES, frameIndex } from '../src/render/pixi/anim';
import { WORLD_W } from '../src/core/vessel';

test('animation loops play forwards then backwards, without jumps', () => {
  let prev = frameIndex(0, 0);
  for (let k = 1; k < 200; k++) {
    const f = frameIndex(k / 12 + 1e-6, 0);
    assert.ok(f >= 0 && f < ANIM_FRAMES, `frame ${f} out of range`);
    assert.ok(Math.abs(f - prev) <= 1, `jumped from ${prev} to ${f}`);
    prev = f;
  }
  // negative offsets and times still land in range
  for (const t of [-3.3, -0.01, 0, 7.77]) for (const off of [-50, -1.5, 0, 123.4]) {
    const f = frameIndex(t, off);
    assert.ok(f >= 0 && f < ANIM_FRAMES);
  }
});

test('untangle reports which input point each output point came from', () => {
  // a straight line comes back unchanged, one to one
  const line: number[] = [];
  for (let i = 0; i < 40; i++) line.push(i * 5, 100);
  const src: number[] = [];
  const out = untangle(line, 90, src);
  assert.equal(src.length, out.length / 2);
  assert.deepEqual(src, [...Array(40).keys()]);
  // a curve that folds back over itself (the inside of a tight bend) loses its loop,
  // and every output point still maps to an input point, in order
  const fold: number[] = [];
  for (let i = 0; i < 60; i++) {
    const a = (i / 59) * Math.PI;
    fold.push(i * 4 + Math.cos(a) * -40 * (i > 20 && i < 40 ? 1 : 0), Math.sin(a) * 30);
  }
  const s2: number[] = [];
  const o2 = untangle(fold, 90, s2);
  assert.equal(s2.length, o2.length / 2);
  for (let i = 1; i < s2.length; i++) assert.ok(s2[i] >= s2[i - 1], 'source points go backwards');
  assert.ok(s2.every((k) => k >= 0 && k < 60));
});

class TestRenderer extends RendererBase {
  resize() {
    this.layoutWorld();
  }
}

test('screen and world positions convert both ways, flat and turned for portrait', () => {
  const g = globalThis as unknown as { window?: unknown };
  const had = g.window;
  g.window = { innerWidth: 390, innerHeight: 844, devicePixelRatio: 3 };
  try {
    const r = new TestRenderer();
    for (const rotate of [false, true]) {
      r.setView({ rotate, left: 40, right: 0, top: 60, bottom: 30, underLeft: 0 });
      for (const [x, y] of [[0, 0], [WORLD_W, 900], [812.5, 431.2], [250, 700]]) {
        const s = r.toScreen(x, y);
        const w = r.toWorld(s.x, s.y);
        assert.ok(Math.abs(w.x - x) < 1e-6 && Math.abs(w.y - y) < 1e-6, `${rotate}: ${x},${y} came back as ${w.x},${w.y}`);
      }
    }
    // turned: germs enter at the top, so the far end of the world (x = WORLD_W) is above the organ end
    assert.ok(r.toScreen(WORLD_W, 450).y < r.toScreen(0, 450).y);
  } finally {
    g.window = had;
  }
});
