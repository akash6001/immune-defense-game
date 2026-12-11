// Diagnostic: how often do phagocytes sit still while a free germ is close by?
// Usage: npx tsx sim/idle.ts [level] [bot] [seeds]
import { Sim } from '../src/core/sim';
import { LEVEL_BY_ID } from '../src/data/levels';
import { makeBot, type BotKind } from './bots';

const level = process.argv[2] ?? '1-3';
const botKind = (process.argv[3] ?? 'average') as BotKind;
const seeds = +(process.argv[4] ?? 20);
let cellSec = 0;
let idleNear = 0;
let fullNear = 0;
let slowNear = 0;
let wins = 0;
for (let i = 0; i < seeds; i++) {
  const sim = new Sim(LEVEL_BY_ID[level], { difficulty: 'fever', seed: 5000 + i });
  sim.recordEvents = false;
  const bot = makeBot(botKind, 5000 + i);
  const every = Math.round(bot.every * 60);
  let tick = 0;
  while (sim.state === 'playing' && sim.t < 900) {
    if (tick % every === 0) bot.act(sim);
    sim.step();
    tick++;
    if (tick % 6) continue;
    for (const c of sim.cells) {
      if (c.dead || (c.type !== 'neutrophil' && c.type !== 'macrophage')) continue;
      const dt = 0.1;
      cellSec += dt;
      let near = false;
      for (const g of sim.germs) {
        if (g.dead || g.heldBy) continue;
        if ((g.x - c.x) ** 2 + (g.y - c.y) ** 2 <= 200 * 200) { near = true; break; }
      }
      if (!near) continue;
      const sp = Math.hypot(c.vx, c.vy);
      const cap = c.type === 'neutrophil' ? 1 : 2 + (c.level - 1);
      if (c.held.length >= cap) fullNear += dt;
      else if (!c.target) idleNear += dt;
      if (sp < 12) slowNear += dt;
    }
  }
  if (sim.state === 'won') wins++;
}
const pct = (v: number) => ((100 * v) / cellSec).toFixed(1) + '%';
console.log(`${level} ${botKind}: wins ${wins}/${seeds} | phagocyte-seconds ${cellSec.toFixed(0)} | germ within 200 and: no target ${pct(idleNear)}, full ${pct(fullNear)}, nearly still ${pct(slowNear)}`);
