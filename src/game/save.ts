import type { DifficultyId, GermType } from '../core/types';

export interface SaveData {
  version: 1;
  stars: Record<string, number>;
  /** Germ types the player has built lasting immunological memory against. */
  memory: GermType[];
  tutorialDone: Record<string, boolean>;
  settings: {
    difficulty: DifficultyId;
    music: boolean;
    sfx: boolean;
    volume: number;
    musicVolume: number;
    unlockAll: boolean;
    showRanges: boolean;
    /** Hints during a level the player hasn't beaten yet, when they stop sending cells. */
    hints: boolean;
    /** Fewer frames, 1x pixel density and a slower-refreshing backdrop, to save battery and heat. */
    batterySaver: boolean;
    /** Screen layout: picked from the screen size, or forced to the phone or desktop layout. */
    layout: 'auto' | 'phone' | 'desktop';
    /** Graphics: WebGL when the browser has it (auto), or always the original 2D canvas drawing. */
    renderer: 'auto' | 'canvas';
  };
}

const KEY = 'immune-defense-save-v1';

function fresh(): SaveData {
  return {
    version: 1,
    stars: {},
    memory: [],
    tutorialDone: {},
    settings: { difficulty: 'fever', music: true, sfx: true, volume: 0.6, musicVolume: 0.8, unlockAll: false, showRanges: false, hints: true, batterySaver: false, layout: 'auto', renderer: 'auto' },
  };
}

export function loadSave(): SaveData {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return fresh();
    const d = JSON.parse(raw) as SaveData;
    const f = fresh();
    return { ...f, ...d, settings: { ...f.settings, ...(d.settings ?? {}) } };
  } catch {
    return fresh();
  }
}

export function writeSave(d: SaveData) {
  try {
    localStorage.setItem(KEY, JSON.stringify(d));
  } catch {
    /* storage may be unavailable (private mode); progress just won't persist */
  }
}

export function resetSave(keepSettings: SaveData['settings']): SaveData {
  const f = fresh();
  f.settings = { ...keepSettings };
  writeSave(f);
  return f;
}
