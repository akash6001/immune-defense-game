// Balance report: every level x difficulty x bot, many seeds.
// Usage: npm run sim -- [--seeds 100] [--from 5000] [--levels 1-1,1-2] [--diffs fever] [--bots expert,average] [--memory]
import { writeFileSync, mkdirSync } from 'node:fs';
import { LEVELS } from '../src/data/levels';
import type { DifficultyId, GermType } from '../src/core/types';
import type { BotKind } from './bots';
import type { RunConfig } from './harness';
import { runAll } from './pool';

const args = process.argv.slice(2);
const opt = (name: string, def: string) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};
const seeds = +opt('seeds', '100');
const from = +opt('from', '5000');
const levels = opt('levels', LEVELS.map((l) => l.id).join(',')).split(',');
const diffs = opt('diffs', 'booster,fever,storm').split(',') as DifficultyId[];
const bots = opt('bots', 'expert,average,spammer').split(',') as BotKind[];
const withMemory = args.includes('--memory');

const configs: RunConfig[] = [];
for (const level of levels)
  for (const difficulty of diffs)
    for (const bot of bots)
      for (let i = 0; i < seeds; i++) {
        const lv = LEVELS.find((l) => l.id === level)!;
        const memory: GermType[] = withMemory ? [...lv.germs] : [];
        configs.push({ level, difficulty, bot, seed: from + i, memory });
      }

const t0 = Date.now();
const results = await runAll(configs);
const rows: string[] = [];
rows.push(`| Level | Difficulty | Bot | Win % | Organ left | Avg stars | Leaks | NETs |`);
rows.push(`|---|---|---|---|---|---|---|---|`);
let k = 0;
for (const level of levels)
  for (const difficulty of diffs)
    for (const bot of bots) {
      const rs = results.slice(k, k + seeds);
      k += seeds;
      const win = rs.filter((r) => r.won).length / seeds;
      const organ = rs.reduce((a, r) => a + r.organ, 0) / seeds;
      const stars = rs.reduce((a, r) => a + r.stars, 0) / seeds;
      const leaks = rs.reduce((a, r) => a + r.leaks, 0) / seeds;
      const nets = rs.reduce((a, r) => a + r.netosis, 0) / seeds;
      rows.push(`| ${level} | ${difficulty} | ${bot} | ${(win * 100).toFixed(0)}% | ${(organ * 100).toFixed(0)}% | ${stars.toFixed(2)} | ${leaks.toFixed(1)} | ${nets.toFixed(1)} |`);
    }
const out = rows.join('\n');
console.log(out);
console.log(`\n${configs.length} runs in ${((Date.now() - t0) / 1000).toFixed(1)}s`);
mkdirSync('sim/out', { recursive: true });
writeFileSync(`sim/out/report${withMemory ? '-memory' : ''}.md`, out + '\n');
