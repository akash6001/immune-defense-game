// Sizes for the phone layout, in stage units (the UI's own pixels before it is scaled to the screen).

/** The phone UI is scaled so the screen's short side is this many stage units. */
export const PHONE_SHORT = 560;
/** Portrait: height of the two-row bar along the top. The world is drawn below it. */
export const PORTRAIT_TOP = 104;
/** Portrait: height of the hint strip along the bottom edge, kept clear of the world (the organ is there). */
export const PORTRAIT_HINT = 56;
/** Portrait: width of the card column down the left edge. */
export const PORTRAIT_COL = 96;
/** World units along the world's top edge (free of germs on desktop too) that may sit under the card column. */
export const PORTRAIT_UNDER = 110;

/** Whether the phone layout suits this screen. */
export function wantsPhone(pref: 'auto' | 'phone' | 'desktop', w: number, h: number): boolean {
  if (pref !== 'auto') return pref === 'phone';
  const short = Math.min(w, h);
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return short <= 540 || (coarse && short <= 640);
}

/** A phone held upright: the game asks to be turned sideways, since it plays in landscape only. */
export function needsTurning(w: number, h: number): boolean {
  if (h <= w) return false;
  const coarse = typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches;
  return coarse && w <= 640;
}
