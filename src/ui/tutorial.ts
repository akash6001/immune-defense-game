// Draws the tutorial and the coach's hints. What they say and when is decided in lessons.ts.
import { h } from './dom';
import type { Advice, Lesson, Spot } from './lessons';

/** "Click" for a mouse, "Tap" for a touch screen. */
export function pressVerb(): 'Click' | 'Tap' {
  return typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches ? 'Tap' : 'Click';
}

/** An area of the stage to point at. */
export interface TutRect {
  x: number;
  y: number;
  w: number;
  h: number;
  round?: boolean;
}

export interface TutHooks {
  /** Where a spot is on the stage right now. */
  rect: (spot: Spot) => TutRect | null;
  /** The stage's size, and whether it is a portrait phone (cards down the left edge, organ at the bottom). */
  geometry: () => { w: number; h: number; portrait: boolean; top: number; bannerTop: boolean };
  onSkip: () => void;
}

type Side = 'below' | 'above' | 'left' | 'right' | 'center';

export class TutorialView {
  private el: HTMLElement;
  private drawn = -1;
  private banner: Banner;

  constructor(
    stage: HTMLElement,
    private lesson: Lesson,
    private hooks: TutHooks,
  ) {
    this.el = h('div', { class: 'tut' });
    stage.appendChild(this.el);
    this.banner = new Banner(stage, hooks);
  }

  destroy() {
    this.el.remove();
    this.banner.hide();
  }

  /** Draw again from scratch, e.g. after the screen changed shape. */
  refresh() {
    this.drawn = -1;
  }

  /** Called every frame. */
  update() {
    const l = this.lesson;
    if (this.drawn !== l.version) {
      this.drawn = l.version;
      this.el.replaceChildren();
      if (l.blocking) this.drawPaused();
    }
    if (l.phase === 'saving' || (l.phase === 'show' && !l.blocking)) {
      this.banner.show('lesson' + l.i, l.text(), l.spot(), [
        l.phase === 'show' && !l.step!.cell ? { label: 'Got it', click: () => l.press() } : null,
        { label: 'Skip tutorial', quiet: true, click: () => this.hooks.onSkip() },
      ]);
    } else this.banner.hide();
  }

  /** The player clicked something that isn't lit: point at the bubble instead of doing nothing. */
  nudge() {
    const b = this.el.querySelector('.bubble');
    if (!b) return;
    b.classList.remove('nudge');
    void (b as HTMLElement).offsetWidth;
    b.classList.add('nudge');
  }

  private drawPaused() {
    const l = this.lesson;
    const s = l.shown!;
    const r = this.hooks.rect(l.spot());
    const geo = this.hooks.geometry();
    const W = geo.w;
    const H = geo.h;
    const block = (x: number, y: number, w: number, hh: number) => {
      if (w > 0 && hh > 0) this.el.appendChild(h('div', { class: 'blocker', style: `left:${x}px;top:${y}px;width:${w}px;height:${hh}px`, onpointerdown: () => this.nudge() }));
    };
    let hole = '';
    if (r) {
      const pad = r.round ? 0 : 8;
      let x = r.x - pad;
      let y = r.y - pad;
      let w = r.w + pad * 2;
      let hh = r.h + pad * 2;
      if (r.round) {
        const d = Math.max(w, hh);
        x -= (d - w) / 2;
        y -= (d - hh) / 2;
        w = hh = d;
        const rr = d / 2;
        hole = `M ${x} ${y + rr} a ${rr} ${rr} 0 1 0 ${d} 0 a ${rr} ${rr} 0 1 0 ${-d} 0 Z`;
      } else {
        const k = 16;
        hole = `M ${x + k} ${y} H ${x + w - k} Q ${x + w} ${y} ${x + w} ${y + k} V ${y + hh - k} Q ${x + w} ${y + hh} ${x + w - k} ${y + hh} H ${x + k} Q ${x} ${y + hh} ${x} ${y + hh - k} V ${y + k} Q ${x} ${y} ${x + k} ${y} Z`;
      }
      if (s.mode === 'do') {
        // blockers around the hole, so only the highlighted thing can be clicked
        const x0 = Math.max(0, x);
        const y0 = Math.max(0, y);
        const x1 = Math.min(W, x + w);
        const y1 = Math.min(H, y + hh);
        block(0, 0, W, y0);
        block(0, y1, W, H - y1);
        block(0, y0, x0, y1 - y0);
        block(x1, y0, W - x1, y1 - y0);
      } else block(0, 0, W, H);
      this.el.appendChild(h('div', { class: 'ring' + (s.mode === 'do' ? ' act' : ''), style: `left:${x}px;top:${y}px;width:${w}px;height:${hh}px;${r.round ? '' : 'border-radius:16px'}` }));
      if (s.mode === 'do' && r.round) this.el.appendChild(h('div', { class: 'finger', style: `left:${x + w / 2}px;top:${y + hh / 2}px` }));
    } else block(0, 0, W, H);
    this.el.insertAdjacentHTML(
      'afterbegin',
      `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path fill-rule="evenodd" fill="rgba(2,5,14,${s.mode === 'do' ? 0.62 : 0.55})" d="M0 0 H ${W} V ${H} H 0 Z ${hole}"/></svg>`,
    );
    if (s.act === 'signal' && r) this.el.appendChild(h('div', { class: 'press-here', style: `left:${r.x + r.w / 2}px;top:${r.y + r.h + 8}px` }, `${l.verb} here`));
    const last = l.i === l.steps.length - 1;
    const bubble = h(
      'div',
      { class: 'bubble' },
      h('div', { class: 'say', html: l.text() }),
      h(
        'div',
        { class: 'foot' },
        s.mode === 'read' ? h('button', { class: 'btn small go', onclick: () => l.press() }, s.button ?? (last ? 'Got it' : 'Next ›')) : null,
        s.later ? h('button', { class: 'btn small ghost', onclick: () => l.press() }, s.later) : null,
        h('div', { class: 'spacer' }),
        last ? null : h('button', { class: 'skip', onclick: () => this.hooks.onSkip() }, 'Skip tutorial'),
      ),
    );
    this.el.appendChild(bubble);
    place(bubble, r, s.side, geo);
  }
}

/** Puts a bubble beside what it talks about, kept on screen. */
function place(bubble: HTMLElement, r: TutRect | null, want: Side | undefined, geo: { w: number; h: number; portrait: boolean }) {
  const W = geo.w;
  const H = geo.h;
  // measured first, so long texts are placed by their real height
  const bh = bubble.offsetHeight || 190;
  const bw = bubble.offsetWidth || 420;
  const m = Math.min(20, W * 0.02);
  let side: Side = r ? (want ?? (r.y > H / 2 ? 'above' : 'below')) : 'center';
  let bx = (W - bw) / 2;
  let by = (H - bh) / 2;
  if (r && side !== 'center') {
    if (geo.portrait) {
      // The world is turned on a portrait phone: what was to the left (towards the organ)
      // is now below, and the cards run down the left edge, so their bubbles go beside them.
      if (r.x + r.w < W * 0.3 && (side === 'below' || side === 'above')) side = 'right';
      else if (side === 'left') side = 'below';
      else if (side === 'right') side = 'above';
    }
    const fits: Record<Exclude<Side, 'center'>, boolean> = {
      right: r.x + r.w + 30 + bw <= W - m,
      left: r.x - 30 - bw >= m,
      below: r.y + r.h + 24 + bh <= H - m,
      above: r.y - 24 - bh >= m,
    };
    // the first side with room, so the bubble doesn't cover the thing it points at
    if (!fits[side]) side = (['below', 'above', 'left', 'right'] as const).find((k) => fits[k]) ?? side;
    if (side === 'below' || side === 'above') {
      bx = r.x + r.w / 2 - bw / 2;
      by = side === 'below' ? r.y + r.h + 24 : r.y - 24 - bh;
    } else {
      bx = side === 'left' ? r.x - 30 - bw : r.x + r.w + 30;
      by = r.y + r.h / 2 - bh / 2;
    }
  }
  bubble.style.left = `${Math.max(m, Math.min(W - bw - m, bx))}px`;
  bubble.style.top = `${Math.max(m, Math.min(H - bh - m, by))}px`;
}

interface BannerButton {
  label: string;
  quiet?: boolean;
  click: () => void;
}

/** A slim strip of text shown while the game keeps running, with a ring that follows what it talks about. */
export class Banner {
  private el: HTMLElement | null = null;
  private ring: HTMLElement | null = null;
  private say: HTMLElement | null = null;
  private key = '';
  private html = '';

  constructor(
    private stage: HTMLElement,
    private hooks: Pick<TutHooks, 'rect' | 'geometry'>,
    private kind = '',
  ) {}

  show(key: string, html: string, spot: Spot, buttons: (BannerButton | null)[]) {
    if (!this.el || this.key !== key) {
      this.hide();
      this.key = key;
      this.say = h('div', { class: 'say' });
      this.el = h(
        'div',
        { class: `banner ${this.kind}` },
        this.say,
        buttons.map((b) => (b ? h('button', { class: b.quiet ? 'skip' : 'btn small', onclick: b.click }, b.label) : null)),
      );
      this.ring = h('div', { class: 'ring live' }, h('div', { class: 'dot' }), h('div', { class: 'press-here' }, `${pressVerb()} here`));
      this.stage.append(this.ring, this.el);
    }
    if (this.html !== html) {
      this.html = html;
      this.say!.innerHTML = html;
    }
    const geo = this.hooks.geometry();
    this.el.style.top = geo.bannerTop ? `${geo.top + 10}px` : '';
    this.el.classList.toggle('top', geo.bannerTop);
    this.stage.classList.toggle('strip-top', geo.bannerTop);
    const r = this.hooks.rect(spot);
    this.ring!.classList.toggle('click', spot?.k === 'card' || (spot?.k === 'world' && !!spot.click));
    this.ring!.classList.toggle('place', spot?.k === 'world' && !!spot.click);
    const st = this.ring!.style;
    st.display = r ? '' : 'none';
    if (r) {
      const pad = r.round ? 0 : 6;
      st.left = `${r.x - pad}px`;
      st.top = `${r.y - pad}px`;
      st.width = `${r.w + pad * 2}px`;
      st.height = `${r.h + pad * 2}px`;
      st.borderRadius = r.round ? '999px' : '16px';
    }
  }

  hide() {
    if (this.el) this.stage.classList.remove('strip-top');
    this.el?.remove();
    this.ring?.remove();
    this.el = this.ring = this.say = null;
    this.key = this.html = '';
  }
}

/** The coach's hint, drawn as a banner with the card to use lit up. */
export class CoachView {
  private banner: Banner;
  constructor(
    stage: HTMLElement,
    hooks: Pick<TutHooks, 'rect' | 'geometry'>,
    private onClose: () => void,
  ) {
    this.banner = new Banner(stage, hooks, 'coach');
  }

  update(a: Advice | null) {
    if (!a) return this.banner.hide();
    this.banner.show(a.key, a.text, a.spot, [{ label: '✕', quiet: true, click: this.onClose }]);
  }

  destroy() {
    this.banner.hide();
  }
}
