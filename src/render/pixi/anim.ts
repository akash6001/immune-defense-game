// Timing of the sprite animation loops (kept apart from Pixi so it can be tested without a browser).

/** Pictures in one animation loop, played forwards then backwards so the loop has no jump. */
export const ANIM_FRAMES = 16;
/** How many of those pictures play per second of game time. */
export const ANIM_FPS = 12;

/** Which picture of the loop to show at game time t (offset per entity so they don't move in step). */
export function frameIndex(t: number, offset: number, n = ANIM_FRAMES): number {
  if (n <= 1) return 0;
  const period = 2 * n - 2;
  let i = Math.floor(t * ANIM_FPS + offset) % period;
  if (i < 0) i += period;
  return i < n ? i : period - i;
}

/** The game time a loop picture is drawn at. */
export function frameTime(f: number) {
  return f / ANIM_FPS;
}
