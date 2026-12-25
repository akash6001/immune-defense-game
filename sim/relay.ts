// Does looking after tired killers pay off? Plays the same games with bots that replace killer T
// and NK cells early (when they look tired), late (when exhausted) or never.
// Usage: npx tsx sim/relay.ts [--seeds 150] [--levels 4-5]
import { LEVELS } from '../src/data/levels';
import { DIFF_INTENSITY, LEVEL_INTENSITY } from '../src/data/balance';
import type { RelayHabit } from './bots';
import type { RunConfig } from './harness';
import { runAll } from './pool';

const i = process.argv.indexOf('--seeds');
const seeds = i >= 0 ? +process.argv[i + 1] : 150;
const j = process.argv.indexOf('--levels');
const levels = j >= 0 ? process.argv[j + 1].split(',') : LEVELS.filter((l) => l.roster.includes('killerT') || l.roster.includes('nk')).map((l) => l.id);
const habits: RelayHabit[] = ['never', 'late', 'early'];
// harder than the real settings for the average bot, so there is room to see a difference
const setups = [
  { name: 'average, Fever Pitch at 1.35x', bot: 'average', difficulty: 'fever', k: 1.35 },
  { name: 'expert, Cytokine Storm', bot: 'expert', difficulty: 'storm', k: 1 },
] as const;
for (const s of setups) {
  const cfgs: RunConfig[] = [];
  for (const level of levels)
    for (const relay of habits)
      for (let n = 0; n < seeds; n++)
        cfgs.push({
          level, difficulty: s.difficulty, bot: s.bot, seed: 20000 + n, memory: [], relay,
          ...(s.difficulty === 'fever' ? { intensity: (LEVEL_INTENSITY[level] ?? 1) * s.k } : { diffScale: DIFF_INTENSITY[level]?.storm }),
        });
  const rs = await runAll(cfgs);
  console.log(`\n${s.name}: win % (exhausted cells per game) when killers are replaced never / late / early`);
  let k = 0;
  const tot = habits.map(() => 0);
  for (const level of levels) {
    const cells = habits.map((_, h) => {
      const r = rs.slice(k, (k += seeds));
      const w = r.filter((x) => x.won).length;
      tot[h] += w;
      return `${((100 * w) / seeds).toFixed(0)}% (${(r.reduce((a, x) => a + x.exhausted, 0) / seeds).toFixed(1)})`;
    });
    console.log(`${level}: ${cells.join(' / ')}`);
  }
  console.log(`all: ${tot.map((w) => `${((100 * w) / (seeds * levels.length)).toFixed(1)}%`).join(' / ')}`);
}
