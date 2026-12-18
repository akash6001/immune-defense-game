// sim/bots.ts reads process.env for experiments; the browser has no process.
(globalThis as unknown as { process?: unknown }).process ??= { env: {} };
