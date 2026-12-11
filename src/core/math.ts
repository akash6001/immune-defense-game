export const TAU = Math.PI * 2;
export const clamp = (v: number, a: number, b: number) => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const dist2 = (ax: number, ay: number, bx: number, by: number) => {
  const dx = ax - bx;
  const dy = ay - by;
  return dx * dx + dy * dy;
};
export const dist = (ax: number, ay: number, bx: number, by: number) => Math.sqrt(dist2(ax, ay, bx, by));
export const smoothstep = (a: number, b: number, x: number) => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
/** Deterministic hash noise in [0,1) for cosmetic variation. */
export const hash01 = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
/**
 * Splits one difficulty "intensity" into a germ count multiplier (pressure) and a germ HP
 * multiplier (toughness). Harder settings mostly make germs tougher rather than more
 * numerous, so the screen stays readable; easier settings mostly thin the waves out.
 */
export const splitIntensity = (i: number) => {
  const up = i >= 1;
  return { pressure: Math.pow(i, up ? 0.25 : 0.6), toughness: Math.pow(i, up ? 0.75 : 0.4) };
};
