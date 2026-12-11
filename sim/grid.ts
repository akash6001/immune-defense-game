// Win-rate grid over intensities, for checking how a level responds to tuning.
// Usage: npx tsx sim/grid.ts --levels 1-5,1-6 --int 0.4,0.5,0.6 --bots expert,average --seeds 40 [--diff fever]
import type { DifficultyId } from '../src/core/types';
import { LEVEL_INTENSITY } from '../src/data/balance';
import type { BotKind } from './bots';
import type { RunConfig } from './harness';
import { runAll } from './pool';

const args = process.argv.slice(2);
const opt = (name: string, def: string) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};
const seeds = +opt('seeds', '40');
const levels = opt('levels', '1-1').split(',');
const ints = opt('int', '').split(',').filter(Boolean).map(Number);
const bots = opt('bots', 'expert,average,spammer').split(',') as BotKind[];
const diff = opt('diff', 'fever') as DifficultyId;
const without = opt('without', '') || undefined;
for (const level of levels) {
  const list = ints.length ? ints : [LEVEL_INTENSITY[level] ?? 1];
  for (const intensity of list) {
    const parts: string[] = [];
    for (const bot of bots) {
      const cfgs: RunConfig[] = [];
      for (let i = 0; i < seeds; i++) cfgs.push({ level, difficulty: diff, bot, seed: 3000 + i, memory: [], intensity, without });
      const rs = await runAll(cfgs);
      const win = rs.filter((r) => r.won).length / seeds;
      const organ = rs.reduce((a, r) => a + r.organ, 0) / seeds;
      const leaks = rs.reduce((a, r) => a + r.leaks, 0) / seeds;
      parts.push(`${bot} ${(win * 100).toFixed(0).padStart(3)}% (organ ${(organ * 100).toFixed(0)}%, leaks ${leaks.toFixed(1)})`);
    }
    console.log(`${level} ${diff} x${intensity.toFixed(2)} | ${parts.join(' | ')}`);
  }
}
