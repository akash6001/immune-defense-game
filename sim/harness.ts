import { Sim } from '../src/core/sim';
import type { DifficultyId, GermType, LevelDef } from '../src/core/types';
import { LEVEL_BY_ID, applyIntensity } from '../src/data/levels';
import { DIFFICULTIES, EXHAUSTION } from '../src/data/content';

// The same for the exhaustion numbers: EX='{"slowest":0.2}'
if (process.env.EX) Object.assign(EXHAUSTION, JSON.parse(process.env.EX));

// Lets experiments try other difficulty settings: DIFF_OVERRIDE='{"storm":{"hp":1.2}}'
if (process.env.DIFF_OVERRIDE) {
  const o = JSON.parse(process.env.DIFF_OVERRIDE) as Record<string, object>;
  for (const [k, v] of Object.entries(o)) Object.assign((DIFFICULTIES as Record<string, object>)[k], v);
}
import { makeBot, setRelayHabit, type BotKind, type RelayHabit } from './bots';

export interface RunResult {
  won: boolean;
  organ: number;
  stars: number;
  time: number;
  kills: number;
  leaks: number;
  netosis: number;
  cellsSent: number;
  waveReached: number;
  exhausted: number;
}

export interface RunConfig {
  level: string;
  difficulty: DifficultyId;
  bot: BotKind;
  seed: number;
  memory: GermType[];
  /** Optional override used by the tuner. */
  intensity?: number;
  /** Remove a cell from the roster (usefulness check). */
  without?: string;
  /** Override the extra per-difficulty intensity (used by the tuner). */
  diffScale?: number;
  /** When the bot replaces tired killers (default: once they are exhausted). */
  relay?: RelayHabit;
}

export function runOne(cfg: RunConfig): RunResult {
  let base = LEVEL_BY_ID[cfg.level];
  if (cfg.intensity !== undefined) base = applyIntensity(base, cfg.intensity);
  const level: LevelDef = {
    ...base,
    roster: cfg.without ? base.roster.filter((c) => c !== cfg.without) : base.roster,
    diffScale: cfg.diffScale !== undefined ? { ...base.diffScale, [cfg.difficulty]: cfg.diffScale } : base.diffScale,
  };
  const sim = new Sim(level, { difficulty: cfg.difficulty, seed: cfg.seed, memory: cfg.memory });
  sim.recordEvents = false;
  setRelayHabit(cfg.relay);
  const bot = makeBot(cfg.bot, cfg.seed);
  const every = Math.max(1, Math.round(bot.every * 60));
  let tick = 0;
  while (sim.state === 'playing' && sim.t < 900) {
    if (tick % every === 0) bot.act(sim);
    sim.step();
    tick++;
  }
  return {
    won: sim.state === 'won',
    organ: sim.organHp / sim.organMax,
    stars: sim.state === 'won' ? sim.stars() : 0,
    time: sim.t,
    kills: sim.stats.kills,
    leaks: sim.stats.leaks,
    netosis: sim.stats.netosis,
    cellsSent: sim.stats.cellsSent,
    waveReached: sim.waveIdx + 1,
    exhausted: sim.stats.exhausted,
  };
}
