// What the tutorials teach, and when. No drawing here, so it can be tested without a browser:
// tutorial.ts draws the current step, and game.ts reports what the player does.
//
// Each step waits for its moment (a germ of the right kind on screen, enough ATP), so an idea is
// explained while the player is looking at it, and most steps end with the player doing the thing.
import { INFECTS, tiredStage, type Cell, type Germ, type Sim, type SpawnBlock } from '../core/sim';
import type { CellType, GermType } from '../core/types';
import { CELLS, GERMS } from '../data/content';

/** What a step points at. */
export type Spot =
  /** `click`: a place to click, drawn in gold with a pulsing dot. Without it the ring only says "look at this". */
  | { k: 'world'; x: number; y: number; r: number; click?: boolean }
  | { k: 'card'; type: CellType }
  | { k: 'ui'; sel: string }
  | null;

/** Things the player does that a step can wait for. */
export type Act = 'signal' | 'spawn' | 'menu' | 'choose' | 'select' | 'upgrade';

export interface Step {
  text: string | ((l: Lesson) => string);
  /**
   * read: the game is paused until the player presses the button.
   * do: the game is paused until the player does `act`.
   * watch: the game runs, and the step ends by itself once `until` is true (or after `max` seconds).
   */
  mode: 'read' | 'do' | 'watch';
  act?: Act;
  /** The cell this step is about: the step waits until its card can be used, so nobody is stuck in front of a card they can't afford. */
  cell?: CellType;
  spot?: (l: Lesson) => Spot;
  /** Hold the step back until this is true. */
  when?: (l: Lesson) => boolean;
  /** Leave the step out if this is true when its turn comes (the player already did it). */
  skipIf?: (l: Lesson) => boolean;
  until?: (l: Lesson) => boolean;
  max?: number;
  /** Runs when the step ends. */
  after?: (l: Lesson) => void;
  button?: string;
  /** A do step the player may put off: the label of the button that leaves it out. */
  later?: string;
  side?: 'below' | 'above' | 'left' | 'right' | 'center';
}

/** World x beyond which a germ is still at the very edge of the screen. */
const IN_VIEW = 1540;

export type Phase =
  /** Nothing on screen: waiting for the step's moment. */
  | 'idle'
  /** Its moment has come, but its card can't be used yet: a running note says what it is waiting for. */
  | 'saving'
  | 'show'
  | 'done';

export class Lesson {
  i = 0;
  phase: Phase = 'idle';
  /** Seconds the current watch step has been running. */
  private t = 0;
  /** Cells sent, by type, and events seen, since the level began. */
  sent: Partial<Record<CellType, number>> = {};
  seen: Record<string, number> = {};
  /** The germ and the cell the current steps are about. */
  germId = 0;
  cellId = 0;
  /** Count kept by practice steps. */
  mark = 0;
  /** Goes up whenever what is on screen should be drawn again. */
  version = 0;
  /** Where a practice step suggests clicking. */
  readonly aim = new Aim();
  skipped = false;

  constructor(
    readonly sim: Sim,
    readonly steps: Step[],
    /** "Click" with a mouse, "Tap" on a touch screen. */
    readonly verb: 'Click' | 'Tap' = 'Click',
  ) {
    this.advance();
  }

  get step(): Step | null {
    return this.phase === 'done' ? null : (this.steps[this.i] ?? null);
  }

  /** The step on screen, if any. */
  get shown(): Step | null {
    return this.phase === 'show' ? this.step : null;
  }

  /** True while the game should stand still and only the highlighted thing can be used. */
  get blocking(): boolean {
    const s = this.shown;
    return !!s && s.mode !== 'watch';
  }

  text(): string {
    const s = this.step;
    if (!s) return '';
    if (this.phase === 'saving') return this.savingText();
    return typeof s.text === 'function' ? s.text(this) : s.text;
  }

  spot(): Spot {
    const s = this.step;
    if (!s) return null;
    if (this.phase === 'saving') return s.cell ? { k: 'card', type: s.cell } : null;
    return s.spot?.(this) ?? null;
  }

  sentCount(type: CellType) {
    return this.sent[type] ?? 0;
  }

  count(event: string) {
    return this.seen[event] ?? 0;
  }

  /** Whether the player may do this right now. Always true unless a paused step is waiting for something else. */
  allows(act: Act, cell?: CellType): boolean {
    if (!this.blocking) return true;
    const s = this.shown!;
    if (s.mode !== 'do' || s.act !== act) return false;
    return !cell || !s.cell || s.cell === cell;
  }

  /** The player did something. */
  did(act: Act, cell?: CellType) {
    if (act === 'spawn' && cell) this.sent[cell] = this.sentCount(cell) + 1;
    if (act === 'choose') this.sent.bcell = this.sentCount('bcell') + 1;
    const s = this.shown;
    if (s?.mode === 'do' && s.act === act && (!cell || !s.cell || s.cell === cell)) this.next();
  }

  /** Something happened in the level. */
  saw(event: string) {
    this.seen[event] = this.count(event) + 1;
  }

  /** The button on a read step, or "Later" on a step that can be put off. */
  press() {
    if (this.shown && (this.shown.mode === 'read' || this.shown.later || this.shown.mode === 'watch')) this.next();
  }

  skipAll() {
    if (this.phase === 'done') return;
    this.skipped = true;
    this.phase = 'done';
    this.version++;
  }

  /** Called every frame. `dt` is the game time that passed (0 while paused); `free` is false while a menu is open. */
  update(dt: number, free = true) {
    if (this.phase === 'done' || this.sim.state !== 'playing') return;
    if (this.phase === 'show') {
      const s = this.step!;
      if (s.mode !== 'watch') return;
      this.t += dt;
      if (s.until?.(this) || this.t >= (s.max ?? 20)) this.next();
      return;
    }
    if (free) this.advance();
  }

  private next() {
    const s = this.step;
    this.i++;
    this.phase = 'idle';
    this.version++;
    s?.after?.(this);
    this.advance();
  }

  private advance() {
    for (;;) {
      const s = this.steps[this.i];
      if (!s) {
        this.phase = 'done';
        this.version++;
        return;
      }
      if (s.skipIf?.(this)) {
        this.i++;
        continue;
      }
      if (s.when && !s.when(this)) return this.enter('idle');
      const block = s.cell && s.mode === 'do' && s.act !== 'choose' ? this.sim.canSpawn(s.cell) : null;
      if (block) return this.enter(block === 'atp' || block === 'recharging' ? 'saving' : 'idle');
      this.t = 0;
      this.mark = s.cell ? this.sentCount(s.cell) : 0;
      return this.enter('show');
    }
  }

  private enter(p: Phase) {
    if (this.phase === p && p !== 'show') return;
    this.phase = p;
    this.version++;
  }

  private savingText(): string {
    const type = this.step!.cell!;
    const name = CELLS[type].name;
    const block: SpawnBlock = this.sim.canSpawn(type);
    if (block === 'recharging') return `Next: the <b>${name}</b>. Its card is recharging, one moment.`;
    return `Next: the <b>${name}</b>. Save up for it: <b>${Math.floor(this.sim.atp)} / ${CELLS[type].cost} ATP</b>`;
  }

  // ---------------------------------------------------------------- finding things to point at

  /** The germ the lesson is about: the one picked earlier while it is still loose, else the one furthest along that is in view. */
  germ(types: GermType[]): Germ | null {
    const old = this.sim.germById.get(this.germId);
    if (old && !old.dead && !old.heldBy && types.includes(old.type)) return old;
    let best: Germ | null = null;
    for (const g of this.sim.germs) {
      if (g.dead || g.heldBy || !types.includes(g.type) || g.x > IN_VIEW) continue;
      if (!best || g.s > best.s) best = g;
    }
    if (best) this.germId = best.id;
    return best;
  }

  cellOf(type: CellType): Cell | null {
    const old = this.sim.cellById.get(this.cellId);
    if (old && !old.dead && old.type === type) return old;
    const c = this.sim.cells.find((x) => x.type === type && !x.dead && !x.resident && !x.recruited) ?? null;
    if (c) this.cellId = c.id;
    return c;
  }
}

// ------------------------------------------------------------------ spots

const onGerm = (...types: GermType[]) => (l: Lesson): Spot => {
  const g = l.germ(types);
  return g ? { k: 'world', x: g.x, y: g.y, r: g.r + 26 } : null;
};

/** The spot a good player would send a cell to: on the germ's way, a little ahead of it. */
export function aheadOf(sim: Sim, g: Germ, ahead = 300): { x: number; y: number } {
  const p = { x: 0, y: 0 };
  const endS = sim.vessel.paths[g.path].endS;
  // side branches end where they join: keep the spot on the branch
  const s = Math.min(g.s + ahead, Math.max(g.s, endS - 260));
  // straight ahead of the germ, not off to one side
  const lim = sim.vessel.halfWidth(g.path, s) - 40;
  sim.vessel.point(g.path, s, Math.max(-lim, Math.min(lim, g.d)), p);
  return p;
}

/** How close a germ gets to a suggested spot before the spot moves ahead again. */
const REACHED = 90;

/**
 * A suggested place to click while the game runs. It holds still, so it can be clicked, and
 * moves only when its germ has nearly reached it or is gone.
 */
export class Aim {
  private germ = 0;
  private s = 0;
  private x = 0;
  private y = 0;

  at(sim: Sim, front: Germ | null, dist: number): { x: number; y: number } | null {
    const g = sim.germById.get(this.germ);
    if (g && !g.dead && !g.heldBy && this.s - g.s > REACHED) return { x: this.x, y: this.y };
    if (!front) {
      this.germ = 0;
      return null;
    }
    const p = aheadOf(sim, front, dist);
    this.germ = front.id;
    this.s = front.s + dist;
    this.x = p.x;
    this.y = p.y;
    return p;
  }

  /** Pick a new place next time. */
  clear() {
    this.germ = 0;
  }
}

/** The loose germ nearest the organ that is in view. */
export function frontGerm(sim: Sim): Germ | null {
  let best: Germ | null = null;
  for (const g of sim.germs) {
    if (g.dead || g.heldBy || g.x > IN_VIEW || GERMS[g.type].speed === 0) continue;
    if (!best || g.x < best.x) best = g;
  }
  return best;
}

const ahead = (...types: GermType[]) => (l: Lesson): Spot => {
  const g = l.germ(types);
  if (!g) {
    const p = { x: 0, y: 0 };
    l.sim.vessel.point(0, l.sim.vessel.paths[0].endS * 0.45, 0, p);
    return { k: 'world', ...p, r: 60 };
  }
  return { k: 'world', ...aheadOf(l.sim, g), r: 60 };
};

const onCard = (type: CellType) => (): Spot => ({ k: 'card', type });
const onUi = (sel: string) => (): Spot => ({ k: 'ui', sel });

const onCell = (type: CellType) => (l: Lesson): Spot => {
  const c = l.cellOf(type);
  return c ? { k: 'world', x: c.x, y: c.y, r: c.r + 24 } : null;
};

/** Beside a cell already on the field. */
const besideCell = (type: CellType) => (l: Lesson): Spot => {
  const c = l.cellOf(type);
  if (!c) return null;
  const p = { x: 0, y: 0 };
  l.sim.vessel.clamp(c.x - 70, c.y, 20, p);
  return { k: 'world', x: p.x, y: p.y, r: 50 };
};

/** A killer T cell or NK cell that has started to look tired. */
const onTired = (l: Lesson): Spot => {
  const c = l.sim.cells.find((x) => !x.dead && tiredStage(x) > 0);
  return c ? { k: 'world', x: c.x, y: c.y, r: c.r + 24 } : null;
};

const resident = (l: Lesson): Spot => {
  const c = l.sim.cells.find((x) => x.resident);
  return c ? { k: 'world', x: c.x, y: c.y, r: 56 } : null;
};

const sees = (...types: GermType[]) => (l: Lesson) => !!l.germ(types);

/** "Signal, then card": two steps that send one cell. They are left out if the player already sent one. */
function send(cell: CellType, signalText: string | ((l: Lesson) => string), cardText: string | ((l: Lesson) => string), spot: (l: Lesson) => Spot, when?: Step['when']): Step[] {
  const skipIf = (l: Lesson) => l.sentCount(cell) > 0;
  return [
    { mode: 'do', act: 'signal', cell, text: signalText, spot, skipIf, when: (l) => (!when || when(l)) && !!spot(l), side: 'above' },
    { mode: 'do', act: 'spawn', cell, text: cardText, spot: onCard(cell), skipIf, side: 'below' },
  ];
}

const read = (text: Step['text'], spot?: Step['spot'], when?: Step['when'], more: Partial<Step> = {}): Step => ({ mode: 'read', text, spot, when, ...more });

const INFECTED: GermType[] = ['infected', 'hidden'];

// ------------------------------------------------------------------ the lessons

const LESSONS: Record<string, () => Step[]> = {
  '1-1': () => [
    read(
      'This is the <b>heart</b>. Germs will drift towards it, and each one that gets in hurts it. Your job: stop them.',
      () => ({ k: 'world', x: 122, y: 490, r: 125 }),
      undefined,
      {
        side: 'right',
        button: 'Bring them on ›',
        // nothing happens for the first 14 seconds otherwise, and a new player would be reading about germs they can't see
        after: (l) => void l.sim.callNextWave(),
      },
    ),
    read('Here comes one! Purple means <b>bacteria</b>: a germ. The faint red discs are your own red blood cells, so ignore those.', onGerm('bacteria'), sees('bacteria'), { side: 'left' }),
    ...send(
      'neutrophil',
      (l) => `${l.verb} the gold circle, in the germ’s path. That leaves a <b>signal</b>: the place your next cell will swim to.`,
      (l) => `Now ${l.verb.toLowerCase()} the <b>Neutrophil</b> card. It’s a white blood cell that eats germs.`,
      ahead('bacteria'),
    ),
    { mode: 'watch', text: 'There it goes! Watch it swim to your signal and hunt for germs nearby.', spot: onCell('neutrophil'), until: (l) => l.count('engulf') > 0, max: 25 },
    read(
      (l) => (l.count('engulf') ? 'Got it! It swallowed the germ whole. ' : '') + 'A neutrophil costs <b>50 ATP</b>, your energy. ATP refills by itself, so spend it as it comes in.',
      onUi('.atp'),
      undefined,
      { side: 'below' },
    ),
    {
      mode: 'watch',
      cell: 'neutrophil',
      text: (l) => {
        const v = l.verb;
        const now = l.sim.signal
          ? l.sim.canSpawn('neutrophil')
            ? 'Signal placed. The card is recharging, one moment.'
            : `Signal placed. Now ${v.toLowerCase()} the <b>Neutrophil</b> card.`
          : l.sim.canSpawn('neutrophil')
            ? 'The card is recharging, one moment.'
            : `${v} the gold circle to leave a signal.`;
        return `<b>Your turn: send 2 more.</b> ${now} <b>${Math.min(2, l.sentCount('neutrophil') - l.mark)} / 2</b>`;
      },
      spot: (l) => {
        if (l.sim.signal) l.aim.clear();
        // nothing to click while the card recharges
        if (l.sim.canSpawn('neutrophil')) return null;
        if (l.sim.signal) return { k: 'card', type: 'neutrophil' };
        const p = l.aim.at(l.sim, frontGerm(l.sim), 240);
        return p && { k: 'world', x: p.x, y: p.y, r: 50, click: true };
      },
      until: (l) => l.sentCount('neutrophil') - l.mark >= 2,
      max: 45,
    },
    read('That’s the whole game: <b>signal, send, repeat</b>. Neutrophils only last about 40 seconds, so keep sending. Five waves are coming, and the last is the biggest.', undefined, undefined, {
      button: 'I’m ready!',
      side: 'center',
    }),
  ],

  '1-2': () => [
    ...send(
      'macrophage',
      (l) => `New cell: the <b>macrophage</b>, or “big eater”. It’s slow, so give it a head start. ${l.verb} here to leave a signal.`,
      (l) => `Now ${l.verb.toLowerCase()} the macrophage card. It costs more than a neutrophil, but it holds two germs at once and lives almost three times as long.`,
      ahead('bacteria'),
    ),
    {
      mode: 'do',
      act: 'select',
      text: (l) => `You have ATP to spare, so make your macrophage stronger. ${l.verb} it.`,
      spot: onCell('macrophage'),
      when: (l) => canUpgrade(l, 'macrophage'),
      skipIf: (l) => l.count('upgrade') > 0,
      later: 'Not now',
      side: 'above',
    },
    {
      mode: 'do',
      act: 'upgrade',
      text: (l) => `${l.verb} <b>Upgrade</b>. It costs ATP, and this one cell stays stronger for the rest of its life.`,
      spot: onUi('.cell-pop .btn'),
      skipIf: (l) => l.count('upgrade') > 0 || !canUpgrade(l, 'macrophage'),
      later: 'Not now',
      side: 'right',
    },
  ],

  '1-3': () => [
    read('This time they come in <b>crowds</b>, too many to eat one by one. Slow them down first.', onGerm('bacteria'), sees('bacteria'), { side: 'left', skipIf: (l) => l.sentCount('mast') > 0 }),
    ...send(
      'mast',
      (l) => `${l.verb} in the crowd’s path.`,
      (l) => `Now ${l.verb.toLowerCase()} the <b>mast cell</b> card. It doesn’t eat germs: it lets out <b>histamine</b>, which slows every germ around it.`,
      ahead('bacteria'),
    ),
    { mode: 'watch', text: 'When the crowd reaches it, it will burst. Get neutrophils ready behind it.', spot: onCell('mast'), until: (l) => l.count('histamine') > 0, max: 30 },
    { mode: 'watch', text: 'Histamine! The germs are slow now, and two free neutrophils came to help. A mast cell can do this three times.', max: 8, skipIf: (l) => !l.count('histamine') },
  ],

  '1-4': () => [
    read('See the coat around this one? It’s a slippery <b>capsule</b>. Cells that try to swallow this germ slide right off.', onGerm('encapsulated'), sees('encapsulated'), { side: 'left' }),
    ...send(
      'dendritic',
      (l) => `<b>Antibodies</b> can stick to that coat, but first your body needs a sample of the germ. ${l.verb} the germ.`,
      'Send a <b>dendritic cell</b>, your scout. It grabs a piece of the germ, called an <b>antigen</b>.',
      onGerm('encapsulated'),
    ),
    {
      mode: 'watch',
      text: 'Your scout takes its sample, then carries it out of the vessel to show your B cells. Hold the germs off meanwhile.',
      spot: onCell('dendritic'),
      until: (l) => l.sim.antigen.encapsulated > 0,
      max: 40,
    },
    {
      mode: 'do',
      act: 'menu',
      cell: 'bcell',
      text: (l) => `Sample delivered! Now <b>B cells</b> can make antibodies for it. ${l.verb} the B cell card.`,
      spot: onCard('bcell'),
      when: (l) => l.sim.antigen.encapsulated > 0,
      skipIf: (l) => l.sentCount('bcell') > 0,
      side: 'below',
    },
    {
      mode: 'do',
      act: 'choose',
      cell: 'bcell',
      text: 'Antibodies only fit one kind of germ. Pick the one with the coat.',
      spot: onUi('.dropdown .opt[data-germ=encapsulated]'),
      skipIf: (l) => l.sentCount('bcell') > 0,
      side: 'right',
    },
    { mode: 'watch', text: 'Watch the antibodies fly. They stick to the coat and give your cells something to grip.', spot: onCell('bcell'), until: coated, max: 30 },
    read('This one is coated in antibodies, so neutrophils can swallow it. <b>Scout, B cell, then neutrophils</b>: that’s how you beat capsules.', (l) => {
      const g = l.sim.germs.find((x) => !x.dead && !x.heldBy && x.type === 'encapsulated' && x.opsonized > 0 && x.x < IN_VIEW);
      return g ? { k: 'world', x: g.x, y: g.y, r: g.r + 26 } : null;
    }, coated),
  ],

  '1-5': () => [
    read('This orange germ leaks <b>toxin</b>. It hurts the intestines from a distance and poisons cells that eat it.', onGerm('toxin'), sees('toxin'), { side: 'left' }),
    ...send(
      'dendritic',
      (l) => `The answer is the same as last time: a sample, then antibodies, which also switch the toxin off. ${l.verb} the germ.`,
      'Send your scout, the <b>dendritic cell</b>.',
      onGerm('toxin'),
    ),
    {
      mode: 'do',
      act: 'menu',
      cell: 'bcell',
      text: (l) => `You have the sample. ${l.verb} the <b>B cell</b> card, then pick the toxin germ.`,
      spot: onCard('bcell'),
      when: (l) => l.sim.antigen.toxin > 0,
      skipIf: (l) => l.sentCount('bcell') > 0,
      side: 'below',
    },
    {
      mode: 'do',
      act: 'choose',
      cell: 'bcell',
      text: 'Pick the toxin germ.',
      spot: onUi('.dropdown .opt[data-germ=toxin]'),
      skipIf: (l) => l.sentCount('bcell') > 0,
      side: 'right',
    },
    ...send(
      'helperT',
      (l) => `New cell: the <b>helper T cell</b>. It doesn’t fight, it makes the cells around it better. ${l.verb} beside your B cell.`,
      (l) => `${l.verb} its card. Near a helper T cell, B cells fire twice as fast and germ-eaters digest faster.`,
      besideCell('bcell'),
      (l) => !!l.cellOf('bcell')?.arrived,
    ),
  ],

  '1-6': () => [
    read('Germs now come down <b>two branches</b>. Guard the place where they meet, and get your scout out early.', () => ({ k: 'world', x: 1010, y: 465, r: 130 }), undefined, { side: 'left' }),
  ],

  '2-1': () => [
    read('A <b>virus</b> is hiding inside this cell of your own body, and turning it into a virus factory. Your germ-eaters won’t touch it.', onGerm(...INFECTED), sees(...INFECTED), { side: 'below' }),
    ...send(
      'dendritic',
      (l) => `First get a sample, as before. ${l.verb} the infected cell.`,
      'Send your scout, the <b>dendritic cell</b>.',
      onGerm(...INFECTED),
    ),
    ...send(
      'killerT',
      (l) => `The sample is in, so <b>killer T cells</b> now know what to look for. ${l.verb} near an infected cell.`,
      (l) => `${l.verb} its card. A <b>killer T cell</b> finds infected cells and makes them self-destruct, viruses and all.`,
      onGerm(...INFECTED),
      (l) => l.sim.killerReady() && sees(...INFECTED)(l),
    ),
    read('Macrophages can still eat viruses that are <b>loose</b> in the blood. Catch them before they get into a cell.', onCard('macrophage'), (l) => l.sentCount('killerT') > 0, {
      side: 'below',
    }),
    read('This killer T cell is fading and its battery is low: it’s <b>tired</b>. Killing without a break wears it out, and it slows down. Rest helps, so send a second one to share the work.', onTired, (l) => !!onTired(l), {
      side: 'above',
    }),
  ],

  '2-2': () => [
    read('This will be a longer fight, and killer T cells get <b>tired</b>. A <b>helper T cell</b> beside them makes them work faster and tire half as fast. It needs a sample first too.', onCard('helperT'), sees(...INFECTED), {
      side: 'below',
      skipIf: (l) => l.sentCount('helperT') > 0,
    }),
  ],

  '2-4': () => [
    read('Healthy cells wear <b>ID badges</b> that killer T cells check. Herpes makes this infected cell hide its badges, so killer T cells miss it.', onGerm('hidden'), sees('hidden'), { side: 'below' }),
    ...send(
      'nk',
      (l) => `${l.verb} near it.`,
      (l) => `${l.verb} its card. <b>NK cells</b> (natural killers) destroy any cell with no badge. They need no sample first.`,
      onGerm('hidden'),
    ),
  ],

  '2-6': () => [
    read('This flu has <b>drifted</b>: its surface changed, so antibodies made for the old flu only half work. Killer T cells still work fully.', onGerm('fluDrift'), sees('fluDrift'), { side: 'left' }),
  ],

  '3-1': () => [
    read('<b>Yeast</b> is a fungus. Each one can grow two new ones, so stop it early. Neutrophils are your best yeast hunters.', onGerm('yeast'), sees('yeast'), { side: 'left' }),
  ],

  '3-2': () => [
    read('A mould <b>spore</b>. Macrophages can eat it now, while it’s small.', onGerm('spore'), sees('spore'), { side: 'left' }),
    read('This spore got away and took root. It’s too big to swallow and it harms the lungs. Send <b>neutrophils</b>: their sticky nets hurt it most.', onGerm('hyphae'), sees('hyphae'), { side: 'below' }),
  ],

  '3-3': () => [
    read('A <b>blood fluke</b>: a worm far too big for any cell to swallow.', onGerm('fluke'), sees('fluke'), { side: 'left' }),
    ...send(
      'eosinophil',
      (l) => `${l.verb} in its path.`,
      (l) => `${l.verb} its card. The <b>eosinophil</b> clings to worms and blasts them. Antibodies on the worm make each blast stronger.`,
      ahead('fluke'),
    ),
  ],

  '3-4': () => [
    read('<b>Malaria</b> parasites dive into red blood cells within seconds. Antibodies stop them getting in, so send a scout and then B cells.', onGerm('merozoite'), sees('merozoite'), { side: 'left' }),
    read('This red blood cell has a parasite inside. Send <b>macrophages</b> to remove it before it bursts.', onGerm('iRBC'), sees('iRBC'), { side: 'below' }),
  ],

  '4-1': () => [
    read('These <b>mast cells</b> live here and are allergic. When pollen drifts past, they burst and cause <b>inflammation</b>.', resident, undefined, { side: 'below' }),
    read('This is the <b>inflammation</b> meter. Pollen itself is harmless, but above the line, inflammation hurts the airway.', onUi('.inflam-bar'), undefined, { side: 'below' }),
    ...send(
      'treg',
      (l) => `So the job here is to keep things calm. ${l.verb} beside a mast cell.`,
      (l) => `${l.verb} its card. <b>Regulatory T cells</b> don’t attack. Mast cells inside their glow stay calm, and the meter cools down.`,
      (l) => {
        const c = l.sim.cells.find((x) => x.resident);
        if (!c) return null;
        const p = { x: 0, y: 0 };
        l.sim.vessel.clamp(c.x, c.y, 40, p);
        return { k: 'world', x: p.x, y: p.y, r: 60 };
      },
    ),
  ],

  '4-2': () => [
    read('Real bacteria this time, so you need neutrophils. But each one adds a little <b>inflammation</b>. Fight inside a regulatory T cell’s glow to keep it low.', onUi('.inflam-bar'), undefined, { side: 'below' }),
  ],

  '4-4': () => [
    read('A <b>rogue T cell</b>. It’s one of your own, so germ-eaters ignore it. Send a <b>regulatory T cell</b> to switch it off.', onGerm('autoT'), sees('autoT'), { side: 'left' }),
  ],

  '4-5': () => [
    read('A <b>tumour cell</b>: one of your own cells gone wrong. Send a scout for a sample, then <b>killer T cells</b>.', onGerm('tumor'), sees('tumor'), { side: 'left' }),
    read('This tumour cell hides its ID badges, so killer T cells miss it. Send <b>NK cells</b>.', onGerm('stealthTumor'), sees('stealthTumor'), { side: 'left' }),
  ],

  '5-2': () => [
    read('<b>HIV</b> hunts helper T cells, like the ones living here, and turns them into virus factories. Get antibodies onto it early.', resident, undefined, { side: 'below' }),
  ],

  '5-5': () => [
    read('In a <b>cytokine storm</b>, every living germ pushes inflammation up. Clear them fast, and keep regulatory T cells near the fighting.', onUi('.inflam-bar'), undefined, { side: 'below' }),
  ],

  '5-6': () => [
    read('<b>Sepsis</b>: everything at once, from three directions, and the germs themselves raise inflammation. Use everything you’ve learned.', undefined, undefined, { side: 'center' }),
  ],
};

function canUpgrade(l: Lesson, type: CellType): boolean {
  const c = l.cellOf(type);
  const cost = c ? l.sim.upgradeCost(c) : null;
  // enough left for a neutrophil afterwards, and not a cell about to die of old age
  return !!c && c.arrived && cost !== null && l.sim.atp >= cost + CELLS.neutrophil.cost && c.life - c.age > 40;
}

function coated(l: Lesson): boolean {
  return l.sim.germs.some((g) => !g.dead && !g.heldBy && g.type === 'encapsulated' && g.opsonized > 0 && g.x < IN_VIEW);
}

export const LESSON_IDS = Object.keys(LESSONS);

export function lessonSteps(levelId: string): Step[] {
  return LESSONS[levelId]?.() ?? [];
}

// ------------------------------------------------------------------ help when stuck

export interface Advice {
  key: string;
  text: string;
  spot: Spot;
  card: CellType | null;
  /** The germ the spot is on, when it should follow it. */
  germ?: number;
  /** The spot is this far ahead of the front germ. */
  ahead?: number;
}

/** Seconds without sending a cell before the coach speaks up, and how long it stays quiet after being heard or closed. */
const IDLE = 10;
const IDLE_DANGER = 5;
const QUIET = 9;
const STAY = 14;

/**
 * Watches a player who hasn't beaten the level yet and, when they stop sending cells while germs
 * come in, says what to do next. It never pauses the game.
 */
export class Coach {
  advice: Advice | null = null;
  private idle = 0;
  private quiet = 0;
  private shownFor = 0;
  private signalFor = 0;
  private aim = new Aim();

  constructor(
    readonly sim: Sim,
    readonly verb: 'Click' | 'Tap' = 'Click',
  ) {}

  /** The player sent a cell: they are playing, so step back. */
  sent() {
    this.idle = 0;
    this.signalFor = 0;
    this.close();
  }

  close() {
    if (this.advice) this.quiet = QUIET;
    this.advice = null;
    this.shownFor = 0;
  }

  /** `free` is false while a tutorial step or a menu is on screen. */
  update(dt: number, free = true) {
    const s = this.sim;
    if (s.state !== 'playing' || !free) {
      this.advice = null;
      return;
    }
    this.quiet = Math.max(0, this.quiet - dt);
    this.signalFor = s.signal ? this.signalFor + dt : 0;
    this.idle = s.germs.length ? this.idle + dt : 0;
    if (this.advice) {
      this.shownFor += dt;
      if (this.shownFor > STAY || !s.germs.length) this.close();
      // a signal went down, as the advice asked: move on to "now the card"
      else if (this.signalFor > 0 && this.advice.key !== 'card' && this.advice.card) this.show(this.cardAdvice(this.advice.card));
      else this.track(this.advice);
      return;
    }
    if (this.quiet > 0) return;
    const a = this.find();
    if (a) this.show(a);
  }

  /** Keeps the hint's circle with the germ it is about. */
  private track(a: Advice) {
    if (a.germ) {
      const g = this.sim.germById.get(a.germ);
      if (!g || g.dead || g.heldBy) this.close();
      else a.spot = { k: 'world', x: g.x, y: g.y, r: g.r + 26, click: true };
    } else if (a.ahead) {
      const p = this.aim.at(this.sim, frontGerm(this.sim), a.ahead);
      a.spot = p && { k: 'world', x: p.x, y: p.y, r: 50, click: true };
    }
  }

  private show(a: Advice) {
    this.advice = a;
    this.shownFor = 0;
    this.aim.clear();
    this.track(a);
  }

  private cardAdvice(card: CellType): Advice {
    return { key: 'card', text: `Good. Now ${this.verb.toLowerCase()} the <b>${CELLS[card].name}</b> card to send it there.`, spot: null, card };
  }

  private find(): Advice | null {
    const s = this.sim;
    if (!s.germs.length) return null;
    const front = frontGerm(s);
    const close = !!front && front.s > s.vessel.paths[front.path].endS * 0.6 && front.path === 0;
    if (this.idle < (close ? IDLE_DANGER : IDLE)) return null;
    // a signal waits for a card
    if (s.signal && this.signalFor > 4) {
      const c = this.fighter();
      if (c) return this.cardAdvice(c);
    }
    const chain = this.chainAdvice();
    if (chain) return chain;
    const card = this.fighter();
    if (!card || !front) return null;
    // enough cells at work already
    const fighters = s.cells.filter((c) => !c.dead && !c.resident && (c.type === 'neutrophil' || c.type === 'macrophage')).length;
    if (!close && fighters * 2 >= s.germs.length) return null;
    const organ = s.level.organName.toLowerCase();
    const v = this.verb;
    return {
      key: close ? 'danger' : 'idle',
      text: close
        ? `Germs are close to the ${organ}! ${v} the gold circle in front of them, then ${v.toLowerCase()} the <b>${CELLS[card].name}</b> card.`
        : `You have <b>${Math.floor(s.atp)} ATP</b> to spend. ${v} the gold circle to leave a signal, then ${v.toLowerCase()} the <b>${CELLS[card].name}</b> card.`,
      spot: null,
      ahead: close ? 150 : 260,
      card,
    };
  }

  /** Scout first, then the cell that needs its sample. */
  private chainAdvice(): Advice | null {
    const s = this.sim;
    const has = (t: CellType) => s.cells.some((c) => c.type === t && !c.dead);
    const v = this.verb;
    for (const g of s.germs) {
      if (g.dead || g.x > IN_VIEW) continue;
      const killer = g.type === 'infected' || g.type === 'tumor';
      const ab = !killer && (!!GERMS[g.type].capsule || !!GERMS[g.type].toxin || !!INFECTS[g.type]);
      const helper: CellType | null = killer && s.level.roster.includes('killerT') ? 'killerT' : ab && s.level.roster.includes('bcell') ? 'bcell' : null;
      const ag = s.agOf(g);
      if (!helper || !ag) continue;
      const name = GERMS[g.type].name.toLowerCase();
      const ready = helper === 'bcell' ? s.antigen[ag] > 0 : s.killerReady();
      if (!ready) {
        if (has('dendritic') || s.pending[ag] > 0 || s.canSpawn('dendritic')) continue;
        return { key: 'scout', text: `To beat this one (${name}) you need a sample. ${v} it, then send a <b>Dendritic cell</b>.`, spot: null, germ: g.id, card: 'dendritic' };
      }
      if (has(helper) || s.canSpawn(helper, helper === 'bcell' ? ag : null)) continue;
      return helper === 'bcell'
        ? { key: 'bcell', text: `You have the sample. Now send a <b>B cell</b> and pick ${name}.`, spot: null, card: 'bcell' }
        : { key: 'killerT', text: `You have the sample. ${v} near the ${name}, then send a <b>Killer T cell</b>.`, spot: null, germ: g.id, card: 'killerT' };
    }
    return null;
  }

  private fighter(): CellType | null {
    const order: CellType[] = ['neutrophil', 'macrophage', 'nk', 'killerT'];
    return order.find((t) => this.sim.level.roster.includes(t) && !this.sim.canSpawn(t)) ?? null;
  }
}

// ------------------------------------------------------------------ after a loss

/** What this player could change, from how they actually played, or null if nothing stands out. */
export function lossReason(sim: Sim, sent: Partial<Record<CellType, number>>, spare: number): string | null {
  const lv = sim.level;
  const cheap = Math.min(...lv.roster.map((c) => CELLS[c].cost));
  const n = sim.stats.cellsSent;
  if (n < 4) return `You ${n ? `only sent ${n} ${n === 1 ? 'cell' : 'cells'}` : 'didn’t send any cells'}. They only live for a while, so keep sending new ones through every wave.`;
  if (spare >= cheap * 4) return `You had ${Math.floor(spare)} ATP left over. Unspent ATP does nothing, so send a cell whenever a card is ready.`;
  const needs = lv.germs.some((g) => GERMS[g].capsule || GERMS[g].toxin);
  if (needs && lv.roster.includes('bcell') && !sent.bcell)
    return sent.dendritic
      ? 'You got a sample but never sent a B cell. Its antibodies are what stop the tougher germs here.'
      : 'Some of these germs can’t be beaten without antibodies. Send a dendritic cell to one first, then a B cell.';
  if (lv.germs.includes('infected') && lv.roster.includes('killerT') && !sent.killerT) return 'Infected cells kept making new viruses. Send a dendritic cell for a sample, then killer T cells to destroy them.';
  if (sim.stats.exhausted >= 3) return `${sim.stats.exhausted} of your killers wore out and slowed down. Send two together so they share the work${lv.roster.includes('killerT') && lv.roster.includes('helperT') ? ', and keep a helper T cell near killer T cells: they tire half as fast' : ''}.`;
  return null;
}
