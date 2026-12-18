// Spotlight tutorial: darkens everything except the one thing to click.
import { h } from './dom';

export type TutWait = 'next' | 'signal' | 'spawn' | 'bdrop' | 'none';

export interface TutRect {
  x: number;
  y: number;
  w: number;
  h: number;
  round?: boolean;
}

export interface TutStep {
  text: string;
  /** Returns the area to spotlight, in stage coordinates. */
  target?: () => TutRect | null;
  wait: TutWait;
  /** Freeze the game while this step is shown. */
  pause?: boolean;
  /** Where to put the text bubble relative to the target. */
  side?: 'below' | 'above' | 'left' | 'right' | 'center';
  /** Show without darkening the screen. */
  soft?: boolean;
}

export class Tutorial {
  private el: HTMLElement;
  private i = -1;
  done = false;
  constructor(
    private stage: HTMLElement,
    private steps: TutStep[],
    private hooks: {
      setPaused: (p: boolean) => void;
      onFinish: () => void;
      /** The stage's size, and whether it is a portrait phone (cards down the left edge, organ at the bottom). */
      geometry?: () => { w: number; h: number; portrait: boolean };
    },
  ) {
    this.el = h('div', { class: 'tut' });
    stage.appendChild(this.el);
    this.next();
  }

  get current(): TutStep | null {
    return this.i >= 0 && this.i < this.steps.length ? this.steps[this.i] : null;
  }

  next() {
    this.i++;
    if (this.i >= this.steps.length) {
      this.finish();
      return;
    }
    this.render();
  }

  /** Called by the game when something happens that a step may be waiting for. */
  notify(kind: TutWait) {
    const s = this.current;
    if (s && s.wait === kind) this.next();
  }

  finish() {
    if (this.done) return;
    this.done = true;
    this.el.remove();
    this.hooks.setPaused(false);
    this.hooks.onFinish();
  }

  /** Re-position after layout changes (e.g. a card appeared). */
  refresh() {
    if (!this.done) this.render();
  }

  private render() {
    const s = this.steps[this.i];
    this.hooks.setPaused(s.pause !== false);
    this.el.innerHTML = '';
    const r = s.target ? s.target() : null;
    const geo = this.hooks.geometry?.() ?? { w: 1600, h: 900, portrait: false };
    const W = geo.w;
    const H = geo.h;
    if (!s.soft) {
      let hole = '';
      if (r) {
        const pad = 10;
        const x = r.x - pad;
        const y = r.y - pad;
        const w = r.w + pad * 2;
        const hh = r.h + pad * 2;
        if (r.round) {
          const cx = x + w / 2;
          const cy = y + hh / 2;
          const rr = Math.max(w, hh) / 2;
          hole = `M ${cx - rr} ${cy} a ${rr} ${rr} 0 1 0 ${rr * 2} 0 a ${rr} ${rr} 0 1 0 ${-rr * 2} 0 Z`;
        } else {
          const k = 16;
          hole = `M ${x + k} ${y} H ${x + w - k} Q ${x + w} ${y} ${x + w} ${y + k} V ${y + hh - k} Q ${x + w} ${y + hh} ${x + w - k} ${y + hh} H ${x + k} Q ${x} ${y + hh} ${x} ${y + hh - k} V ${y + k} Q ${x} ${y} ${x + k} ${y} Z`;
        }
        // blockers around the hole so only the highlighted thing can be clicked
        const bx = Math.max(0, x);
        const by = Math.max(0, y);
        const bw = Math.min(W, x + w) - bx;
        const bh = Math.min(H, y + hh) - by;
        const blocks = [
          [0, 0, W, by],
          [0, by + bh, W, H - by - bh],
          [0, by, bx, bh],
          [bx + bw, by, W - bx - bw, bh],
        ];
        for (const [l, t, ww, hh2] of blocks) {
          if (ww > 0 && hh2 > 0) this.el.appendChild(h('div', { class: 'blocker', style: `left:${l}px;top:${t}px;width:${ww}px;height:${hh2}px` }));
        }
        if (s.wait === 'next') {
          // nothing to click in the hole either
          this.el.appendChild(h('div', { class: 'blocker', style: `left:${bx}px;top:${by}px;width:${bw}px;height:${bh}px` }));
        }
        this.el.appendChild(
          h('div', {
            class: 'ring',
            style: `left:${x}px;top:${y}px;width:${r.round ? Math.max(w, hh) : w}px;height:${r.round ? Math.max(w, hh) : hh}px;${r.round ? '' : 'border-radius:16px;'}${r.round ? `margin-left:${(w - Math.max(w, hh)) / 2}px;margin-top:${(hh - Math.max(w, hh)) / 2}px` : ''}`,
          }),
        );
      } else {
        this.el.appendChild(h('div', { class: 'blocker', style: `left:0;top:0;width:${W}px;height:${H}px` }));
      }
      const svg = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}"><path fill-rule="evenodd" fill="rgba(2,5,14,0.74)" d="M0 0 H ${W} V ${H} H 0 Z ${hole}"/></svg>`;
      this.el.insertAdjacentHTML('afterbegin', svg);
    }
    // text bubble
    const bubble = h(
      'div',
      { class: 'bubble' },
      h('div', { class: 'step' }, `TUTORIAL ${this.i + 1} / ${this.steps.length}`),
      h('div', { html: s.text }),
      s.wait === 'next' ? h('button', { class: 'btn small', onclick: () => this.next() }, this.i === this.steps.length - 1 ? 'Let’s go!' : 'Next ›') : null,
      s.wait !== 'next' && s.soft ? h('button', { class: 'btn small ghost', style: 'margin-left:8px', onclick: () => this.next() }, 'Got it') : null,
    );
    // measure the bubble first, so long texts are placed (and kept on screen) by their real height
    bubble.style.visibility = 'hidden';
    this.el.appendChild(bubble);
    const bh = bubble.offsetHeight || 210;
    const bw = bubble.offsetWidth || 420;
    let bx = (W - bw) / 2;
    let by = 360;
    let side = s.side ?? (r ? (r.y > H / 2 ? 'above' : 'below') : 'center');
    if (r && geo.portrait) {
      // The world is turned on a portrait phone: what was to the left (towards the organ)
      // is now below, and the cards run down the left edge, so their bubbles go beside them.
      if (r.x + r.w < W * 0.3 && (side === 'below' || side === 'above')) side = 'right';
      else if (side === 'left') side = 'below';
      else if (side === 'right') side = 'above';
    }
    if (r && side === 'right' && r.x + r.w + 40 + bw > W - 10) side = r.y > H / 2 ? 'above' : 'below';
    if (r && side === 'left' && r.x - 40 - bw < 10) side = r.y > H / 2 ? 'above' : 'below';
    if (r && side === 'below' && r.y + r.h + 30 + bh > H - 20) side = 'above';
    else if (r && side === 'above' && r.y - 30 - bh < 20) side = 'below';
    if (r && side !== 'center') {
      if (side === 'below') {
        bx = r.x + r.w / 2 - bw / 2;
        by = r.y + r.h + 30;
      } else if (side === 'above') {
        bx = r.x + r.w / 2 - bw / 2;
        by = r.y - 30 - bh;
      } else if (side === 'left') {
        bx = r.x - 40 - bw;
        by = r.y + r.h / 2 - bh / 2;
      } else {
        bx = r.x + r.w + 40;
        by = r.y + r.h / 2 - bh / 2;
      }
    } else if (side === 'center') by = (H - bh) / 2;
    const m = Math.min(20, W * 0.02);
    bx = Math.max(m, Math.min(W - bw - m, bx));
    by = Math.max(m, Math.min(H - bh - m, by));
    bubble.style.left = bx + 'px';
    bubble.style.top = by + 'px';
    bubble.style.visibility = '';
  }
}
