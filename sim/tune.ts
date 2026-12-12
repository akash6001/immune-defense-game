// Balances every level by simulation and writes src/data/balance.ts.
//
// Bots don't play like people, so Fever Pitch and Booster Shot are tuned against two of them
// at once and use whichever setting is easier: the "casual" bot (a sloppy first-time player
// that often just guards the organ) and the "average" bot (a decent player who chases the
// germs). Different levels are hard for different play styles, so a level only counts as
// fair when both of them usually win.
//
//   Fever Pitch     casual wins 95% of 1-1, easing down to 82% by 1-6 and 75% by 5-6;
//                   average wins 98% down to 90% by 1-6 and 88% by 5-6 (see the tables below)
//   Booster Shot    casual wins 98% and average 99% everywhere
//   Cytokine Storm  even the "expert" bot should win only about 25% of the time
//
// For each target: a coarse binary search (few seeds) finds the right region, then a fine
// scan of five intensities around it (many seeds) is smoothed so the win rate never rises
// with intensity, and interpolated at the target.
//
// Usage: npm run tune -- [--seeds 120] [--levels 1-1,1-2] [--modes fever,booster,storm]
import { writeFileSync } from 'node:fs';
import { LEVELS } from '../src/data/levels';
import { DIFF_INTENSITY, LEVEL_INTENSITY } from '../src/data/balance';
import type { DifficultyId } from '../src/core/types';
import type { BotKind } from './bots';
import type { RunConfig } from './harness';
import { runAll } from './pool';

const args = process.argv.slice(2);
const opt = (name: string, def: string) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};
const seeds = +opt('seeds', '120');
const only = opt('levels', '').split(',').filter(Boolean);
const modes = opt('modes', 'fever,booster,storm').split(',') as DifficultyId[];

/** Fever Pitch: both bots should usually win, a little less often as the world goes on. */
const FEVER_CASUAL: Record<string, number> = {
  '1-1': 0.95, '1-2': 0.93, '1-3': 0.9, '1-4': 0.88, '1-5': 0.85, '1-6': 0.82,
  '2-1': 0.9, '2-2': 0.88, '2-3': 0.87, '2-4': 0.85, '2-5': 0.84, '2-6': 0.82,
  '3-1': 0.88, '3-2': 0.86, '3-3': 0.85, '3-4': 0.83, '3-5': 0.82, '3-6': 0.8,
  '4-1': 0.87, '4-2': 0.86, '4-3': 0.84, '4-4': 0.83, '4-5': 0.81, '4-6': 0.8,
  '5-1': 0.85, '5-2': 0.83, '5-3': 0.81, '5-4': 0.79, '5-5': 0.77, '5-6': 0.75,
};
const FEVER_AVERAGE: Record<string, number> = {
  '1-1': 0.98, '1-2': 0.97, '1-3': 0.96, '1-4': 0.94, '1-5': 0.92, '1-6': 0.9,
  '2-1': 0.97, '2-2': 0.96, '2-3': 0.95, '2-4': 0.94, '2-5': 0.93, '2-6': 0.92,
  '3-1': 0.96, '3-2': 0.95, '3-3': 0.94, '3-4': 0.92, '3-5': 0.91, '3-6': 0.9,
  '4-1': 0.95, '4-2': 0.94, '4-3': 0.93, '4-4': 0.92, '4-5': 0.91, '4-6': 0.9,
  '5-1': 0.94, '5-2': 0.93, '5-3': 0.92, '5-4': 0.9, '5-5': 0.89, '5-6': 0.88,
};
/** Booster Shot: nearly always a win. */
const BOOSTER_CASUAL = 0.98;
const BOOSTER_AVERAGE = 0.99;
const STORM_TARGET = 0.25;

type Eval = (x: number, n: number) => Promise<number>;

const fever: Record<string, number> = { ...LEVEL_INTENSITY };
const diffs: Record<string, Partial<Record<DifficultyId, number>>> = JSON.parse(JSON.stringify(DIFF_INTENSITY));

/** Fever Pitch tunes the level intensity (x); the other difficulties tune their extra scale (x). */
function evaluator(level: string, difficulty: DifficultyId, bot: BotKind): Eval {
  return async (x, n) => {
    const cfgs: RunConfig[] = [];
    for (let i = 0; i < n; i++) {
      const cfg: RunConfig = { level, difficulty, bot, seed: 9000 + i, memory: [] };
      if (difficulty === 'fever') cfg.intensity = x;
      else {
        cfg.intensity = fever[level] ?? 1;
        cfg.diffScale = x;
      }
      cfgs.push(cfg);
    }
    const rs = await runAll(cfgs);
    return rs.filter((r) => r.won).length / n;
  };
}

/** Pool-adjacent-violators: the closest non-increasing sequence. */
function nonIncreasing(ys: number[]): number[] {
  const blocks: { v: number; n: number }[] = [];
  for (const y of ys) {
    blocks.push({ v: y, n: 1 });
    while (blocks.length > 1 && blocks[blocks.length - 2].v < blocks[blocks.length - 1].v) {
      const b = blocks.pop()!;
      const a = blocks.pop()!;
      blocks.push({ v: (a.v * a.n + b.v * b.n) / (a.n + b.n), n: a.n + b.n });
    }
  }
  return blocks.flatMap((b) => Array(b.n).fill(b.v));
}

async function find(evalFn: Eval, target: number, lo: number, hi: number) {
  for (let it = 0; it < 6; it++) {
    const mid = Math.sqrt(lo * hi);
    if ((await evalFn(mid, 40)) > target) lo = mid;
    else hi = mid;
  }
  const centre = Math.sqrt(lo * hi);
  const xs = [0.86, 0.93, 1, 1.07, 1.15].map((f) => centre * f);
  const raw: number[] = [];
  for (const x of xs) raw.push(await evalFn(x, seeds));
  const ys = nonIncreasing(raw);
  let best = ys[0] <= target ? xs[0] : xs[xs.length - 1];
  for (let i = 0; i + 1 < xs.length; i++) {
    if (ys[i] >= target && ys[i + 1] <= target) {
      const f = ys[i] === ys[i + 1] ? 0.5 : (ys[i] - target) / (ys[i] - ys[i + 1]);
      best = Math.exp(Math.log(xs[i]) + f * (Math.log(xs[i + 1]) - Math.log(xs[i])));
      // win rates can fall off a cliff between two scan points: check the estimate and
      // bisect towards the target if it missed by much
      let lo = xs[i];
      let hi = xs[i + 1];
      for (let k = 0; k < 4; k++) {
        const w = await evalFn(best, seeds);
        if (Math.abs(w - target) <= 0.05) break;
        if (w > target) lo = best;
        else hi = best;
        best = Math.sqrt(lo * hi);
      }
      break;
    }
  }
  const scan = xs.map((x, i) => `${x.toFixed(2)}:${(raw[i] * 100).toFixed(0)}%`).join(' ');
  return { best: +best.toFixed(3), scan };
}

const pct = (v: number) => `${(v * 100).toFixed(0)}%`;

for (const lv of LEVELS) {
  if (only.length && !only.includes(lv.id)) continue;
  if (modes.includes('fever')) {
    const c = await find(evaluator(lv.id, 'fever', 'casual'), FEVER_CASUAL[lv.id] ?? 0.82, 0.1, 3.5);
    const a = await find(evaluator(lv.id, 'fever', 'average'), FEVER_AVERAGE[lv.id] ?? 0.9, 0.1, 3.5);
    const best = Math.min(c.best, a.best);
    fever[lv.id] = best;
    const we = await evaluator(lv.id, 'fever', 'expert')(best, seeds);
    const wa = await evaluator(lv.id, 'fever', 'average')(best, seeds);
    const wc = await evaluator(lv.id, 'fever', 'casual')(best, seeds);
    const ws = await evaluator(lv.id, 'fever', 'spammer')(best, seeds);
    console.log(`${lv.id} fever:   intensity ${best} (casual wants ${c.best}, average ${a.best}) | expert ${pct(we)} average ${pct(wa)} casual ${pct(wc)} spammer ${pct(ws)}`);
  }
  if (modes.includes('booster')) {
    const c = await find(evaluator(lv.id, 'booster', 'casual'), BOOSTER_CASUAL, 0.2, 3);
    const a = await find(evaluator(lv.id, 'booster', 'average'), BOOSTER_AVERAGE, 0.2, 3);
    // never harder than Fever Pitch
    const best = Math.min(1, c.best, a.best);
    (diffs[lv.id] ??= {}).booster = best;
    const wa = await evaluator(lv.id, 'booster', 'average')(best, seeds);
    const wc = await evaluator(lv.id, 'booster', 'casual')(best, seeds);
    const ws = await evaluator(lv.id, 'booster', 'spammer')(best, seeds);
    console.log(`${lv.id} booster: scale ${best} (casual wants ${c.best}, average ${a.best}) | average ${pct(wa)} casual ${pct(wc)} spammer ${pct(ws)}`);
  }
  if (modes.includes('storm')) {
    // storm scales the Fever Pitch intensity, so a level made easy on Fever needs room for a bigger scale
    const { best, scan } = await find(evaluator(lv.id, 'storm', 'expert'), STORM_TARGET, 0.3, Math.max(3, 4 / (fever[lv.id] ?? 1)));
    (diffs[lv.id] ??= {}).storm = best;
    const e = await evaluator(lv.id, 'storm', 'expert')(best, seeds);
    const a = await evaluator(lv.id, 'storm', 'average')(best, seeds);
    const c = await evaluator(lv.id, 'storm', 'casual')(best, seeds);
    console.log(`${lv.id} storm:   scale ${best} | expert ${pct(e)} average ${pct(a)} casual ${pct(c)}   [scan ${scan}]`);
  }
}

const feverBody = Object.entries(fever)
  .map(([k, v]) => `  '${k}': ${v},`)
  .join('\n');
const diffBody = Object.entries(diffs)
  .map(([k, v]) => `  '${k}': { ${Object.entries(v).map(([d, x]) => `${d}: ${x}`).join(', ')} },`)
  .join('\n');
writeFileSync(
  new URL('../src/data/balance.ts', import.meta.url),
  `// Generated by \`npm run tune\` (sim/tune.ts). Do not edit by hand.
import type { DifficultyId } from '../core/types';

/** Germ intensity per level on Fever Pitch (1 = the wave data as written). */
export const LEVEL_INTENSITY: Record<string, number> = {
${feverBody}
};

/** Extra intensity per level on the other difficulties, on top of the difficulty's own settings. */
export const DIFF_INTENSITY: Record<string, Partial<Record<DifficultyId, number>>> = {
${diffBody}
};
`,
);
console.log('wrote src/data/balance.ts');
