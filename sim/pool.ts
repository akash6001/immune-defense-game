// Runs simulation configs across worker threads.
import { Worker } from 'node:worker_threads';
import os from 'node:os';
import type { RunConfig, RunResult } from './harness';

export async function runAll(configs: RunConfig[], threads = Math.max(1, os.cpus().length)): Promise<RunResult[]> {
  const results: RunResult[] = new Array(configs.length);
  let next = 0;
  const workerUrl = new URL('./worker.ts', import.meta.url);
  const batch = 8;
  await Promise.all(
    Array.from({ length: Math.min(threads, configs.length) }, () => new Promise<void>((resolve, reject) => {
      const w = new Worker(workerUrl, { execArgv: ['--import', 'tsx'] });
      const feed = () => {
        if (next >= configs.length) {
          w.terminate().then(() => resolve());
          return;
        }
        const start = next;
        const items = configs.slice(start, start + batch);
        next += items.length;
        w.postMessage({ start, items });
      };
      w.on('message', (m: { start: number; out: RunResult[] }) => {
        m.out.forEach((r, i) => (results[m.start + i] = r));
        feed();
      });
      w.on('error', reject);
      feed();
    })),
  );
  return results;
}
