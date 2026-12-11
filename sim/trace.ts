import { Sim } from '../src/core/sim';
import { LEVEL_BY_ID, applyIntensity } from '../src/data/levels';
import { makeBot } from './bots';
const [level = '1-4', diff = 'fever', botk = 'expert', seed = '1000', intensity = ''] = process.argv.slice(2);
const sim = new Sim(intensity ? applyIntensity(LEVEL_BY_ID[level], +intensity) : LEVEL_BY_ID[level], { difficulty: diff as any, seed: +seed, memory: [] });
const bot = makeBot(botk as any, +seed);
const every = Math.round(bot.every * 60);
let tick = 0;
const sent: Record<string, number> = {};
sim.recordEvents = true;
while (sim.state === 'playing' && sim.t < 900) {
  if (tick % every === 0) bot.act(sim);
  sim.step();
  for (const e of sim.events) {
    if (e.k === 'spawn' && !e.recruited) sent[e.type] = (sent[e.type] ?? 0) + 1;
    if (e.k === 'organHit') console.log(`  t=${sim.t.toFixed(0)} organ hit ${e.dmg} at ${e.x.toFixed(0)},${e.y.toFixed(0)}`);
    if (e.k === 'antigen') console.log(`  t=${sim.t.toFixed(0)} antigen ${e.germ} -> ${e.level}`);
    if (e.k === 'wave') console.log(`  t=${sim.t.toFixed(0)} WAVE ${e.index + 1}`);
  }
  sim.events.length = 0;
  if (tick % 600 === 0) {
    const byType: Record<string, number> = {};
    for (const c of sim.cells) byType[c.type] = (byType[c.type] ?? 0) + 1;
    const gByType: Record<string, number> = {};
    for (const g of sim.germs) gByType[g.type] = (gByType[g.type] ?? 0) + 1;
    console.log(`t=${sim.t.toFixed(0)} atp=${sim.atp.toFixed(0)} organ=${sim.organHp.toFixed(0)} cells=${JSON.stringify(byType)} germs=${JSON.stringify(gByType)} ag=${JSON.stringify(sim.antigen)}`);
  }
  tick++;
}
console.log(sim.state, 'sent', JSON.stringify(sent), JSON.stringify(sim.stats));
