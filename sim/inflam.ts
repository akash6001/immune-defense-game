// Peak inflammation and what raised it, for one level and bot.
import { Sim } from '../src/core/sim';
import { LEVEL_BY_ID, applyIntensity } from '../src/data/levels';
import { makeBot } from './bots';
const [level = '4-1', botk = 'casual', n = '8', intensity = ''] = process.argv.slice(2);
for (let i = 0; i < +n; i++) {
  const seed = 1000 + i;
  const sim = new Sim(intensity ? applyIntensity(LEVEL_BY_ID[level], +intensity) : LEVEL_BY_ID[level], { difficulty: 'fever', seed, memory: [] });
  const bot = makeBot(botk as any, seed);
  const every = Math.round(bot.every * 60);
  let tick = 0;
  let peak = 0;
  let over = 0;
  const ev: Record<string, number> = {};
  sim.recordEvents = true;
  const organAt60: number[] = [];
  while (sim.state === 'playing' && sim.t < 900) {
    if (tick % every === 0) bot.act(sim);
    sim.step();
    for (const e of sim.events) ev[e.k] = (ev[e.k] ?? 0) + 1;
    sim.events.length = 0;
    peak = Math.max(peak, sim.inflam);
    if (sim.inflam > 60) over += 1 / 60;
    tick++;
  }
  const sent: Record<string, number> = {};
  console.log(`${level} ${botk} seed ${seed}: ${sim.state} organ ${Math.round(sim.organHp)} peak inflam ${peak.toFixed(0)} over60 ${over.toFixed(0)}s allergy ${ev.allergy ?? 0} histamine ${ev.histamine ?? 0} nets ${ev.netosis ?? 0} sent ${sim.stats.cellsSent} leaks ${sim.stats.leaks}`);
}
