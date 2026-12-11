type Child = Node | string | number | null | undefined | false;
type Props = Record<string, unknown> & { class?: string; style?: string };

/** Minimal element builder: h('div', { class: 'x', onclick: fn }, 'text', child). */
export function h<K extends keyof HTMLElementTagNameMap>(tag: K, props: Props | null = null, ...children: (Child | Child[])[]): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    for (const [k, v] of Object.entries(props)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === 'class') el.className = String(v);
      else if (k === 'style') el.setAttribute('style', String(v));
      else if (k.startsWith('on') && typeof v === 'function') (el as unknown as Record<string, unknown>)[k] = v;
      else if (k === 'html') el.innerHTML = String(v);
      else if (v === true) el.setAttribute(k, '');
      else el.setAttribute(k, String(v));
    }
  }
  const add = (c: Child | Child[]) => {
    if (Array.isArray(c)) c.forEach(add);
    else if (c === null || c === undefined || c === false) return;
    else el.appendChild(typeof c === 'object' ? c : document.createTextNode(String(c)));
  };
  children.forEach(add);
  return el;
}

export function clear(el: HTMLElement) {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function img(src: string, cls = '', alt = '') {
  return h('img', { src, class: cls, alt, draggable: 'false' });
}

export function modal(stage: HTMLElement, content: HTMLElement, onBackdrop?: () => void): HTMLElement {
  const back = h('div', { class: 'modal-back' }, content);
  if (onBackdrop) back.addEventListener('pointerdown', (e) => {
    if (e.target === back) onBackdrop();
  });
  stage.appendChild(back);
  return back;
}

export function pips(level: number, max = 3) {
  const s = h('span', { class: 'pips' });
  for (let i = 0; i < max; i++) s.appendChild(h('span', { class: i < level ? 'on' : 'off' }, '●'));
  return s;
}
