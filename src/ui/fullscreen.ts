import { h, modal } from './dom';

// Playing full screen on a phone. Android browsers can go full screen from a button; iPhones
// can't, but the game opens full screen when started from an icon on the home screen
// (see the web app manifest and the apple-mobile-web-app tags in index.html).

/** True when the game was opened from a home screen icon, so there is no browser bar to hide. */
export function isStandalone(): boolean {
  return (
    matchMedia('(display-mode: fullscreen), (display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true
  );
}

export function isFullscreen(): boolean {
  return !!document.fullscreenElement;
}

/** Whether to offer the full screen button: only on touch screens that still show a browser bar. */
export function offerFullscreen(): boolean {
  // (a browser in full screen also reports display-mode fullscreen, so check that first)
  return matchMedia('(pointer: coarse)').matches && (isFullscreen() || !isStandalone());
}

export function fullscreenLabel(): string {
  return isFullscreen() ? '⛶  Leave full screen' : '⛶  Full screen';
}

/** Goes full screen where the browser allows it, and otherwise explains how to add the game to the home screen. */
export function toggleFullscreen(stage: HTMLElement) {
  if (document.fullscreenEnabled) {
    if (isFullscreen()) void document.exitFullscreen().catch(() => {});
    else
      void document.documentElement
        .requestFullscreen({ navigationUI: 'hide' })
        // the game plays sideways on phones, so hold it there where the browser allows (Android)
        .then(() => (screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
        .catch(() => {
          if (!isFullscreen()) showHomeScreenHelp(stage);
        });
    return;
  }
  showHomeScreenHelp(stage);
}

function showHomeScreenHelp(stage: HTMLElement) {
  const body = h(
    'div',
    { class: 'panel modal', style: 'width: 620px' },
    h('h2', null, 'Play full screen'),
    h('p', null, 'This browser can’t hide its bar from inside the game, but the game opens full screen from your home screen.'),
    h('p', null, h('b', null, 'iPhone or iPad: '), 'tap the Share button, then ', h('b', null, 'Add to Home Screen'), '.'),
    h('p', null, h('b', null, 'Android: '), 'open the browser menu, then ', h('b', null, 'Add to Home screen'), ' or ', h('b', null, 'Install app'), '.'),
    h('p', null, 'Then start the game from its new icon.'),
    h('div', { class: 'row', style: 'margin-top:20px' }, h('div', { class: 'spacer' }), h('button', { class: 'btn', onclick: () => back.remove() }, 'Close')),
  );
  const back = modal(stage, body, () => back.remove());
}

// keep any full screen button's label in step when the player leaves full screen with the back gesture
document.addEventListener('fullscreenchange', () => {
  document.querySelectorAll<HTMLElement>('.fs-btn').forEach((b) => (b.textContent = fullscreenLabel()));
});
