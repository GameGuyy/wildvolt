// The one card, or screen, that lies over the game: pause, settings, the finish, the phone test.

const $ = (id) => document.getElementById(id);
const UNDER = ['title', 'menu', 'hud'];

export class Cards {
  constructor(screens) {
    this.screens = screens;
    this.leave = null;
    addEventListener('keydown', (e) => { if (e.key === 'Escape' && this.leave) { e.stopImmediatePropagation(); this.leave(); } }, true);
  }

  get isOpen() { return !$('cards').hidden; }

  /**
   * Shows a screen: `build` and `press` as in Screens.draw. `back` runs on Escape; without it the card stays.
   * `name` is the screen's name in the game's `screen` blocks.
   */
  open(build, { name = 'card', press = {}, back = null, label }) {
    const el = $('cards');
    if (el.hidden) this.before = document.activeElement;
    else this.screens.drop('cards');
    el.hidden = false;
    el.scrollTop = 0;
    el.setAttribute('aria-label', label);
    this.screens.draw(name, build, { into: 'cards', press });
    for (const id of UNDER) $(id).inert = true;
    this.leave = back;
    (el.querySelector('.main') ?? el.querySelector('button'))?.focus({ preventScroll: true });
  }

  /** Draws the open card again, after what it shows has changed. */
  again() { if (this.isOpen) this.screens.write('cards'); }

  close() {
    const el = $('cards');
    if (el.hidden) return;
    el.hidden = true;
    this.screens.drop('cards');
    for (const id of UNDER) $(id).inert = false;
    this.leave = null;
    if (this.before?.isConnected) this.before.focus?.({ preventScroll: true });
  }
}

/** Copies text, also where the page has no right to the clipboard. */
export async function copyText(text, field) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the old way */ }
  field?.focus();
  field?.select?.();
  try { return document.execCommand('copy'); } catch { return false; }
}
