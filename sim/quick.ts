import { runOne } from './harness';
const [level = '1-1', diff = 'fever', bot = 'expert', n = '10'] = process.argv.slice(2);
const t0 = Date.now();
let wins = 0, organ = 0, time = 0, kills = 0, leaks = 0, nets = 0, sent = 0, wave = 0;
for (let i = 0; i < +n; i++) {
  const r = runOne({ level, difficulty: diff as any, bot: bot as any, seed: 1000 + i, memory: [] });
  wins += +r.won; organ += r.organ; time += r.time; kills += r.kills; leaks += r.leaks; nets += r.netosis; sent += r.cellsSent; wave += r.waveReached;
}
const k = +n;
console.log(`${level} ${diff} ${bot}: win ${(100 * wins / k).toFixed(0)}% organ ${(100 * organ / k).toFixed(0)}% time ${(time / k).toFixed(0)}s kills ${(kills / k).toFixed(0)} leaks ${(leaks / k).toFixed(1)} nets ${(nets / k).toFixed(1)} sent ${(sent / k).toFixed(0)} wave ${(wave / k).toFixed(1)}  [${((Date.now() - t0) / k).toFixed(0)} ms/run]`);
