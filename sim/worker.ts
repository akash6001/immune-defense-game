import { parentPort } from 'node:worker_threads';
import { runOne, type RunConfig } from './harness';

parentPort!.on('message', (m: { start: number; items: RunConfig[] }) => {
  const out = m.items.map((c) => runOne(c));
  parentPort!.postMessage({ start: m.start, out });
});
