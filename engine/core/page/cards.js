// Cards over the game: pause, settings, the finish, the phone test. Text is
// always set as text, so a game's names can never become part of the page.

const $ = (id) => document.getElementById(id);

export function h(tag, props = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [key, value] of Object.entries(props)) {
    if (key === 'class') el.className = value;
    else if (key.startsWith('on')) el.addEventListener(key.slice(2), value);
    else if (key in el && key !== 'role') el[key] = value;
    else el.setAttribute(key, value);
  }
  el.append(...kids.filter((kid) => kid !== null && kid !== undefined && kid !== false));
  return el;
}

const STAR = 'M12 2.2l3 6.4 7 .9-5.2 4.8 1.4 6.9-6.2-3.4-6.2 3.4 1.4-6.9L2 9.5l7-.9z';
export function starRow(won, delay = 0.35) {
  const row = h('div', { class: 'stars', role: 'img', 'aria-label': `${won} of 3 stars` });
  for (let i = 0; i < 3; i++) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    const path = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    path.setAttribute('d', STAR);
    svg.append(path);
    if (i < won) { svg.setAttribute('class', 'won'); svg.style.animationDelay = `${delay + i * 0.28}s`; }
    row.append(svg);
  }
  return row;
}

/** Won stars bright, the others faint, as plain text. */
export function writeStars(el, won, all) {
  el.replaceChildren(h('b', { textContent: '★'.repeat(won) }), '☆'.repeat(all - won));
  el.setAttribute('aria-label', `${won} of ${all} stars`);
}

let leave = null;
let before = null;

/** Shows one card. `back` runs on Escape; without it the card stays. */
export function openCard(content, { side = false, wide = false, back = null, label } = {}) {
  const cards = $('cards');
  if (cards.hidden) before = document.activeElement;
  const card = h('div', { class: wide ? 'card wide' : 'card', role: 'dialog', 'aria-modal': 'true', 'aria-label': label }, ...content);
  cards.replaceChildren(card);
  cards.className = side ? 'side' : '';
  cards.hidden = false;
  cards.scrollTop = 0;
  for (const id of ['title', 'menu', 'hud']) $(id).inert = true;
  leave = back;
  (card.querySelector('.main') ?? card.querySelector('button'))?.focus({ preventScroll: true });
  return card;
}

export function closeCard() {
  const cards = $('cards');
  if (cards.hidden) return;
  cards.hidden = true;
  cards.replaceChildren();
  for (const id of ['title', 'menu', 'hud']) $(id).inert = false;
  leave = null;
  if (before?.isConnected) before.focus?.({ preventScroll: true });
}

export const cardIsOpen = () => !$('cards').hidden;

addEventListener('keydown', (e) => { if (e.key === 'Escape' && leave) { e.stopImmediatePropagation(); leave(); } }, true);

/** Copies text, also where the page has no right to the clipboard. */
export async function copyText(text, field) {
  try { await navigator.clipboard.writeText(text); return true; } catch { /* try the old way */ }
  field?.focus();
  field?.select?.();
  try { return document.execCommand('copy'); } catch { return false; }
}
