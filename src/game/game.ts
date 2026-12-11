import type { App } from '../main';
import { DT, MAX_ANTIGEN, Sim, type Cell, type SimEvent, type SpawnBlock } from '../core/sim';
import type { CellType, GermType, LevelDef } from '../core/types';
import { CELLS, DIFFICULTIES, GERMS, GERM_TUNING } from '../data/content';
import { LEVEL_BY_ID, nextLevelId } from '../data/levels';
import { cellIcon, germIcon, organIcon } from '../render/art';
import type { ViewState } from '../render/renderer';
import { clear, h, img, modal, pips } from '../ui/dom';
import { openGuide, openSettings } from '../ui/screens';
import { Tutorial, type TutRect, type TutStep } from '../ui/tutorial';
import { audio } from './audio';

interface CardRefs {
  el: HTMLElement;
  cd: HTMLElement;
  cdText: HTMLElement;
  need: HTMLElement;
  cost: HTMLElement;
}

const BLOCK_TEXT: Record<Exclude<SpawnBlock, null>, string> = {
  locked: 'Not available in this level',
  recharging: 'Still recharging',
  atp: 'Not enough ATP',
  antigen: 'Needs an antigen first: send a dendritic cell to grab one',
  useless: 'Every antigen is already maxed',
  crowded: 'Too many cells on the field',
};

export class Game {
  app: App;
  level: LevelDef;
  sim: Sim;
  root: HTMLElement;
  view: ViewState = { selectedCell: 0, hoverCard: null, showRanges: false };
  private speed = 1;
  private userPaused = false;
  private modalPaused = true;
  private tutPaused = false;
  private acc = 0;
  private time = 0;
  private cards = new Map<CellType, CardRefs>();
  private atpVal!: HTMLElement;
  private atpRate!: HTMLElement;
  private organFill!: HTMLElement;
  private organPct!: HTMLElement;
  private toxinEl!: HTMLElement;
  private agWrap!: HTMLElement;
  private hint!: HTMLElement;
  private waveEl!: HTMLElement;
  private nextBtn!: HTMLButtonElement;
  private toasts!: HTMLElement;
  private pauseBtn!: HTMLButtonElement;
  private speedBtn!: HTMLButtonElement;
  private pausedLabel!: HTMLElement;
  private popup: HTMLElement | null = null;
  private popupCell = 0;
  private popupT = 0;
  /** What the popup's buttons currently show; it is only rebuilt when this changes. */
  private popupKey = '';
  private popupLive: { hp: HTMLElement; life: HTMLElement; dismiss: HTMLButtonElement; up: HTMLButtonElement | null } | null = null;
  private popupPos = { x: 0, y: 0 };
  private popupHover = false;
  private dropdown: HTMLElement | null = null;
  private dropOpts: { g: GermType; el: HTMLElement }[] = [];
  private tutorial: Tutorial | null = null;
  private forceTutorial: boolean;
  private ended = false;
  /** True once the player has pressed Start on the level intro. */
  private started = false;
  /** Seconds since the vessel was last free of germs, for the music's calm moments. */
  private calmT = 99;
  private lastAgKey = '';
  private keyHandler: (e: KeyboardEvent) => void;
  private seenTips = new Set<string>();

  constructor(app: App, levelId: string, forceTutorial = false) {
    this.app = app;
    this.level = LEVEL_BY_ID[levelId];
    this.forceTutorial = forceTutorial;
    this.sim = new Sim(this.level, {
      difficulty: app.save.settings.difficulty,
      seed: (Math.random() * 1e9) | 0,
      memory: app.save.memory,
    });
    this.view.showRanges = app.save.settings.showRanges;
    this.root = h('div', { class: 'game-ui' });
    app.screen.appendChild(this.root);
    this.buildHud();
    this.keyHandler = (e) => this.onKey(e);
    window.addEventListener('keydown', this.keyHandler);
    app.renderer.clearFx();
    this.showIntro();
  }

  destroy() {
    window.removeEventListener('keydown', this.keyHandler);
    this.root.remove();
    this.closeDropdown();
    this.closePopup();
  }

  get paused() {
    return this.userPaused || this.modalPaused || this.tutPaused || this.ended;
  }

  // ------------------------------------------------------------------ HUD

  private buildHud() {
    const lv = this.level;
    this.atpVal = h('div', { class: 'val' }, '0');
    this.atpRate = h('div', { class: 'rate' }, '');
    const cardsEl = h('div', { class: 'cards' });
    lv.roster.forEach((type, i) => {
      const def = CELLS[type];
      const cd = h('div', { class: 'cd', style: 'height:0' });
      const cdText = h('div', { class: 'cdtext' });
      const need = h('div', { class: 'need' });
      const cost = h('div', { class: 'cost' }, String(def.cost));
      const el = h(
        'div',
        {
          class: 'card' + (lv.newCells.includes(type) ? ' new' : ''),
          title: `${def.name}: ${def.short}`,
          onclick: (e: Event) => {
            e.stopPropagation();
            this.onCard(type);
          },
          onpointerenter: () => (this.view.hoverCard = type),
          onpointerleave: () => (this.view.hoverCard = null),
        },
        h('div', { class: 'key' }, String(i + 1)),
        img(cellIcon(type, 96)),
        cd,
        cdText,
        need,
        h('div', { class: 'name' }, def.name),
        cost,
      );
      el.dataset.type = type;
      this.cards.set(type, { el, cd, cdText, need, cost });
      cardsEl.appendChild(el);
    });
    this.organFill = h('div', { class: 'fill', style: 'width:100%' });
    this.organPct = h('span', null, '100%');
    this.toxinEl = h('span', { class: 'toxin-drain', title: 'Toxin bacteria in the blood poison the organ until antibodies neutralise them' }, '');
    this.pauseBtn = h('button', { class: 'icon-btn', title: 'Pause (Space)', onclick: () => this.togglePause() }, '❚❚') as HTMLButtonElement;
    this.speedBtn = h('button', { class: 'icon-btn', title: 'Speed (F)', onclick: () => this.toggleSpeed() }, '1×') as HTMLButtonElement;
    const top = h(
      'div',
      { class: 'hud-top' },
      h('div', { class: 'atp' }, h('div', { class: 'label' }, 'ATP ENERGY'), this.atpVal, this.atpRate),
      cardsEl,
      h(
        'div',
        { class: 'hud-right' },
        h(
          'div',
          { class: 'organ-bar' },
          h('div', { class: 'top-line' }, h('span', null, lv.organName), this.toxinEl, this.organPct),
          h('div', { class: 'bar' }, this.organFill),
        ),
        this.speedBtn,
        this.pauseBtn,
        h('button', { class: 'icon-btn', title: 'Menu (Esc)', onclick: () => this.openPauseMenu() }, '☰'),
      ),
    );
    this.agWrap = h('div', { class: 'antigens' });
    this.hint = h('div', { class: 'hint' }, '');
    this.waveEl = h('div', { class: 'wave' }, '');
    this.nextBtn = h('button', { class: 'btn small next-wave', onclick: () => this.callWave() }, '') as HTMLButtonElement;
    const bottom = h('div', { class: 'hud-bottom' }, this.agWrap, this.hint, this.waveEl, this.nextBtn);
    this.toasts = h('div', { class: 'toasts passthrough' });
    this.pausedLabel = h('div', { class: 'paused-label passthrough', style: 'display:none' }, 'PAUSED');
    this.root.append(top, bottom, this.toasts, this.pausedLabel);
    this.updateHud(true);
  }

  private hasAdaptive() {
    return this.level.roster.includes('bcell') || this.level.roster.includes('dendritic');
  }

  private updateHud(force = false) {
    const s = this.sim;
    this.atpVal.textContent = String(Math.floor(s.atp));
    this.atpRate.textContent = `+${+s.income.toFixed(1)} / sec`;
    for (const [type, c] of this.cards) {
      const def = CELLS[type];
      const block = s.canSpawn(type, null);
      const cd = s.cooldown[type] ?? 0;
      const max = s.cooldownMax[type] ?? 1;
      c.cd.style.height = cd > 0 ? `${Math.min(100, (cd / max) * 100)}%` : '0';
      c.cdText.textContent = cd > 0 ? `${Math.ceil(cd)}s` : '';
      c.el.classList.toggle('poor', s.atp < def.cost);
      const needAntigen = block === 'antigen';
      c.need.textContent = needAntigen ? 'Needs an antigen' : '';
      c.el.classList.toggle('blocked', needAntigen);
      // dendritic cells are hidden once they can't do anything
      c.el.style.display = type === 'dendritic' && block === 'useless' ? 'none' : '';
      c.el.classList.toggle('active', !!this.dropdown && type === 'bcell');
    }
    const f = Math.max(0, s.organHp / s.organMax);
    this.organFill.style.width = `${f * 100}%`;
    this.organPct.textContent = `${Math.ceil(f * 100)}%`;
    let toxic = 0;
    for (const g of s.germs) if (GERMS[g.type].toxin && g.neutralized <= 0) toxic++;
    const drain = (toxic * GERM_TUNING.toxin.organDrain * 100) / s.organMax;
    this.toxinEl.textContent = toxic ? `☣ toxins −${drain.toFixed(1)}%/s` : '';
    this.organFill.classList.toggle('poisoned', toxic > 0);
    // antigen chips
    if (this.hasAdaptive()) {
      const key = this.level.germs.map((g) => `${s.antigen[g]}${s.pending[g]}${s.star[g] ? 1 : 0}`).join(',');
      if (key !== this.lastAgKey || force) {
        this.lastAgKey = key;
        clear(this.agWrap);
        this.agWrap.appendChild(h('span', null, 'Antigens:'));
        for (const g of this.level.germs) {
          this.agWrap.appendChild(
            h(
              'span',
              { class: 'ag', title: `${GERMS[g].name}: antigen level ${s.antigen[g]} of ${MAX_ANTIGEN}${s.star[g] ? ', memory ★' : ''}` },
              img(germIcon(g, 48)),
              pips(s.antigen[g]),
              s.star[g] ? h('span', { class: 'star' }, '★') : null,
            ),
          );
        }
      }
    }
    const total = s.totalWaves();
    this.waveEl.textContent = s.waveIdx < 0 ? `First wave soon` : `Wave ${s.waveIdx + 1} / ${total}`;
    const cd = s.waveCountdown();
    if (cd !== null && s.state === 'playing') {
      this.nextBtn.style.display = '';
      const bonus = Math.floor(cd * 1.5);
      this.nextBtn.textContent = `${s.waveIdx < 0 ? 'Start' : 'Next wave'} in ${Math.ceil(cd)}s ▶${bonus > 0 ? ` +${bonus} ATP` : ''}`;
    } else this.nextBtn.style.display = 'none';
    // hint line
    let hint = 'Tap the vessel to place a chemokine signal, then a card to send a cell there · tap germs to focus · tap your cells to upgrade';
    if (s.focusId) {
      const g = s.germById.get(s.focusId);
      if (g)
        hint = `Focused: ${GERMS[g.type].name} (${Math.ceil(g.hp)} / ${Math.ceil(g.maxHp)} HP). Nearby cells attack it first${
          s.signal ? '' : ', and the next cell you send swims to it'
        }. Tap it again to clear.`;
    } else if (s.signal) hint = 'Signal placed. Now tap a card: the cell will swim to the signal.';
    this.hint.textContent = hint;
    this.pausedLabel.style.display = this.userPaused && !this.modalPaused && !this.ended ? '' : 'none';
    // keep the B cell menu's options current without rebuilding them
    for (const o of this.dropOpts) o.el.classList.toggle('disabled', !(s.antigen[o.g] >= 1 && !s.canSpawn('bcell', o.g)));
    // keep the popup fresh
    if (this.popup) {
      this.popupT -= 1;
      if (this.popupT <= 0) this.refreshPopup();
    }
  }

  // ------------------------------------------------------------------ main loop

  frame(dt: number) {
    if (!this.paused) {
      this.acc += Math.min(dt, 0.1) * this.speed;
      let steps = 0;
      while (this.acc >= DT && steps < 12) {
        this.sim.step();
        this.acc -= DT;
        steps++;
      }
      this.time += dt * this.speed;
    } else {
      this.time += dt * 0.25;
    }
    for (const e of this.sim.events) this.onEvent(e);
    this.sim.events.length = 0;
    this.view.selectedCell = this.popupCell;
    this.app.renderer.drawGame(this.sim, this.view, this.time, this.paused ? 0 : dt * this.speed);
    this.updateHud();
    this.updateMusic(dt);
  }

  /**
   * The level music stays light while the vessel is clear, brings in the beat while germs
   * are in, and goes all out on the final wave or when the organ is in danger.
   */
  private updateMusic(dt: number) {
    const s = this.sim;
    if (s.germs.length) this.calmT = 0;
    else if (!this.paused) this.calmT += dt;
    const finalWave = s.waveIdx >= s.totalWaves() - 1 && s.germs.length > 0;
    const danger = s.organHp / s.organMax < 0.35;
    audio.setIntensity(this.calmT > 2.5 ? 0 : finalWave || danger ? 2 : 1);
    audio.setMuffled(this.started && !this.ended && (this.userPaused || this.modalPaused));
  }

  private onEvent(e: SimEvent) {
    this.app.renderer.handle(e, this.sim);
    switch (e.k) {
      case 'wave': {
        const last = e.index === this.sim.totalWaves() - 1;
        this.toast(last ? 'A huge wave is coming!' : `Wave ${e.index + 1}`, last ? 'big' : '', 2.4);
        audio.play('wave');
        break;
      }
      case 'antigen':
        this.toast(`Antigen presented: ${GERMS[e.germ].name} (level ${e.level})`, 'good', 3.2);
        audio.play('antigen');
        this.tutorialAntigen();
        break;
      case 'memory':
        this.toast(`Memory B cells formed against ${GERMS[e.germ].name} ★ Your next B cells against it start as plasma cells and recharge faster.`, 'good', 5);
        audio.play('memory');
        break;
      case 'netosis':
        audio.play('netosis');
        this.tip('netosis', 'NETosis! A neutrophil burst open and threw out a sticky web of DNA that traps germs.');
        break;
      case 'histamine':
        audio.play('histamine');
        this.tip('histamine', 'Histamine released! Nearby germs slow down, and the first burst calls in two extra neutrophils. Each mast cell has three bursts.');
        break;
      case 'toxin':
        audio.play('toxin');
        break;
      case 'organHit':
        audio.play('organ');
        break;
      case 'germDeath':
        audio.play('kill');
        break;
      case 'pop':
        audio.play('pop');
        break;
      case 'engulf':
        audio.play('engulf');
        break;
      case 'spawn':
        if (!e.recruited) audio.play('spawn');
        break;
      case 'divide':
        this.tip('divide', 'A bacterium split in two! Catch bacteria early, before they multiply.');
        break;
      case 'slip':
        this.tip('slip', 'The germ slid off! Capsules make bacteria hard to grab until antibodies coat them.');
        break;
      case 'upgrade':
        audio.play('upgrade');
        break;
      case 'win':
        this.finish(true);
        break;
      case 'lose':
        this.finish(false);
        break;
    }
  }

  private tip(key: string, text: string) {
    if (this.seenTips.has(key) || this.app.save.tutorialDone['tip-' + key]) return;
    this.seenTips.add(key);
    this.app.save.tutorialDone['tip-' + key] = true;
    this.app.persist();
    this.toast(text, 'good', 4.5);
  }

  toast(text: string, kind = '', life = 2.6) {
    const t = h('div', { class: 'toast ' + kind, style: `--life:${life}s` }, text);
    this.toasts.appendChild(t);
    setTimeout(() => t.remove(), (life + 0.6) * 1000);
    while (this.toasts.children.length > 3) this.toasts.firstChild!.remove();
  }

  // ------------------------------------------------------------------ input

  pointerDown(wx: number, wy: number) {
    if (this.ended || this.modalPaused) return;
    audio.unlock();
    const tutStep = this.tutorial && !this.tutorial.done ? this.tutorial.current : null;
    const pick = this.sim.pickAt(wx, wy);
    if (tutStep && tutStep.wait === 'signal') {
      if (this.sim.setSignal(wx, wy)) {
        this.closePopup();
        this.tutorial!.notify('signal');
      }
      return;
    }
    if (!pick) {
      this.closePopup();
      this.closeDropdown();
      return;
    }
    if (pick.kind === 'germ') {
      this.closeDropdown();
      this.sim.focus(pick.id);
      audio.play('click');
      return;
    }
    if (pick.kind === 'cell') {
      this.closeDropdown();
      this.openPopup(pick.id);
      audio.play('click');
      return;
    }
    // a tap on the vessel places the signal; an open B cell menu stays open for the choice
    this.closePopup();
    if (this.sim.setSignal(wx, wy)) audio.play('click');
  }

  hover(wx: number, wy: number): string {
    const p = this.sim.pickAt(wx, wy);
    return p ? 'pointer' : 'default';
  }

  private onCard(type: CellType) {
    if (this.ended || this.modalPaused) return;
    audio.unlock();
    const tutStep = this.tutorial && !this.tutorial.done ? this.tutorial.current : null;
    if (type === 'bcell') {
      if (this.dropdown) {
        this.closeDropdown();
        return;
      }
      const block = this.sim.canSpawn('bcell', null);
      if (block) {
        this.toast(BLOCK_TEXT[block], '', 2.2);
        audio.play('error');
        return;
      }
      this.openDropdown();
      if (tutStep) this.tutorial!.notify('bdrop');
      return;
    }
    this.closeDropdown();
    const block = this.sim.canSpawn(type);
    if (block) {
      this.toast(BLOCK_TEXT[block], '', 2.2);
      audio.play('error');
      return;
    }
    const hadSignal = !!this.sim.signal || !!this.sim.focusId;
    const c = this.sim.spawn(type);
    if (c) {
      this.cards.get(type)?.el.classList.remove('new');
      if (type === 'dendritic' && c.antigen) this.toast(`Dendritic cell sent to sample ${GERMS[c.antigen].name}${hadSignal ? '' : ' (tap near a germ first to choose)'}`, '', 2.4);
      if (tutStep) this.tutorial!.notify('spawn');
    }
  }

  private openDropdown() {
    const card = this.cards.get('bcell')!.el;
    const s = this.sim;
    const dd = h(
      'div',
      { class: 'dropdown' },
      h('div', { class: 'title' }, 'ANTIBODIES TARGET WHICH GERM?'),
      h('div', { class: 'sub', style: 'margin:-2px 4px 8px' }, 'It swims to your signal. Tap the vessel to move it.'),
    );
    this.dropOpts = [];
    for (const g of this.level.germs) {
      const has = s.antigen[g] >= 1;
      const block = s.canSpawn('bcell', g);
      const memory = s.star[g];
      const opt = h(
          'div',
          {
            class: 'opt' + (has && !block ? '' : ' disabled'),
            onclick: (e: Event) => {
              e.stopPropagation();
              // check again now: an antigen or enough ATP may have arrived since the menu opened
              const hasNow = s.antigen[g] >= 1;
              const blockNow = s.canSpawn('bcell', g);
              if (!hasNow || blockNow) {
                audio.play('error');
                if (!hasNow) this.toast(`No antigen for ${GERMS[g].name} yet. Send a dendritic cell to sample one.`, '', 2.6);
                else if (blockNow === 'atp') this.toast(`Not enough ATP: a B cell costs ${CELLS.bcell.cost}.`, '', 2);
                return;
              }
              if (s.spawn('bcell', g)) this.cards.get('bcell')?.el.classList.remove('new');
              this.closeDropdown();
            },
          },
          img(germIcon(g, 64)),
          h(
            'div',
            { class: 'grow' },
            h('div', null, GERMS[g].name, memory ? h('span', { class: 'star' }, ' ★') : null),
            h('div', { class: 'sub' }, has ? (memory ? 'Memory: starts as a plasma cell, recharges faster' : 'Antigen level ') : 'Needs an antigen', has && !memory ? pips(s.antigen[g]) : null),
          ),
        );
      dd.appendChild(opt);
      this.dropOpts.push({ g, el: opt });
    }
    const r = card.getBoundingClientRect();
    const st = this.app.stageRect();
    dd.style.left = `${(r.left - st.left) / st.scale - 100}px`;
    dd.style.top = `${(r.bottom - st.top) / st.scale + 8}px`;
    this.root.appendChild(dd);
    this.dropdown = dd;
  }

  private closeDropdown() {
    this.dropdown?.remove();
    this.dropdown = null;
    this.dropOpts = [];
  }

  private openPopup(id: number) {
    this.closePopup();
    const c = this.sim.cellById.get(id);
    if (!c || c.dead) return;
    this.popupCell = id;
    this.popup = h('div', { class: 'cell-pop' });
    // The popup holds still so its buttons are easy to hit. It glides after its cell only
    // when the cell has wandered well away, and never while the pointer is on it.
    this.popupHover = false;
    this.popup.addEventListener('pointerenter', () => (this.popupHover = true));
    this.popup.addEventListener('pointerleave', () => (this.popupHover = false));
    this.placePopup(c, true);
    this.root.appendChild(this.popup);
    this.refreshPopup();
  }

  private placePopup(c: Cell, force = false) {
    if (!this.popup) return;
    // Cells mostly swim right, towards the germs, so the popup sits on the cell's left
    // where it covers less of the fight (on the right only when there is no room).
    const W = 250;
    let x = c.x - c.r - 26 - W;
    if (x < 12) x = c.x + c.r + 26;
    x = Math.min(1600 - W - 12, x);
    const y = Math.max(124, Math.min(900 - 260, c.y - 70));
    if (!force && (this.popupHover || Math.hypot(x - this.popupPos.x, y - this.popupPos.y) < 170)) return;
    this.popupPos = { x, y };
    this.popup.style.left = `${x}px`;
    this.popup.style.top = `${y}px`;
  }

  private closePopup() {
    this.popup?.remove();
    this.popup = null;
    this.popupCell = 0;
    this.popupKey = '';
    this.popupLive = null;
  }

  /**
   * Keeps the popup current. Its buttons are only rebuilt when what they offer changes
   * (after an upgrade, say); HP, time left, the refund and whether the upgrade is
   * affordable are updated in place, so a button is never replaced mid-click.
   */
  private refreshPopup() {
    if (!this.popup) return;
    this.popupT = 6;
    const c = this.sim.cellById.get(this.popupCell);
    if (!c || c.dead) {
      this.closePopup();
      return;
    }
    const def = CELLS[c.type];
    const ups = def.upgrades;
    const nextUp = c.level - 1 < ups.length ? ups[c.level - 1] : null;
    const cost = this.sim.upgradeCost(c);
    const dcBusy = c.type === 'dendritic' && c.state !== 'go';
    const key = `${c.level}|${cost ?? '-'}|${dcBusy ? 1 : 0}|${c.antigen ?? ''}|${c.memory ? 1 : 0}`;
    if (key !== this.popupKey || !this.popupLive) {
      this.popupKey = key;
      clear(this.popup);
      const title = c.level > 1 && ups[c.level - 2] ? ups[c.level - 2].label : def.name;
      const hp = h('span');
      const life = h('span');
      this.popup.append(
        h('div', { class: 't', style: `color:${def.color}` }, title, c.level > 1 ? h('span', { class: 'star' }, ' ' + '★'.repeat(c.level - 1)) : null),
        h('div', { class: 's' }, def.short),
        h('div', { class: 'bars' }, hp, h('span', null, '·'), life),
      );
      if (c.type === 'bcell' && c.antigen) this.popup.append(h('div', { class: 'eff' }, `Antibodies against ${GERMS[c.antigen].name}${c.memory ? ' (memory response)' : ''}`));
      let up: HTMLButtonElement | null = null;
      if (!ups.length) {
        this.popup.append(h('div', { class: 'eff', style: 'color:#ffb1c4' }, `${def.name}s cannot be upgraded.`));
      } else if (nextUp && cost !== null && dcBusy) {
        this.popup.append(h('div', { class: 'eff', style: 'color:#ffb1c4' }, 'A dendritic cell can only be upgraded before it picks up an antigen.'));
      } else if (nextUp && cost !== null) {
        up = h(
          'button',
          {
            class: 'btn',
            onclick: (e: Event) => {
              e.stopPropagation();
              if (this.sim.upgrade(c.id)) {
                this.refreshPopup();
              } else {
                audio.play('error');
                if (this.sim.atp < cost) this.toast(`Not enough ATP: the upgrade costs ${cost}.`, '', 2);
              }
            },
          },
          `Upgrade · ${cost} ATP`,
        );
        this.popup.append(up, h('div', { class: 'eff' }, `${nextUp.label}: ${nextUp.effect}`));
      } else {
        this.popup.append(h('div', { class: 'eff', style: 'color:#ffd34d' }, 'Fully upgraded'));
      }
      const dismiss = h('button', {
        class: 'btn ghost',
        onclick: (e: Event) => {
          e.stopPropagation();
          this.sim.dismiss(c.id);
          this.closePopup();
        },
      });
      this.popup.append(dismiss);
      this.popupLive = { hp, life, dismiss, up };
    }
    this.placePopup(c);
    const live = this.popupLive!;
    const text = (el: HTMLElement, t: string) => {
      if (el.textContent !== t) el.textContent = t;
    };
    text(live.hp, `HP ${Math.ceil(c.hp)} / ${Math.ceil(c.maxHp)}`);
    text(live.life, `${Math.max(0, Math.ceil(c.life - c.age))}s left`);
    text(live.dismiss, `Dismiss · +${this.sim.refund(c)} ATP`);
    if (live.up && cost !== null) live.up.classList.toggle('poor', this.sim.atp < cost);
  }

  private onKey(e: KeyboardEvent) {
    if (this.ended) return;
    if (e.key === ' ') {
      e.preventDefault();
      this.togglePause();
    } else if (e.key === 'f' || e.key === 'F') this.toggleSpeed();
    else if (e.key === 'Escape') {
      if (this.dropdown) this.closeDropdown();
      else if (this.popup) this.closePopup();
      else if (!this.modalPaused) this.openPauseMenu();
    } else if (/^[1-9]$/.test(e.key)) {
      const type = this.level.roster[+e.key - 1];
      if (type) this.onCard(type);
    }
  }

  private togglePause() {
    if (this.modalPaused || this.ended) return;
    this.userPaused = !this.userPaused;
    this.pauseBtn.textContent = this.userPaused ? '▶' : '❚❚';
  }

  private toggleSpeed() {
    this.speed = this.speed === 1 ? 2 : 1;
    this.speedBtn.textContent = this.speed + '×';
  }

  private callWave() {
    const bonus = this.sim.callNextWave();
    if (bonus > 0) audio.play('upgrade');
  }

  // ------------------------------------------------------------------ modals

  private showIntro() {
    this.modalPaused = true;
    const lv = this.level;
    const diff = DIFFICULTIES[this.app.save.settings.difficulty];
    const carried = this.sim.carried;
    const body = h(
      'div',
      { class: 'panel modal intro' },
      h(
        'div',
        { class: 'head' },
        img(organIcon(lv.organ, 160)),
        h(
          'div',
          null,
          h('div', { class: 'lvl' }, `WORLD ${lv.world} · LEVEL ${lv.num}`),
          h('h2', { style: 'margin:2px 0 6px' }, lv.name),
          h('div', { style: `color:${diff.color};font-weight:700` }, `${lv.organName} · ${diff.name}`),
        ),
      ),
      h('p', null, lv.intro),
      h(
        'div',
        { class: 'facts' },
        h('div', null, h('h3', null, 'Germs incoming'), h('div', { class: 'chip-list' }, lv.germs.map((g) => h('span', { class: 'chip' }, img(germIcon(g, 64)), GERMS[g].name)))),
        h('div', null, h('h3', null, 'Your cells'), h('div', { class: 'chip-list' }, lv.roster.map((c) => h('span', { class: 'chip' }, img(cellIcon(c, 64)), CELLS[c].name)))),
      ),
      lv.newCells.length
        ? h(
            'div',
            null,
            h('h3', null, lv.newCells.length > 1 ? 'New cells' : 'New cell'),
            lv.newCells.map((c) => h('div', { class: 'newcell' }, img(cellIcon(c, 96)), h('div', null, h('b', { style: `color:${CELLS[c].color}` }, CELLS[c].name), h('div', null, CELLS[c].short)))),
          )
        : null,
      carried.length
        ? h(
            'p',
            { style: 'color:#d9c8ff' },
            `★ Immune memory from earlier levels: ${carried.map((g) => GERMS[g].name).join(', ')}. ${
              diff.fullMemory ? 'Dendritic cells raise those antigens two levels per trip, and B cells against them start as plasma cells and recharge faster.' : 'But a cytokine storm overwhelms immune memory, so it has no effect in this level.'
            }`,
          )
        : null,
      h(
        'div',
        { class: 'row', style: 'margin-top:22px' },
        h('button', { class: 'btn small ghost', onclick: () => this.app.showMap() }, '‹ World map'),
        h('button', { class: 'btn small ghost', onclick: () => openGuide(this.app) }, 'Cell guide'),
        h('div', { class: 'spacer' }),
        h(
          'button',
          {
            class: 'btn',
            style: 'font-size:24px;padding:14px 44px',
            onclick: () => {
              audio.unlock();
              audio.setTrack('level');
              this.started = true;
              back.remove();
              this.modalPaused = false;
              this.startTutorial();
            },
          },
          'Start ▶',
        ),
      ),
    );
    const back = modal(this.root, body);
  }

  private openPauseMenu() {
    if (this.modalPaused || this.ended) return;
    this.modalPaused = true;
    this.closeDropdown();
    const resume = () => {
      back.remove();
      this.modalPaused = false;
    };
    const body = h(
      'div',
      { class: 'panel modal', style: 'width:520px;text-align:center' },
      h('h2', null, 'Paused'),
      h(
        'div',
        { style: 'display:flex;flex-direction:column;gap:12px;align-items:stretch' },
        h('button', { class: 'btn', onclick: resume }, 'Resume'),
        h('button', { class: 'btn', onclick: () => this.app.startLevel(this.level.id) }, 'Restart level'),
        h('button', { class: 'btn', onclick: () => openGuide(this.app) }, 'Cell guide'),
        h('button', { class: 'btn', onclick: () => openSettings(this.app, () => (this.view.showRanges = this.app.save.settings.showRanges)) }, 'Settings'),
        h('button', { class: 'btn ghost', onclick: () => this.app.showMap() }, 'Quit to world map'),
      ),
    );
    const back = modal(this.root, body, resume);
  }

  private finish(won: boolean) {
    if (this.ended) return;
    this.ended = true;
    this.closeDropdown();
    this.closePopup();
    this.tutorial?.finish();
    audio.play(won ? 'win' : 'lose');
    audio.setMuffled(false);
    audio.setTrack('menu');
    const s = this.sim;
    const lv = this.level;
    let stars = 0;
    let newMemory: GermType[] = [];
    if (won) {
      stars = s.stars();
      const prev = this.app.save.stars[lv.id] ?? 0;
      this.app.save.stars[lv.id] = Math.max(prev, stars);
      const mem = new Set(this.app.save.memory);
      for (const g of s.memoryTypes()) {
        if (!mem.has(g)) newMemory.push(g);
        mem.add(g);
      }
      this.app.save.memory = [...mem];
      this.app.persist();
    }
    const next = nextLevelId(lv.id);
    const pct = Math.round((s.organHp / s.organMax) * 100);
    const mins = Math.floor(s.t / 60);
    const secs = Math.floor(s.t % 60);
    const body = h(
      'div',
      { class: 'panel modal results' },
      h('h2', { style: `color:${won ? '#8ff0ff' : '#ff8fa8'}` }, won ? 'Infection cleared!' : `The ${lv.organName.toLowerCase()} was overwhelmed`),
      won
        ? h('div', { class: 'big-stars' }, [0, 1, 2].map((k) => h('span', { style: k < stars ? 'color:#ffd34d;text-shadow:0 0 18px rgba(255,211,77,.7)' : 'color:#26325a' }, '★')))
        : h('p', null, loseTip(lv, s)),
      h(
        'div',
        { class: 'stats' },
        h('div', null, h('b', null, `${pct}%`), `${lv.organName} health`),
        h('div', null, h('b', null, String(s.stats.kills)), 'Germs destroyed'),
        h('div', null, h('b', null, String(s.stats.cellsSent)), 'Cells sent'),
        h('div', null, h('b', null, `${mins}:${String(secs).padStart(2, '0')}`), 'Time'),
      ),
      newMemory.length
        ? h('p', { style: 'color:#d9c8ff' }, `★ New immune memory: ${newMemory.map((g) => GERMS[g].name).join(', ')}. In future levels, dendritic cells raise this antigen faster and B cells against it respond faster.`)
        : null,
      h('div', { class: 'fact' }, h('b', null, 'Did you know? '), lv.fact),
      h(
        'div',
        { class: 'buttons' },
        h('button', { class: 'btn ghost', onclick: () => this.app.showMap() }, 'World map'),
        h('button', { class: 'btn', onclick: () => this.app.startLevel(lv.id) }, won ? 'Replay' : 'Try again'),
        won && next ? h('button', { class: 'btn', style: 'border-color:#8ff0ff', onclick: () => this.app.startLevel(next) }, 'Next level ›') : null,
      ),
    );
    setTimeout(() => modal(this.root, body), won ? 900 : 1300);
  }

  // ------------------------------------------------------------------ tutorial

  private cardRect(type: CellType): TutRect | null {
    const card = this.cards.get(type)?.el;
    if (!card) return null;
    const r = card.getBoundingClientRect();
    const st = this.app.stageRect();
    return { x: (r.left - st.left) / st.scale, y: (r.top - st.top) / st.scale, w: r.width / st.scale, h: r.height / st.scale };
  }

  private elRect(sel: string): TutRect | null {
    const el = this.root.querySelector(sel);
    if (!el) return null;
    const r = el.getBoundingClientRect();
    const st = this.app.stageRect();
    return { x: (r.left - st.left) / st.scale, y: (r.top - st.top) / st.scale, w: r.width / st.scale, h: r.height / st.scale };
  }

  private tutorialSteps(): TutStep[] {
    const lv = this.level;
    const v = this.sim.vessel;
    const main = v.paths[0];
    const mid = { x: 0, y: 0 };
    v.point(0, main.endS * 0.45, 0, mid);
    switch (lv.id) {
      case '1-1':
        return [
          {
            text: 'Germs are invading! <b>Bacteria</b> drift in from the <b>right</b> and try to reach the <b>heart</b> on the left.',
            target: () => ({ x: 1250, y: 280, w: 340, h: 420 }),
            wait: 'next',
            side: 'left',
          },
          {
            text: 'Keep the heart healthy. Each germ that reaches it does damage. If this bar empties, you lose.',
            target: () => this.elRect('.organ-bar'),
            wait: 'next',
            side: 'below',
          },
          {
            text: 'This is your <b>ATP</b>, the energy your cells run on. It refills over time. Every cell costs ATP.',
            target: () => this.elRect('.atp'),
            wait: 'next',
            side: 'below',
          },
          {
            text: 'Tap inside the blood vessel to place a <b>chemokine signal</b>. Chemokines are chemical trails that guide immune cells to an infection.',
            target: () => ({ x: mid.x - 70, y: mid.y - 70, w: 140, h: 140, round: true }),
            wait: 'signal',
            side: 'above',
          },
          {
            text: 'Now tap the <b>Neutrophil</b> card. A neutrophil will swim to your signal. (The signal resets after each cell, so it is always tap, then send.)',
            target: () => this.cardRect('neutrophil'),
            wait: 'spawn',
            side: 'below',
          },
          {
            text: 'Neutrophils hunt germs around the signal and swallow them whole. They only live a short time, so keep sending more as the waves arrive. Tip: tap a germ to make nearby cells focus on it.',
            wait: 'next',
            side: 'center',
          },
        ];
      case '1-2':
        return [
          {
            text: 'New cell: the <b>Macrophage</b>. Slower and pricier than a neutrophil, but tough, long-lived, and it can hold two germs at once. Tap any of your cells on the field to upgrade it.',
            target: () => this.cardRect('macrophage'),
            wait: 'next',
            side: 'below',
          },
        ];
      case '1-3':
        return [
          {
            text: 'New cell: the <b>Mast cell</b>. Send it where germs will crowd. It holds three histamine bursts that slow every germ nearby, and the first one calls in two free neutrophils. It stays where you send it.',
            target: () => this.cardRect('mast'),
            wait: 'next',
            side: 'below',
          },
        ];
      case '1-4':
        return [
          {
            text: 'These <b>encapsulated bacteria</b> wear a slippery sugar capsule that phagocytes slide off. You need <b>antibodies</b>. First tap near one, then send a <b>Dendritic cell</b> to grab a piece of it (an antigen).',
            target: () => this.cardRect('dendritic'),
            wait: 'next',
            side: 'below',
          },
        ];
      case '1-5':
        return [
          {
            text: 'New cell: the <b>Helper T cell</b>. Place it near B cells and phagocytes: everything inside its glow fights harder. Watch out: <b>toxin bacteria</b> poison the intestines from afar until antibodies neutralise them.',
            target: () => this.cardRect('helperT'),
            wait: 'next',
            side: 'below',
          },
        ];
      case '1-6':
        return [
          {
            text: 'Meningitis! Germs now pour in from <b>two branches</b> at once. Split your defences, and remember your antibodies.',
            target: () => ({ x: 1180, y: 140, w: 420, h: 720 }),
            wait: 'next',
            side: 'left',
          },
        ];
    }
    return [];
  }

  private startTutorial() {
    const id = this.level.id;
    if (!this.forceTutorial && this.app.save.tutorialDone[id]) return;
    const steps = this.tutorialSteps();
    if (!steps.length) return;
    this.tutorial = new Tutorial(this.root, steps, {
      setPaused: (p) => (this.tutPaused = p),
      onFinish: () => {
        this.app.save.tutorialDone[id] = true;
        this.app.persist();
      },
    });
  }

  /** Level 1-4: once the first antigen arrives, show how to send a B cell. */
  private tutorialAntigen() {
    if (this.level.id !== '1-4' || this.app.save.tutorialDone['1-4-b']) return;
    this.app.save.tutorialDone['1-4-b'] = true;
    this.app.persist();
    this.tutorial = new Tutorial(
      this.root,
      [
        {
          text: 'Antigen presented! <b>B cells</b> can now make antibodies against that germ. Tap the B cell card and choose which germ its antibodies should target.',
          target: () => this.cardRect('bcell'),
          wait: 'bdrop',
          side: 'below',
        },
      ],
      { setPaused: (p) => (this.tutPaused = p), onFinish: () => {} },
    );
  }
}

function loseTip(lv: LevelDef, s: Sim): string {
  if (lv.germs.includes('toxin') && s.level.roster.includes('bcell')) return 'Tip: toxin bacteria hurt the organ from a distance. Get a dendritic cell to them early, then B cells to neutralise the toxin.';
  if (lv.germs.includes('encapsulated')) return 'Tip: phagocytes slide off capsules. Send a dendritic cell first, then B cells to coat the capsules in antibodies.';
  if (lv.roster.includes('mast')) return 'Tip: place a mast cell where germs bunch up, a little ahead of your neutrophils.';
  if (lv.roster.includes('macrophage')) return 'Tip: macrophages live much longer than neutrophils. Mix both, and upgrade a macrophage when you have spare ATP.';
  return 'Tip: send neutrophils early, before bacteria get the chance to divide, and place your signal just ahead of the germs.';
}

export type { Cell };
