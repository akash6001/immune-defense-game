import type { App } from '../main';
import type { CellType, GermType } from '../core/types';
import { CELLS, CELL_ORDER, DIFFICULTIES, DIFFICULTY_ORDER, GERMS, GERM_ORDER } from '../data/content';
import { LEVELS, LEVEL_BY_ID, WORLDS } from '../data/levels';
import { cellIcon, drawCell, drawGerm, germIcon, organIcon } from '../render/art';
import { audio } from '../game/audio';
import type { SaveData } from '../game/save';
import { webglAvailable } from '../render/create';
import { clear, h, img, modal, pips } from './dom';
import { fullscreenLabel, offerFullscreen, toggleFullscreen } from './fullscreen';

// ------------------------------------------------------------------ helpers

export function totalStars(app: App) {
  return LEVELS.reduce((a, l) => a + (app.save.stars[l.id] ?? 0), 0);
}

export function isUnlocked(app: App, id: string) {
  if (app.save.settings.unlockAll) return true;
  const i = LEVELS.findIndex((l) => l.id === id);
  if (i <= 0) return true;
  return (app.save.stars[LEVELS[i - 1].id] ?? 0) > 0;
}

export function nextUnplayed(app: App) {
  return LEVELS.find((l) => !(app.save.stars[l.id] > 0)) ?? LEVELS[LEVELS.length - 1];
}

function memoryChip(app: App) {
  const mem = app.save.memory;
  return h(
    'div',
    { class: 'memory-chip' },
    h('b', null, 'Immune memory:'),
    mem.length
      ? mem.map((g) => h('span', null, img(germIcon(g, 48)), ' ', GERMS[g].name, ' ', h('span', { class: 'star' }, '★')))
      : h('span', { style: 'color:#9fb0d4' }, 'none yet. Beat a level with B cells to build some.'),
  );
}

// ------------------------------------------------------------------ home

export function renderHome(app: App) {
  const stage = app.screen;
  clear(stage);
  const next = nextUnplayed(app);
  const diff = DIFFICULTIES[app.save.settings.difficulty];
  const played = Object.keys(app.save.stars).length > 0;
  stage.appendChild(
    h(
      'div',
      { class: 'home' },
      h('div', { class: 'kicker' }, 'A GAME ABOUT YOUR IMMUNE SYSTEM'),
      h('h1', null, 'Immune Defense'),
      h('div', { class: 'tag' }, 'YOUR BODY · YOUR ARMY'),
      h(
        'div',
        { class: 'menu' },
        h('button', { class: 'btn primary', onclick: () => app.startLevel(next.id) }, '▶  Play'),
        played
          ? h('button', { class: 'btn continue', onclick: () => app.startLevel(next.id) }, `Continue · Level ${next.id}: ${next.name}`)
          : null,
        h(
          'div',
          { class: 'pair' },
          h('button', { class: 'btn', onclick: () => app.showMap() }, '🗺  Level Select'),
          h('button', { class: 'btn', onclick: () => openGuide(app) }, '📖  Cell Guide'),
        ),
        h(
          'div',
          { class: 'pair' },
          h('button', { class: 'btn', onclick: () => app.startLevel('1-1', true) }, '?  How to Play'),
          h('button', { class: 'btn', onclick: () => openSettings(app) }, '⚙  Settings'),
        ),
        h(
          'div',
          { class: 'pair' },
          h('button', { class: 'btn ghost small', onclick: () => openAbout(app) }, 'ⓘ  About'),
          offerFullscreen()
            ? h('button', { class: 'btn ghost small fs-btn', onclick: () => toggleFullscreen(app.overlay) }, fullscreenLabel())
            : null,
        ),
      ),
      h(
        'div',
        { class: 'chips' },
        h('span', null, 'Stars ', h('b', null, `★ ${totalStars(app)} / ${LEVELS.length * 3}`)),
        h('span', null, 'Difficulty ', h('b', { style: `color:${diff.color}` }, `${diff.name} (${diff.plain})`)),
        app.save.memory.length ? h('span', null, 'Immune memory ', h('b', { style: 'color:#c9a6ff' }, String(app.save.memory.length))) : null,
      ),
    ),
  );
}

// ------------------------------------------------------------------ world map

export function renderMap(app: App, worldIdx: number) {
  const stage = app.screen;
  clear(stage);
  const world = WORLDS[worldIdx];
  const levels = world.ready ? world.levels.map((id) => LEVEL_BY_ID[id]) : [];
  const n = world.ready ? levels.length : 5;
  // The board's size and the level nodes' places: a wide winding road on desktop and phones held
  // sideways, a road zigzagging down the screen on phones held upright.
  const lay = mapLayout(app, n);
  const BW = lay.bw;
  const BH = lay.bh;
  const pts = lay.pts;
  const board = h('div', {
    class: 'board',
    style: `box-shadow: inset 0 0 80px ${world.glow.replace(/[\d.]+\)$/, '0.12)')};${app.phone ? `top:${lay.top}px;height:${BH}px;left:${lay.left}px;width:${BW}px;--n:${lay.node}px` : ''}`,
  });
  // winding road through the level nodes
  let d: string;
  if (lay.vertical) {
    d = `M ${pts[0][0] - 60} -20 C ${pts[0][0] - 40} 30, ${pts[0][0]} ${pts[0][1] - 60}, ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < n; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const my = (y0 + y1) / 2;
      d += ` C ${x0} ${my}, ${x1} ${my}, ${x1} ${y1}`;
    }
    const [lx, ly] = pts[n - 1];
    d += ` C ${lx} ${ly + 60}, ${lx + 40} ${BH - 30}, ${lx + 60} ${BH + 20}`;
  } else {
    d = `M -20 ${pts[0][1] + 60} C 60 ${pts[0][1] + 40}, ${pts[0][0] - 80} ${pts[0][1]}, ${pts[0][0]} ${pts[0][1]}`;
    for (let i = 1; i < n; i++) {
      const [x0, y0] = pts[i - 1];
      const [x1, y1] = pts[i];
      const mx = (x0 + x1) / 2;
      d += ` C ${mx} ${y0}, ${mx} ${y1}, ${x1} ${y1}`;
    }
    const [lx, ly] = pts[n - 1];
    d += ` C ${lx + 80} ${ly}, ${BW - 60} ${ly - 40}, ${BW + 20} ${ly - 60}`;
  }
  const roadW = app.phone ? 0.7 : 1;
  const svg = `<svg width="${BW}" height="${BH}" viewBox="0 0 ${BW} ${BH}">
    <path d="${d}" fill="none" stroke="${world.glow}" stroke-width="${46 * roadW}" stroke-linecap="round" opacity="0.45"/>
    <path d="${d}" fill="none" stroke="${world.color}" stroke-width="${30 * roadW}" stroke-linecap="round" opacity="0.55"/>
    <path d="${d}" fill="none" stroke="#120a22" stroke-width="${22 * roadW}" stroke-linecap="round"/>
    <path d="${d}" fill="none" stroke="#f3e9ff" stroke-width="4" stroke-dasharray="10 16" stroke-linecap="round" opacity="0.8">
      <animate attributeName="stroke-dashoffset" from="0" to="-52" dur="2.2s" repeatCount="indefinite"/>
    </path>
  </svg>`;
  board.innerHTML = svg;
  if (world.ready) {
    levels.forEach((lv, i) => {
      const [x, y] = pts[i];
      const unlocked = isUnlocked(app, lv.id);
      const stars = app.save.stars[lv.id] ?? 0;
      const node = h(
        'div',
        {
          class: 'node' + (unlocked ? '' : ' locked'),
          style: `left:${x}px; top:${y}px; border: 4px solid ${world.color}; box-shadow: 0 0 34px ${world.glow}, inset 0 0 20px ${world.glow};`,
          onclick: () => {
            if (!unlocked) return audio.play('error');
            audio.play('click');
            app.startLevel(lv.id);
          },
        },
        img(organIcon(lv.organ, 128)),
        h('div', { class: 'num', style: `background:${world.color}; box-shadow: 0 0 16px ${world.glow}` }, String(lv.num)),
        h(
          'div',
          { class: 'label' },
          h('div', { class: 'name' }, lv.name),
          h('div', { class: 'organ' }, lv.organName.toUpperCase()),
          h(
            'div',
            { class: 'stars' },
            [0, 1, 2].map((k) => h('span', { style: k < stars ? 'color:#ffd34d;text-shadow:0 0 10px rgba(255,211,77,.6)' : 'color:#2d3a66' }, '★')),
          ),
          lv.newCells.length ? h('div', { class: 'new' }, 'NEW: ' + lv.newCells.map((c) => CELLS[c].name).join(', ')) : null,
        ),
      );
      board.appendChild(node);
    });
  } else {
    pts.forEach(([x, y]) => board.appendChild(h('div', { class: 'node locked', style: `left:${x}px; top:${y}px; border: 4px solid ${world.color};` })));
    board.appendChild(
      h(
        'div',
        { class: 'coming' },
        h('div', { class: 'lock' }, '🔒'),
        h('h2', { style: `color:${world.color}` }, 'Coming in the next build'),
        h('p', null, world.blurb),
      ),
    );
  }
  const worldStars = levels.reduce((a, l) => a + (app.save.stars[l.id] ?? 0), 0);
  stage.appendChild(
    h(
      'div',
      { class: 'map' },
      h('button', { class: 'btn small home-btn', onclick: () => app.showHome() }, '‹ Home'),
      worldIdx > 0 ? h('button', { class: 'btn arrow left', onclick: () => app.showMap(worldIdx - 1) }, '‹') : null,
      worldIdx < WORLDS.length - 1 ? h('button', { class: 'btn arrow right', onclick: () => app.showMap(worldIdx + 1) }, '›') : null,
      h(
        'div',
        { class: 'top' },
        h('div', { class: 'world-no' }, `WORLD ${world.num} OF ${WORLDS.length}`),
        h('h1', { style: `color:${world.color}; text-shadow: 0 0 26px ${world.glow}` }, world.name),
        h('p', null, world.blurb),
      ),
      world.ready ? h('div', { class: 'stars-total' }, `★ ${worldStars} / ${levels.length * 3}`) : null,
      board,
      h(
        'div',
        { class: 'dots' },
        WORLDS.map((w, i) => h('span', { style: i === worldIdx ? `background:${w.color}; box-shadow:0 0 10px ${w.glow}` : '', onclick: () => app.showMap(i) })),
      ),
      h(
        'div',
        { class: 'bottom' },
        memoryChip(app),
        h('button', { class: 'btn small', onclick: () => openGuide(app) }, 'Guide'),
        h('button', { class: 'btn small', onclick: () => openSettings(app) }, 'Settings'),
      ),
      h(
        'div',
        { class: 'note' },
        `Difficulty: ${DIFFICULTIES[app.save.settings.difficulty].name} (${DIFFICULTIES[app.save.settings.difficulty].plain})`,
        app.save.settings.unlockAll ? ' · Testing mode: all levels unlocked' : '',
      ),
    ),
  );
  const boardEl = stage.querySelector('.board') as HTMLElement;
  if (!app.phone) boardEl.style.left = '60px';
}

/** Board size, position and level-node centres for the world map, in stage units. */
function mapLayout(app: App, n: number) {
  const pts: [number, number][] = [];
  if (!app.phone) {
    const bw = 1480;
    for (let i = 0; i < n; i++) pts.push([140 + (i * (bw - 280)) / Math.max(1, n - 1), i % 2 === 0 ? 135 : 305]);
    return { bw, bh: 560, left: 60, top: 190, node: 170, pts, vertical: false };
  }
  const W = app.stageW;
  const H = app.stageH;
  if (app.portrait) {
    const top = 156;
    const bh = Math.max(420, H - top - 128);
    const bw = W - 28;
    const node = 96;
    for (let i = 0; i < n; i++) pts.push([bw * (i % 2 === 0 ? 0.27 : 0.73), 70 + (i * (bh - 190)) / Math.max(1, n - 1)]);
    return { bw, bh, left: 14, top, node, pts, vertical: true };
  }
  const top = 96;
  const bh = Math.max(300, H - top - 108);
  const bw = W - 40;
  const node = Math.min(104, Math.max(80, ((bw - 170) / Math.max(1, n - 1)) * 0.55));
  for (let i = 0; i < n; i++) pts.push([85 + (i * (bw - 170)) / Math.max(1, n - 1), bh * (i % 2 === 0 ? 0.2 : 0.53)]);
  return { bw, bh, left: 20, top, node, pts, vertical: false };
}

// ------------------------------------------------------------------ settings

export function openSettings(app: App, onClose?: () => void) {
  const s = app.save.settings;
  let confirmReset = false;
  const body = h('div', { class: 'panel modal', style: 'width: 980px' });
  const back = modal(app.overlay, body, () => close());
  const close = () => {
    back.remove();
    onClose?.();
  };
  const draw = () => {
    clear(body);
    body.appendChild(h('h2', null, 'Settings'));
    body.appendChild(h('h3', null, 'Difficulty'));
    body.appendChild(
      h(
        'div',
        { class: 'diffs' },
        DIFFICULTY_ORDER.map((id) => {
          const d = DIFFICULTIES[id];
          return h(
            'button',
            {
              class: 'diff' + (s.difficulty === id ? ' on' : ''),
              style: s.difficulty === id ? `border-color:${d.color}` : '',
              onclick: () => {
                s.difficulty = id;
                app.persist();
                audio.play('click');
                draw();
              },
            },
            h('h4', { style: `color:${d.color}` }, `${d.name} (${d.plain})`),
            h('p', null, d.blurb),
          );
        }),
      ),
    );
    body.appendChild(h('p', { style: 'font-size:15px;color:#9fb0d4' }, 'Applies to every level. Takes effect from the next level you start.'));
    body.appendChild(h('h3', null, 'Sound'));
    const toggle = (label: string, value: boolean, set: (v: boolean) => void) =>
      h(
        'label',
        { class: 'toggle' },
        h('input', {
          type: 'checkbox',
          checked: value,
          onchange: (e: Event) => {
            set((e.target as HTMLInputElement).checked);
            app.persist();
          },
        }),
        label,
      );
    const slider = (value: number, set: (v: number) => void) =>
      h('input', {
        type: 'range',
        min: '0',
        max: '1',
        step: '0.05',
        value: String(value),
        oninput: (e: Event) => {
          set(+(e.target as HTMLInputElement).value);
          app.persist();
        },
      });
    body.appendChild(
      h(
        'div',
        { class: 'sound-grid' },
        toggle('Background music', s.music, (v) => {
          s.music = v;
          audio.setMusic(v);
        }),
        h('span', null, 'Music volume'),
        slider(s.musicVolume, (v) => {
          s.musicVolume = v;
          audio.setMusicVolume(v);
        }),
        toggle('Sound effects', s.sfx, (v) => {
          s.sfx = v;
          audio.sfxOn = v;
        }),
        h('span', null, 'Master volume'),
        slider(s.volume, (v) => {
          s.volume = v;
          audio.setVolume(v);
        }),
      ),
    );
    body.appendChild(h('h3', null, 'Screen layout'));
    const layouts: [SaveData['settings']['layout'], string][] = [
      ['auto', 'Automatic'],
      ['phone', 'Phone'],
      ['desktop', 'Desktop'],
    ];
    body.appendChild(
      h(
        'div',
        { class: 'seg' },
        layouts.map(([id, name]) =>
          h(
            'button',
            {
              class: 'opt' + (s.layout === id ? ' on' : ''),
              onclick: () => {
                if (s.layout === id) return;
                s.layout = id;
                app.persist();
                audio.play('click');
                app.layout();
                draw();
              },
            },
            name,
          ),
        ),
      ),
    );
    body.appendChild(
      h('p', { style: 'font-size:15px;color:#9fb0d4' }, `Automatic picks the phone layout on small screens. ${app.phone ? 'The phone layout is on now.' : 'The desktop layout is on now.'}`),
    );
    body.appendChild(h('h3', null, 'Graphics'));
    const graphics: [SaveData['settings']['renderer'], string][] = [
      ['auto', webglAvailable() ? 'WebGL (smoother, cooler)' : 'WebGL (not in this browser)'],
      ['canvas', 'Classic'],
    ];
    body.appendChild(
      h(
        'div',
        { class: 'seg' },
        graphics.map(([id, name]) =>
          h(
            'button',
            {
              class: 'opt' + (s.renderer === id ? ' on' : ''),
              onclick: () => {
                if (s.renderer === id) return;
                s.renderer = id;
                app.persist();
                audio.play('click');
                void app.applyRenderer();
                draw();
              },
            },
            name,
          ),
        ),
      ),
    );
    body.appendChild(h('h3', null, 'Gameplay'));
    body.appendChild(toggle('Hints when I’m stuck, on levels I haven’t beaten yet', s.hints, (v) => (s.hints = v)));
    body.appendChild(toggle('Always show the range of B cells and mast cells', s.showRanges, (v) => (s.showRanges = v)));
    body.appendChild(
      toggle('Battery saver: fewer frames a second and a lower resolution, so the computer runs cooler', s.batterySaver, (v) => {
        s.batterySaver = v;
        app.renderer.setSaver(v);
        app.layout();
      }),
    );
    body.appendChild(
      toggle('Testing mode: unlock all levels', s.unlockAll, (v) => {
        s.unlockAll = v;
        app.refresh();
      }),
    );
    body.appendChild(h('h3', null, 'Other'));
    body.appendChild(
      h(
        'div',
        { class: 'row' },
        h(
          'button',
          {
            class: 'btn small',
            onclick: () => {
              app.save.tutorialDone = {};
              app.persist();
              close();
              app.startLevel('1-1', true);
            },
          },
          'Replay all tutorials',
        ),
        h(
          'button',
          {
            class: 'btn small danger',
            onclick: () => {
              if (!confirmReset) {
                confirmReset = true;
                draw();
                return;
              }
              app.resetProgress();
              close();
            },
          },
          confirmReset ? 'Tap again to erase all stars and memory' : 'Reset progress',
        ),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn', onclick: () => close() }, 'Done'),
      ),
    );
  };
  draw();
}

// ------------------------------------------------------------------ about

export function openAbout(app: App) {
  const body = h(
    'div',
    { class: 'panel modal', style: 'width: 860px' },
    h('h2', null, 'About Immune Defense'),
    h('p', null, 'Your immune system is an army of specialised cells. Some, like neutrophils and macrophages, attack anything foreign straight away (the innate immune system). Others, like B cells and T cells, learn to recognise one specific germ and remember it for years (the adaptive immune system).'),
    h('p', null, 'Every cell in this game behaves the way its real counterpart does: dendritic cells really do carry antigens to lymph nodes, antibodies really do coat germs so phagocytes can swallow them, neutrophils really do burst into sticky DNA nets, killer T cells really do make infected cells self-destruct, and regulatory T cells really do stop the immune system attacking pollen and your own body.'),
    h('p', null, 'Simplifications: real infections take hours or days, cells are far more numerous, and many more signals are involved. The game keeps the core ideas and leaves out the rest.'),
    h('div', { class: 'row', style: 'margin-top:20px' }, h('div', { class: 'spacer' }), h('button', { class: 'btn', onclick: () => back.remove() }, 'Close')),
  );
  const back = modal(app.overlay, body, () => back.remove());
}

// ------------------------------------------------------------------ guide

export function unlockedCells(app: App): CellType[] {
  if (app.save.settings.unlockAll) return CELL_ORDER;
  const set = new Set<CellType>();
  for (const l of LEVELS) if (isUnlocked(app, l.id)) l.roster.forEach((c) => set.add(c));
  return CELL_ORDER.filter((c) => set.has(c));
}

export function unlockedGerms(app: App): GermType[] {
  if (app.save.settings.unlockAll) return GERM_ORDER;
  const set = new Set<GermType>();
  for (const l of LEVELS) if (isUnlocked(app, l.id)) l.germs.forEach((g) => set.add(g));
  return GERM_ORDER.filter((g) => set.has(g));
}

/** A guide entry for something the player has not met yet: dimmed, with where it first appears. */
function lockedEntry(icon: HTMLElement, name: string, lv: (typeof LEVELS)[number] | undefined) {
  return h(
    'div',
    { class: 'entry locked', title: 'Not unlocked yet' },
    icon,
    h('div', null, h('div', { class: 'n' }, name), h('div', { class: 'd' }, lv ? `🔒 Unlocks in level ${lv.id}: ${lv.name}` : '🔒 Coming in a later world')),
  );
}

export function openGuide(app: App, startTab: 'cells' | 'germs' = 'cells', startItem: string | null = null, onClose?: () => void) {
  let tab = startTab;
  let item: string | null = startItem;
  let raf = 0;
  const body = h('div', { class: 'panel modal guide' });
  const back = modal(app.overlay, body, () => close());
  const close = () => {
    cancelAnimationFrame(raf);
    back.remove();
    onClose?.();
  };
  const animate = (canvas: HTMLCanvasElement, kind: 'cell' | 'germ', type: string) => {
    const ctx = canvas.getContext('2d')!;
    const dpr = 2;
    canvas.width = 300 * dpr;
    canvas.height = 300 * dpr;
    const t0 = performance.now();
    const loop = () => {
      const t = (performance.now() - t0) / 1000;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, 300, 300);
      if (kind === 'cell') drawCell(ctx, type as CellType, 150, 150, type === 'dendritic' ? 52 : 70, t, 2.1, { level: 1 });
      else drawGerm(ctx, type as GermType, 160, 150, 52, t, 1.3, { angle: Math.PI });
      raf = requestAnimationFrame(loop);
    };
    loop();
  };
  const draw = () => {
    cancelAnimationFrame(raf);
    clear(body);
    const cells = unlockedCells(app);
    const germs = unlockedGerms(app);
    body.appendChild(
      h(
        'div',
        { class: 'tabs' },
        h('button', { class: 'tab' + (tab === 'cells' ? ' on' : ''), onclick: () => ((tab = 'cells'), (item = null), draw()) }, 'Immune cells'),
        h('button', { class: 'tab' + (tab === 'germs' ? ' on' : ''), onclick: () => ((tab = 'germs'), (item = null), draw()) }, 'Germs and threats'),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn small', onclick: () => close() }, 'Close'),
      ),
    );
    const scroll = h('div', { class: 'scroll' });
    body.appendChild(scroll);
    if (!item) {
      scroll.appendChild(
        h('p', { style: 'margin:0 0 12px;font-size:18px;color:#c9d6f0' }, tab === 'cells' ? 'Tap a cell to see its stats, what it does in your body and how to use it.' : 'Tap a germ to see its stats and how it behaves.'),
      );
      const grid = h('div', { class: 'grid' });
      if (tab === 'cells') {
        for (const c of CELL_ORDER) {
          const d = CELLS[c];
          if (!cells.includes(c)) {
            grid.appendChild(lockedEntry(img(cellIcon(c, 96)), d.name, LEVELS.find((l) => l.roster.includes(c))));
            continue;
          }
          grid.appendChild(
            h(
              'div',
              { class: 'entry', onclick: () => ((item = c), draw()) },
              img(cellIcon(c, 96)),
              h('div', null, h('div', { class: 'n', style: `color:${d.color}` }, d.name), h('div', { class: 'd' }, d.short)),
            ),
          );
        }
      } else {
        for (const g of GERM_ORDER) {
          const d = GERMS[g];
          if (!germs.includes(g)) {
            grid.appendChild(lockedEntry(img(germIcon(g, 96)), d.name, LEVELS.find((l) => l.germs.includes(g))));
            continue;
          }
          grid.appendChild(
            h(
              'div',
              { class: 'entry', onclick: () => ((item = g), draw()) },
              img(germIcon(g, 96)),
              h('div', null, h('div', { class: 'n', style: `color:${d.color}` }, d.name), h('div', { class: 'd' }, d.short)),
            ),
          );
        }
      }
      scroll.appendChild(grid);
      return;
    }
    const list: string[] = tab === 'cells' ? cells : germs;
    const idx = list.indexOf(item);
    const canvas = h('canvas');
    const germImgs = (gs: GermType[], none: string) =>
      gs.length
        ? h('div', { class: 'germ-imgs' }, gs.map((g) => h('figure', null, img(germIcon(g, 96), '', GERMS[g].name), GERMS[g].name)))
        : h('div', { class: 'germ-imgs' }, h('span', { class: 'none' }, none));
    if (tab === 'cells') {
      const d = CELLS[item as CellType];
      scroll.appendChild(
        h(
          'div',
          { class: 'page' },
          h('div', { class: 'left' }, canvas),
          h(
            'div',
            { style: 'flex:1' },
            h('h2', { style: `color:${d.color}` }, d.name),
            h('div', { class: 'one' }, d.short),
            h(
              'div',
              { class: 'sw' },
              h('div', { class: 'strong' }, h('h4', null, 'STRONG AGAINST'), germImgs(d.strong, item === 'helperT' ? 'Support cell: boosts others' : 'Nothing directly')),
              h('div', { class: 'weak' }, h('h4', null, 'WEAK AGAINST'), germImgs(d.weak, 'No special weakness')),
            ),
            h('p', null, h('b', null, 'In your body: '), d.body),
            h('p', null, h('b', null, 'How to use it: '), d.tip),
            h(
              'table',
              { class: 'stats' },
              d.stats.map((s) => h('tr', null, h('td', null, s.label), h('td', null, s.value))),
              d.upgrades.map((u, i) => h('tr', null, h('td', null, `Upgrade ${i + 1}`), h('td', null, `${u.label}: ${u.effect} (${u.cost} ATP)`))),
            ),
          ),
        ),
      );
      animate(canvas, 'cell', item);
    } else {
      const d = GERMS[item as GermType];
      scroll.appendChild(
        h(
          'div',
          { class: 'page' },
          h('div', { class: 'left' }, canvas),
          h(
            'div',
            { style: 'flex:1' },
            h('h2', { style: `color:${d.color}` }, d.name),
            h('div', { class: 'one' }, d.short),
            h('p', null, d.body),
            h('p', { style: 'color:#9fb3d9' }, d.example),
            h('table', { class: 'stats' }, d.stats.map((s) => h('tr', null, h('td', null, s.label), h('td', null, s.value)))),
          ),
        ),
      );
      animate(canvas, 'germ', item);
    }
    body.appendChild(
      h(
        'div',
        { class: 'nav' },
        h('button', { class: 'btn small', onclick: () => ((item = null), draw()) }, '‹ All ' + (tab === 'cells' ? 'cells' : 'germs')),
        h('div', { class: 'spacer' }),
        h('button', { class: 'btn small', disabled: idx <= 0, onclick: () => ((item = list[idx - 1]), draw()) }, '‹ Previous'),
        h('button', { class: 'btn small', disabled: idx >= list.length - 1, onclick: () => ((item = list[idx + 1]), draw()) }, 'Next ›'),
      ),
    );
  };
  draw();
}

export { pips };
