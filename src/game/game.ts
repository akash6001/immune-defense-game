import type { App } from '../main';
import { DT, MAX_ANTIGEN, Sim, tiredStage, type Cell, type SimEvent, type SpawnBlock } from '../core/sim';
import type { CellType, GermType, LevelDef } from '../core/types';
import { CELLS, DIFFICULTIES, EXHAUSTION, GERMS, GERM_TUNING, INFLAM } from '../data/content';
import { LEVEL_BY_ID, nextLevelId } from '../data/levels';
import { cellIcon, germIcon, organIcon } from '../render/art';
import type { ViewState } from '../render/base';
import { clear, h, img, modal, pips } from '../ui/dom';
import { openGuide, openSettings } from '../ui/screens';
import { fullscreenLabel, offerFullscreen, toggleFullscreen } from '../ui/fullscreen';
import { Coach, Lesson, lessonSteps, lossReason, type Spot } from '../ui/lessons';
import { CoachView, pressVerb, TutorialView, type TutHooks, type TutRect } from '../ui/tutorial';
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

function blockText(type: CellType, block: Exclude<SpawnBlock, null>): string {
  if (block === 'antigen' && type === 'killerT') return 'Needs an antigen first: a dendritic cell must show killer T cells the virus or tumour';
  return BLOCK_TEXT[block];
}

/** Shorter card labels when the roster is long and the cards shrink. */
const CARD_NAME: Partial<Record<CellType, string>> = {
  dendritic: 'Dendritic',
  helperT: 'Helper T',
  killerT: 'Killer T',
  treg: 'Treg',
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
  private acc = 0;
  private time = 0;
  private cards = new Map<CellType, CardRefs>();
  private atpVal!: HTMLElement;
  private atpRate!: HTMLElement;
  private organFill!: HTMLElement;
  private organPct!: HTMLElement;
  private toxinEl!: HTMLElement;
  private inflamFill: HTMLElement | null = null;
  private inflamVal: HTMLElement | null = null;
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
  private popupLive: { hp: HTMLElement; life: HTMLElement; dismiss: HTMLButtonElement | null; up: HTMLButtonElement | null } | null = null;
  private popupPos = { x: 0, y: 0 };
  private popupHover = false;
  private dropdown: HTMLElement | null = null;
  private dropOpts: { g: GermType; el: HTMLElement }[] = [];
  private lesson: Lesson | null = null;
  private lessonView: TutorialView | null = null;
  /** Speaks up when a player who hasn't beaten this level yet stops sending cells. */
  private coach: Coach | null = null;
  private coachView: CoachView | null = null;
  /** Cells sent this level, by type. */
  private sent: Partial<Record<CellType, number>> = {};
  private forceTutorial: boolean;
  private ended = false;
  /** True once the player has pressed Start on the level intro. */
  private started = false;
  /** Seconds since the vessel was last free of germs, for the music's calm moments. */
  private calmT = 99;
  private lastAgKey = '';
  private keyHandler: (e: KeyboardEvent) => void;
  private seenTips = new Set<string>();
  /** Touch: a card held down for a moment shows its name and description instead of sending a cell. */
  private pressTimer = 0;
  private longPressed: CellType | null = null;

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
    this.lessonView?.destroy();
    this.coachView?.destroy();
  }

  private cancelLongPress() {
    if (this.pressTimer) window.clearTimeout(this.pressTimer);
    this.pressTimer = 0;
  }

  /** The screen changed shape (a phone turned, say): menus pinned to old positions close, the tutorial re-aims. */
  onLayout() {
    this.closePopup();
    this.closeDropdown();
    this.restoreLessonMenus();
    this.lessonView?.refresh();
  }

  get paused() {
    return this.userPaused || this.modalPaused || !!this.lesson?.blocking || this.ended || this.app.turnPhone;
  }

  // ------------------------------------------------------------------ HUD

  private buildHud() {
    const lv = this.level;
    this.atpVal = h('div', { class: 'val' }, '0');
    this.atpRate = h('div', { class: 'rate' }, '');
    const compact = lv.roster.length > 7;
    const cardsEl = h('div', { class: 'cards' + (compact ? ' compact' : ''), style: `--ncards:${lv.roster.length}` });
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
            // a long press only shows what the card is; it doesn't send a cell
            if (this.longPressed === type) {
              this.longPressed = null;
              return;
            }
            this.onCard(type);
          },
          onpointerenter: () => (this.view.hoverCard = type),
          onpointerleave: () => {
            this.view.hoverCard = null;
            this.cancelLongPress();
          },
          onpointerdown: (e: PointerEvent) => {
            if (e.pointerType === 'mouse') return;
            this.cancelLongPress();
            this.longPressed = null;
            this.pressTimer = window.setTimeout(() => {
              this.longPressed = type;
              this.toast(`${def.name} · ${def.cost} ATP: ${def.short}`, 'info', 4);
            }, 450);
          },
          onpointerup: () => this.cancelLongPress(),
          onpointercancel: () => this.cancelLongPress(),
          oncontextmenu: (e: Event) => e.preventDefault(),
        },
        h('div', { class: 'key' }, String((i + 1) % 10)),
        img(cellIcon(type, 96)),
        cd,
        cdText,
        need,
        h('div', { class: 'name' }, compact || type === 'treg' ? (CARD_NAME[type] ?? def.name) : def.name),
        cost,
      );
      el.dataset.type = type;
      this.cards.set(type, { el, cd, cdText, need, cost });
      cardsEl.appendChild(el);
    });
    this.organFill = h('div', { class: 'fill', style: 'width:100%' });
    this.organPct = h('span', null, '100%');
    this.toxinEl = h('span', { class: 'toxin-drain', title: 'Toxins, mould and inflammation hurt the organ from a distance' }, '');
    let inflamBar: HTMLElement | null = null;
    if (lv.inflammation) {
      this.inflamFill = h('div', { class: 'fill' });
      this.inflamVal = h('span', null, '0');
      inflamBar = h(
        'div',
        { class: 'organ-bar inflam-bar', title: `Inflammation. Above ${INFLAM.threshold} it damages the organ. Regulatory T cells bring it down.` },
        h('div', { class: 'top-line' }, h('span', null, 'Inflammation'), this.inflamVal),
        h('div', { class: 'bar' }, this.inflamFill, h('div', { class: 'mark', style: `left:${INFLAM.threshold}%` })),
      );
    }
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
          { class: 'bars-col' },
          h(
            'div',
            { class: 'organ-bar' },
            h('div', { class: 'top-line' }, h('span', null, lv.organName), this.toxinEl, this.organPct),
            h('div', { class: 'bar' }, this.organFill),
          ),
          inflamBar,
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
    // things that hurt the organ from a distance: toxins, mould and inflammation
    let toxic = 0;
    let mould = 0;
    for (const g of s.germs) {
      if (GERMS[g.type].toxin && g.neutralized <= 0) toxic++;
      else if (g.type === 'hyphae') mould++;
    }
    const over = s.inflamOn ? Math.max(0, s.inflam - INFLAM.threshold) * INFLAM.damage : 0;
    const drain = ((toxic * GERM_TUNING.toxin.organDrain + mould * GERM_TUNING.hyphae.organDrain + over) * 100) / s.organMax;
    const what = [toxic ? 'toxins' : '', mould ? 'mould' : '', over > 0 ? 'inflamed' : ''].filter(Boolean).join(', ');
    this.toxinEl.textContent = drain > 0 ? `${toxic || mould ? '☣ ' : ''}${what} −${drain.toFixed(1)}%/s` : '';
    // inflammation on its own shows in the inflammation meter's orange, not the toxin green
    this.toxinEl.classList.toggle('inflamed', over > 0 && !toxic && !mould);
    this.organFill.classList.toggle('poisoned', drain > 0);
    if (this.inflamFill && this.inflamVal) {
      const v = Math.round(s.inflam);
      this.inflamFill.style.width = `${s.inflam}%`;
      this.inflamFill.classList.toggle('hot', s.inflam > INFLAM.threshold);
      this.inflamVal.textContent = s.inflam > INFLAM.threshold ? `${v} · hurting the ${this.level.organName.toLowerCase()}!` : String(v);
    }
    // antigen chips
    if (this.hasAdaptive()) {
      const key = s.antigens.map((g) => `${s.antigen[g]}${s.pending[g]}${s.star[g] ? 1 : 0}`).join(',');
      if (key !== this.lastAgKey || force) {
        this.lastAgKey = key;
        clear(this.agWrap);
        if (s.antigens.length) this.agWrap.appendChild(h('span', null, 'Antigens:'));
        for (const g of s.antigens) {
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
    const v = pressVerb();
    let hint = `${v} ahead of the germs to leave a signal, then ${v.toLowerCase()} a card to send a cell there`;
    if (s.focusId) {
      const g = s.germById.get(s.focusId);
      if (g)
        hint = `Focused: ${GERMS[g.type].name} (${Math.ceil(g.hp)} / ${Math.ceil(g.maxHp)} HP). Nearby cells attack it first${
          s.signal ? '' : ', and the next cell you send swims to it'
        }. ${v} it again to clear.`;
    } else if (s.signal) hint = `Signal placed. Now ${v.toLowerCase()} a card: the cell will swim to the signal.`;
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
    const ran = this.paused ? 0 : Math.min(dt, 0.1) * this.speed;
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
    this.updateHelp(ran);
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
    this.lesson?.saw(e.k);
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
        if (e.type === 'yeast') this.tip('divide-yeast', 'A yeast cell budded off a new one! Each yeast cell can bud twice, so catch them early.');
        else if (e.type === 'tumor' || e.type === 'stealthTumor') this.tip('divide-tumor', 'A tumour cell divided! Tumour cells keep dividing until something destroys them.');
        else this.tip('divide', 'A bacterium split in two! Catch bacteria early, before they multiply.');
        break;
      case 'infect':
        audio.play('infect');
        if (e.germ === 'hidden')
          this.tip('infect-hidden', 'A herpes virus got into a cell and made it pull down its ID badges. Killer T cells can\'t see that cell, but NK cells can.');
        else
          this.tip('infect', 'A virus got into a cell of the vessel wall! That cell will release new viruses. Killer T cells kill infected cells once a dendritic cell has shown them the virus.');
        break;
      case 'lysis':
        audio.play('burst');
        if (e.type === 'iRBC') this.tip('lysis-rbc', 'An infected red blood cell burst, releasing new malaria parasites. Antibodies stop them getting into fresh red cells.');
        else this.tip('lysis', 'An infected cell burst open and released new viruses! Kill infected cells before they burst.');
        break;
      case 'apoptosis':
        audio.play('apoptosis');
        if (e.type === 'autoT') this.tip('apoptosis-auto', 'A rogue T cell self-destructed. Regulatory T cells switch rogue cells off, and then they quietly die.');
        else this.tip('apoptosis', 'Your killer cell made its target self-destruct. This tidy death is called apoptosis, and it destroys whatever was hiding inside.');
        break;
      case 'invade':
        this.tip('invade', 'A malaria parasite dived into a red blood cell, where antibodies can\'t reach it. Coat parasites in antibodies before they get in.');
        break;
      case 'sprout':
        audio.play('infect');
        this.tip('sprout', 'A mould spore sprouted into hyphae on the vessel wall! They are too big to swallow and slowly eat into the organ. Neutrophils attack them and trap them in NETs.');
        break;
      case 'degranulate':
        audio.play('blast');
        this.tip('degranulate', 'Eosinophil blast! It sprayed toxic granules over everything nearby. Germs coated in antibodies take extra damage.');
        break;
      case 'hivInfect':
        audio.play('alarm');
        this.tip('hivInfect', 'HIV infected a helper T cell! It stops helping and starts making more HIV. Block HIV with antibodies before it reaches your helper T cells.');
        break;
      case 'suppress':
        audio.play('calm');
        this.tip('suppress', 'A regulatory T cell is switching off a rogue T cell. It slows down and self-destructs, and macrophages can now swallow it.');
        break;
      case 'allergy':
        audio.play('allergy');
        this.tip('allergy', 'Allergic reaction! A sensitised mast cell released histamine at a harmless allergen, and inflammation is rising. Calm mast cells with a regulatory T cell.');
        break;
      case 'exhausted':
        audio.play('calm');
        this.tip('exhausted', `${e.type === 'nk' ? 'An NK cell' : 'A killer T cell'} is exhausted! After killing for so long without a break it fades, its battery is empty and it works slowly. Send a fresh one to share the work.`);
        break;
      case 'inflamHigh':
        audio.play('alarm');
        this.toast(`Inflammation is too high and is damaging the ${this.level.organName.toLowerCase()}! Regulatory T cells bring it down.`, 'big', 3.4);
        break;
      case 'slip':
        if (GERMS[e.type].capsule) this.tip('slip', 'The germ slid off! Capsules make bacteria hard to grab until antibodies coat them.');
        else this.tip('slip-tiny', 'The virus wriggled free! Viruses are tiny and hard to catch. Antibodies make them much easier to grab.');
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

  pointerDown(wx: number, wy: number, slop = 0) {
    if (this.ended || this.modalPaused) return;
    audio.unlock();
    const pick = this.sim.pickAt(wx, wy, slop);
    if (this.lesson?.blocking) {
      if (this.lesson.allows('signal')) {
        // the highlighted germ may hug the wall, where a signal can't go: use the nearest place that works
        const p = { x: wx, y: wy };
        if (!this.sim.setSignal(p.x, p.y)) {
          this.sim.vessel.clamp(wx, wy, 14, p);
          if (!this.sim.setSignal(p.x, p.y)) return;
        }
        this.closePopup();
        audio.play('click');
        this.lesson.did('signal');
      } else if (this.lesson.allows('select')) {
        const c = this.lesson.cellOf(this.lesson.shown!.cell ?? 'macrophage');
        if (!c) return;
        this.openPopup(c.id);
        audio.play('click');
        this.lesson.did('select');
      } else this.lessonView?.nudge();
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
    if (this.sim.setSignal(wx, wy)) {
      audio.play('click');
      this.lesson?.did('signal');
    }
  }

  hover(wx: number, wy: number): string {
    const p = this.sim.pickAt(wx, wy);
    return p ? 'pointer' : 'default';
  }

  private onCard(type: CellType) {
    if (this.ended || this.modalPaused) return;
    audio.unlock();
    if (this.lesson && !this.lesson.allows(type === 'bcell' ? 'menu' : 'spawn', type)) {
      this.lessonView?.nudge();
      return;
    }
    if (type === 'bcell') {
      if (this.dropdown) {
        this.closeDropdown();
        return;
      }
      const block = this.sim.canSpawn('bcell', null);
      if (block) {
        this.toast(blockText(type, block), '', 2.2);
        audio.play('error');
        return;
      }
      this.openDropdown();
      this.lesson?.did('menu', 'bcell');
      return;
    }
    this.closeDropdown();
    const block = this.sim.canSpawn(type);
    if (block) {
      this.toast(blockText(type, block), '', 2.2);
      audio.play('error');
      return;
    }
    const hadSignal = !!this.sim.signal || !!this.sim.focusId;
    const c = this.sim.spawn(type);
    if (c) {
      this.cards.get(type)?.el.classList.remove('new');
      if (type === 'dendritic' && c.antigen) this.toast(`Dendritic cell sent to sample ${GERMS[c.antigen].name}${hadSignal ? '' : ' (tap near a germ first to choose)'}`, '', 2.4);
      this.cellSent(type);
    }
  }

  private openDropdown() {
    const card = this.cards.get('bcell')!.el;
    const s = this.sim;
    const dd = h(
      'div',
      { class: 'dropdown' },
      h('div', { class: 'title' }, 'ANTIBODIES TARGET WHICH GERM?'),
      h('div', { class: 'sub', style: 'margin:-2px 4px 8px' }, `It swims to your signal. ${pressVerb()} the vessel to move it.`),
    );
    this.dropOpts = [];
    for (const g of this.sim.antigens) {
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
              if (s.spawn('bcell', g)) {
                this.cards.get('bcell')?.el.classList.remove('new');
                this.closeDropdown();
                this.cellSent('bcell');
              } else this.closeDropdown();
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
      opt.dataset.germ = g;
      dd.appendChild(opt);
      this.dropOpts.push({ g, el: opt });
    }
    const r = card.getBoundingClientRect();
    const st = this.app.stageRect();
    const cx = (r.left - st.left) / st.scale;
    const cy = (r.top - st.top) / st.scale;
    const cw = r.width / st.scale;
    const ch = r.height / st.scale;
    dd.style.visibility = 'hidden';
    this.root.appendChild(dd);
    const dw = dd.offsetWidth || 300;
    const dh = dd.offsetHeight || 300;
    const SW = this.app.stageW;
    const SH = this.app.stageH;
    let x: number;
    let y: number;
    if (this.app.portrait) {
      // cards run down the left edge: the menu opens beside the card
      x = cx + cw + 10;
      y = cy;
    } else {
      x = cx - 100;
      y = cy + ch + 8;
    }
    x = Math.max(8, Math.min(SW - dw - 8, x));
    y = Math.max(8, Math.min(SH - dh - 8, y));
    dd.style.left = `${x}px`;
    dd.style.top = `${y}px`;
    dd.style.visibility = '';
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
    // On phones the world and the stage have different scales, and the world may be turned.
    const p = this.app.worldToStage(c.x, c.y);
    const r = c.r * this.app.worldScaleOnStage();
    const W = this.popup.offsetWidth || 250;
    const H = this.popup.offsetHeight || 260;
    const SW = this.app.stageW;
    const SH = this.app.stageH;
    const minX = this.app.portrait ? this.cardsRight() + 8 : 12;
    const minY = this.hudBottom() + 6;
    let x = p.x - r - 26 - W;
    if (x < minX) x = p.x + r + 26;
    x = Math.max(minX, Math.min(SW - W - 12, x));
    const y = Math.max(minY, Math.min(SH - H - 12, p.y - 70));
    if (!force && (this.popupHover || Math.hypot(x - this.popupPos.x, y - this.popupPos.y) < 170)) return;
    this.popupPos = { x, y };
    this.popup.style.left = `${x}px`;
    this.popup.style.top = `${y}px`;
  }

  /** Bottom edge of the bar along the top of the screen, in stage units. */
  private hudBottom() {
    const top = this.root.querySelector('.hud-top') as HTMLElement | null;
    return top ? top.offsetTop + top.offsetHeight : 118;
  }

  /** Right edge of the card column (portrait phones), in stage units. */
  private cardsRight() {
    const cards = this.root.querySelector('.cards') as HTMLElement | null;
    if (!cards) return 0;
    const r = cards.getBoundingClientRect();
    const st = this.app.stageRect();
    return (r.right - st.left) / st.scale;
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
    const stage = tiredStage(c);
    const key = `${stage}|${c.scarred ? 1 : 0}|${c.level}|${cost ?? '-'}|${dcBusy ? 1 : 0}|${c.antigen ?? ''}|${c.memory ? 1 : 0}`;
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
      if (stage || c.scarred)
        this.popup.append(
          h(
            'div',
            { class: 'eff', style: 'color:#c3cde0' },
            stage === 2
              ? 'Exhausted: it kills about a third as fast. Send a fresh cell to take over.'
              : c.scarred
                ? 'It has been exhausted before, so rest only brings back half its energy.'
                : 'Tired: it is killing more slowly. A break brings its energy back.',
          ),
        );
      let up: HTMLButtonElement | null = null;
      if (c.resident) {
        this.popup.append(
          h(
            'div',
            { class: 'eff', style: 'color:#9ff0e6' },
            c.type === 'mast'
              ? 'This mast cell lives here. It is armed with IgE against the allergen and reacts whenever one drifts past, unless a regulatory T cell calms it.'
              : 'This helper T cell lives in the lymph node. It boosts your cells nearby, but HIV can infect it.',
          ),
        );
      } else if (!ups.length) {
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
                this.lesson?.did('upgrade');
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
      const dismiss = c.resident
        ? null
        : (h('button', {
            class: 'btn ghost',
            onclick: (e: Event) => {
              e.stopPropagation();
              if (this.lesson?.blocking) return this.lessonView?.nudge();
              this.sim.dismiss(c.id);
              this.closePopup();
            },
          }) as HTMLButtonElement);
      if (dismiss) this.popup.append(dismiss);
      this.popupLive = { hp, life, dismiss, up };
    }
    this.placePopup(c);
    const live = this.popupLive!;
    const text = (el: HTMLElement, t: string) => {
      if (el.textContent !== t) el.textContent = t;
    };
    text(live.hp, `HP ${Math.ceil(c.hp)} / ${Math.ceil(c.maxHp)}`);
    const bursts = !c.resident && (c.type === 'eosinophil' || c.type === 'mast') ? ` · ${c.charges} ${c.charges === 1 ? 'burst' : 'bursts'} left` : '';
    text(live.life, c.resident ? 'lives here' : `${Math.max(0, Math.ceil(c.life - c.age))}s left${bursts}${EXHAUSTION.work[c.type] ? ` · energy ${Math.round((1 - c.tired) * 100)}%` : ''}`);
    if (live.dismiss) text(live.dismiss, `Dismiss · +${this.sim.refund(c)} ATP`);
    if (live.up && cost !== null) live.up.classList.toggle('poor', this.sim.atp < cost);
  }

  private onKey(e: KeyboardEvent) {
    if (this.ended) return;
    if (e.key === ' ') {
      e.preventDefault();
      // while a tutorial step is waiting to be read, Space moves it on
      if (this.lesson?.blocking && !this.modalPaused) this.lesson.shown?.mode === 'read' && this.lesson.press();
      else this.togglePause();
    } else if (e.key === 'f' || e.key === 'F') this.toggleSpeed();
    else if (e.key === 'Escape') {
      if (this.dropdown && !this.lesson?.blocking) this.closeDropdown();
      else if (this.popup && !this.lesson?.blocking) this.closePopup();
      else if (!this.modalPaused) this.openPauseMenu();
    } else if (/^[0-9]$/.test(e.key)) {
      const type = this.level.roster[e.key === '0' ? 9 : +e.key - 1];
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
          h('div', { style: `color:${diff.color};font-weight:700` }, `${lv.organName} · ${diff.name} (${diff.plain})`),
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
        lessonSteps(lv.id).length && !this.wantsLesson()
          ? h('button', { class: 'btn small ghost', onclick: () => this.app.startLevel(lv.id, true) }, 'Show the tutorial')
          : null,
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
              this.startHelp();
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
      this.restoreLessonMenus();
      this.lessonView?.refresh();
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
        lessonSteps(this.level.id).length ? h('button', { class: 'btn', onclick: () => this.app.startLevel(this.level.id, true) }, 'Restart with tutorial') : null,
        h('button', { class: 'btn', onclick: () => openGuide(this.app) }, 'Cell guide'),
        h('button', { class: 'btn', onclick: () => openSettings(this.app, () => (this.view.showRanges = this.app.save.settings.showRanges)) }, 'Settings'),
        offerFullscreen() ? h('button', { class: 'btn fs-btn', onclick: () => toggleFullscreen(this.root) }, fullscreenLabel()) : null,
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
    this.endHelp(won);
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
    // losing twice in a row on the same level is when people give up: offer a gentler game
    this.app.losses = won ? { level: '', n: 0 } : { level: lv.id, n: this.app.losses.level === lv.id ? this.app.losses.n + 1 : 1 };
    const easier = !won && this.app.losses.n >= 2 && this.app.save.settings.difficulty === 'fever';
    const next = nextLevelId(lv.id);
    const pct = Math.round((s.organHp / s.organMax) * 100);
    const mins = Math.floor(s.t / 60);
    const secs = Math.floor(s.t % 60);
    const body = h(
      'div',
      { class: 'panel modal results' },
      h('h2', { style: `color:${won ? '#8ff0ff' : '#ff8fa8'}` }, won ? 'Infection cleared!' : `The ${lv.organName.toLowerCase()} ${PLURAL_ORGANS.has(lv.organName) ? 'were' : 'was'} overwhelmed`),
      won
        ? h('div', { class: 'big-stars' }, [0, 1, 2].map((k) => h('span', { style: k < stars ? 'color:#ffd34d;text-shadow:0 0 18px rgba(255,211,77,.7)' : 'color:#26325a' }, '★')))
        : h('p', { class: 'why' }, lossReason(s, this.sent, s.atp) ?? loseTip(lv, s)),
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
      easier
        ? h(
            'div',
            { class: 'easier' },
            h('span', null, `Having a hard time? ${DIFFICULTIES.booster.name} is the easy setting: gentler germs and more ATP.`),
            h(
              'button',
              {
                class: 'btn small',
                onclick: () => {
                  this.app.save.settings.difficulty = 'booster';
                  this.app.persist();
                  this.app.startLevel(lv.id);
                },
              },
              'Switch to easy',
            ),
          )
        : h('div', { class: 'fact' }, h('b', null, 'Did you know? '), lv.fact),
      h(
        'div',
        { class: 'buttons' },
        h('button', { class: 'btn ghost', onclick: () => this.app.showMap() }, 'World map'),
        h('button', { class: 'btn', onclick: () => this.app.startLevel(lv.id) }, won ? 'Replay' : 'Try again'),
        !won && lessonSteps(lv.id).length && this.app.save.tutorialDone[lv.id] ? h('button', { class: 'btn', onclick: () => this.app.startLevel(lv.id, true) }, 'Try again with tutorial') : null,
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

  /** A spotlight around part of the world, in stage coordinates. */
  private worldRect(x: number, y: number, w: number, h: number, round = false): TutRect {
    return { ...this.app.worldRectToStage(x, y, w, h), round };
  }

  private spotRect(spot: Spot): TutRect | null {
    if (!spot) return null;
    if (spot.k === 'card') return this.cardRect(spot.type);
    if (spot.k === 'ui') return this.elRect(spot.sel);
    // small germs on a small screen still get a ring big enough to see and tap
    const least = 34 / this.app.worldScaleOnStage();
    const r = Math.max(spot.r, least);
    return this.worldRect(spot.x - r, spot.y - r, r * 2, r * 2, true);
  }

  private helpHooks(): TutHooks {
    // the strip of text goes along whichever edge the vessel leaves more room at
    const p = { x: 0, y: 0 };
    let low = 0;
    let high = Infinity;
    this.sim.vessel.paths.forEach((path, i) => {
      for (let s = 0; s < path.endS; s += 40) {
        this.sim.vessel.point(i, s, 0, p);
        if (p.x < 480 || p.x > 1120) continue;
        const hw = this.sim.vessel.halfWidth(i, s);
        low = Math.max(low, p.y + hw);
        high = Math.min(high, p.y - hw);
      }
    });
    const bannerTop = high - 120 > 850 - low;
    return {
      rect: (spot) => this.spotRect(spot),
      geometry: () => ({ w: this.app.stageW, h: this.app.stageH, portrait: this.app.portrait, top: this.hudBottom(), bannerTop }),
      onSkip: () => {
        this.lesson?.skipAll();
        this.app.save.tutorialDone[this.level.id] = true;
        this.app.persist();
      },
    };
  }

  /** Whether this level's tutorial will run when the player presses Start. */
  private wantsLesson(): boolean {
    return this.forceTutorial || !this.app.save.tutorialDone[this.level.id];
  }

  /** Sets up the level's tutorial, and the coach for players still learning it. */
  private startHelp() {
    const hooks = this.helpHooks();
    const steps = lessonSteps(this.level.id);
    if (steps.length && this.wantsLesson()) {
      this.lesson = new Lesson(this.sim, steps, pressVerb());
      this.lessonView = new TutorialView(this.root, this.lesson, hooks);
    }
    const save = this.app.save;
    if (save.settings.hints && save.settings.difficulty !== 'storm' && !(save.stars[this.level.id] > 0 && !this.forceTutorial)) {
      this.coach = new Coach(this.sim, pressVerb());
      this.coachView = new CoachView(this.root, hooks, () => this.coach?.close());
    }
  }

  /** Runs the tutorial and the coach, every frame. `dt` is the game time that just passed. */
  private updateHelp(dt: number) {
    if (!this.started || this.ended) return;
    const l = this.lesson;
    const menuOpen = !!this.dropdown || !!this.popup;
    if (l) {
      const was = l.version;
      // a paused step never jumps in over a menu the player is using, or while they have paused the game
      l.update(dt, !menuOpen && !this.userPaused && !this.modalPaused);
      if (l.version !== was && l.blocking && l.shown?.act !== 'choose' && l.shown?.act !== 'upgrade') this.closePopup();
      if (l.phase === 'done' && !this.app.save.tutorialDone[this.level.id]) {
        this.app.save.tutorialDone[this.level.id] = true;
        this.app.persist();
      }
      this.lessonView?.update();
    }
    if (this.coach) {
      this.coach.update(dt, (!l || l.phase === 'idle' || l.phase === 'done') && !menuOpen);
      this.coachView?.update(this.coach.advice);
      const card = this.coach.advice?.card ?? null;
      for (const [type, c] of this.cards) c.el.classList.toggle('hinted', type === card);
    }
  }

  /** After a layout change closed the menus: opens the one the current tutorial step points into again. */
  private restoreLessonMenus() {
    const act = this.lesson?.blocking ? this.lesson.shown?.act : null;
    if (act === 'choose' && !this.dropdown) this.openDropdown();
    else if (act === 'upgrade' && !this.popup && this.lesson!.cellId) this.openPopup(this.lesson!.cellId);
  }

  private cellSent(type: CellType) {
    this.sent[type] = (this.sent[type] ?? 0) + 1;
    if (type === 'bcell') this.lesson?.did('choose', type);
    else this.lesson?.did('spawn', type);
    this.coach?.sent();
  }

  /** The level is over. A tutorial that was cut short by losing comes back next time. */
  private endHelp(won: boolean) {
    if (this.lesson && won) {
      this.app.save.tutorialDone[this.level.id] = true;
      this.app.persist();
    }
    this.lessonView?.destroy();
    this.coachView?.destroy();
    this.lesson = null;
    this.lessonView = null;
    this.coach = null;
    this.coachView = null;
    for (const c of this.cards.values()) c.el.classList.remove('hinted');
  }
}

/** Organ names that take a plural verb ("the lungs were overwhelmed"). */
const PLURAL_ORGANS = new Set(['Lungs', 'Intestines']);

function loseTip(lv: LevelDef, s: Sim): string {
  const has = (g: GermType) => lv.germs.includes(g);
  if (lv.burden) return 'Tip: here every germ left alive pushes inflammation up. Clear germs quickly, and keep regulatory T cells near the fighting.';
  if (lv.inflammation && s.inflam > INFLAM.threshold - 10)
    return 'Tip: the inflammation did the damage. Put regulatory T cells over the mast cells and where the fighting is, and only send neutrophils when you need them.';
  if (has('hiv')) return 'Tip: block HIV with antibodies before it reaches your helper T cells, and send killer T cells after infected cells. Keep your own helper T cells away from HIV.';
  if (has('autoT')) return 'Tip: rogue T cells are your own cells, so phagocytes leave them alone. A regulatory T cell switches them off, and then macrophages can swallow them.';
  if (has('stealthTumor')) return 'Tip: killer T cells need a dendritic cell to present the tumour antigen first. Stealth tumour cells hide their ID badges, so send NK cells for those.';
  if (has('pollen')) return 'Tip: the allergen itself is harmless; the mast cells reacting to it are the danger. Put regulatory T cells over the mast cells, and let macrophages clear the allergen.';
  if (has('merozoite')) return 'Tip: malaria parasites hide in red blood cells within seconds. Get antibodies onto them early, and let macrophages remove infected red cells.';
  if (has('fluke')) return 'Tip: flukes are far too big to swallow. Eosinophils blast them, and antibodies on the worm make the blasts stronger.';
  if (has('spore')) return 'Tip: catch spores with macrophages before they sprout. Neutrophils are the answer to hyphae that have already grown.';
  if (has('yeast') && !has('toxin')) return 'Tip: each yeast cell buds twice, so catch them early. Neutrophils are the strongest yeast hunters.';
  if (has('hidden')) return 'Tip: herpes makes infected cells hide their ID badges, so killer T cells miss them. NK cells kill exactly those cells.';
  if (has('fluDrift')) return 'Tip: old antibodies only half work on a drifted strain, but killer T cells still recognise it fully. Lean on them.';
  if (has('virus') || has('flu'))
    return 'Tip: send a dendritic cell early so killer T cells can start work. Kill infected cells before they burst, and use antibodies to stop viruses getting into cells.';
  if (lv.germs.includes('toxin') && s.level.roster.includes('bcell')) return 'Tip: toxin bacteria hurt the organ from a distance. Get a dendritic cell to them early, then B cells to neutralise the toxin.';
  if (lv.germs.includes('encapsulated')) return 'Tip: phagocytes slide off capsules. Send a dendritic cell first, then B cells to coat the capsules in antibodies.';
  if (lv.roster.includes('mast')) return 'Tip: place a mast cell where germs bunch up, a little ahead of your neutrophils.';
  if (lv.roster.includes('macrophage')) return 'Tip: macrophages live much longer than neutrophils. Mix both, and upgrade a macrophage when you have spare ATP.';
  return 'Tip: send neutrophils early, before bacteria get the chance to divide, and place your signal just ahead of the germs.';
}

export type { Cell };
