// Usefulness check: does removing a cell from a level's roster hurt the expert bot?
import { LEVELS } from '../src/data/levels';
import { LEVEL_INTENSITY } from '../src/data/balance';
import type { RunConfig } from './harness';
import { runAll } from './pool';
import type { BotKind } from './bots';

const args = process.argv.slice(2);
const opt = (name: string, def: string) => {
  const i = args.indexOf('--' + name);
  return i >= 0 ? args[i + 1] : def;
};
const seeds = +opt('seeds', '60');
const only = opt('levels', '').split(',').filter(Boolean);
const bot = opt('bot', 'expert') as BotKind;
// Compare at a slightly harder setting than the tuned one, where the expert is not at 100%
// and the value of each cell shows up clearly.
const stress = +opt('stress', '1.12');
for (const lv of LEVELS) {
  if (only.length && !only.includes(lv.id)) continue;
  // World 1 is built around the neutrophil, so it is only taken out in the later worlds
  const variants = [undefined, ...lv.roster.filter((c) => c !== 'neutrophil' || lv.world > 1)];
  const line: string[] = [];
  for (const without of variants) {
    const cfgs: RunConfig[] = [];
    const intensity = (LEVEL_INTENSITY[lv.id] ?? 1) * stress;
    for (let i = 0; i < seeds; i++) cfgs.push({ level: lv.id, difficulty: 'fever', bot, seed: 7000 + i, memory: [], without, intensity });
    const rs = await runAll(cfgs);
    const win = rs.filter((r) => r.won).length / seeds;
    const organ = rs.reduce((a, r) => a + r.organ, 0) / seeds;
    line.push(`${without ? 'no ' + without : 'full'}: ${(win * 100).toFixed(0)}% (organ ${(organ * 100).toFixed(0)}%)`);
  }
  console.log(`${lv.id} [${bot}] ` + line.join(' | '));
}
