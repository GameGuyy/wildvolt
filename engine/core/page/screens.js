// Puts screens on the page: takes the parts of a screen, lets the shared solver place them, and keeps the elements in
// step. Text is always set as text, so a game's names can never become part of the page.

import { isTall, Layout, openMiddle, placeParts, reachOf, TOUCH, unitFor } from '../ui/layout.mjs';
import { dialMiddle, iconOf, inkOf, needleAngle, shapesOf } from '../ui/paint.mjs';
import { startScreen } from '../ui/parts.mjs';
import { heldAs, tuned } from '../ui/tune.mjs';
import { marks, poly } from '../ui/lines.mjs';
import { largerOn, paletteOf, PLAIN } from '../ui/style.mjs';
import { answer, comeIn } from './motion.js';

const $ = (id) => document.getElementById(id);
const SYSTEM = 'Bahnschrift, "DIN Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';
const FAMILY = { display: `wv-display, ${SYSTEM}`, text: `wv-text, ${SYSTEM}` };

const pen = document.createElement('canvas').getContext('2d');
let widths = new Map();
/** The width of a text of size 1. */
function measure(face, text) {
  const key = face + text;
  if (!widths.has(key)) {
    pen.font = `100px ${FAMILY[face]}`;
    pen.fontKerning = 'none';
    widths.set(key, pen.measureText(text).width / 100);
  }
  return widths.get(key);
}

// ---- Shapes as SVG ----

let paints = 0;
function painted(list) {
  let defs = '';
  const paint = (fill) => {
    if (typeof fill === 'string') return fill;
    const id = `wvp${paints++}`;
    defs += `<linearGradient id="${id}" gradientUnits="userSpaceOnUse" x1="${fill.from[0]}" y1="${fill.from[1]}" x2="${fill.to[0]}" y2="${fill.to[1]}">${fill.stops.map(([at, colour]) => `<stop offset="${at}" stop-color="${colour}"/>`).join('')}</linearGradient>`;
    return `url(#${id})`;
  };
  const paths = list.map(({ d, fill, stroke, width = 1, alpha = 1 }) => `<path d="${marks(d)}" fill="${fill ? paint(fill) : 'none'}"${stroke ? ` stroke="${paint(stroke)}" stroke-width="${width.toFixed(1)}"` : ''}${alpha < 1 ? ` opacity="${alpha}"` : ''}/>`).join('');
  return defs + paths;
}

/** The full part of a bar, from 0 to 1. */
export const setBar = (el, value) => { if (el) el.lastElementChild.style.clipPath = `inset(-3px ${Math.round((1 - value) * 1000) / 10}% -3px -3px)`; };
/** The needle of a dial, from 0 to 1. */
export const setNeedle = (el, value) => { if (el) el.lastElementChild.style.transform = `rotate(${needleAngle(value, el.dataset.half === '1')}deg)`; };

export class Screens {
  /** `style` and `places` are what the game was compiled with; without them the page is plain. */
  constructor(game) {
    const { style = PLAIN, screens = {}, title, words } = game;
    this.game = game;
    this.now = tuned(game);
    this.style = { ...style, own: style.accent };
    this.asked = screens;
    this.title = title;
    this.words = words;
    this.shown = new Map(); // name: { build, press, el, placed, kept }
    this.glow = '#35e0ff';
    this.p = paletteOf(style, this.glow);
    Object.assign(document.body.dataset, { motion: style.motion, surface: style.surface });
    addEventListener('resize', () => this.again());
    this.answers();
    // The letters are in the file, but the browser takes a moment to read them.
    this.lettered = style.letters === 'none' ? Promise.resolve() : Promise.all(['wv-display', 'wv-text'].map((name) => document.fonts.load(`20px ${name}`))).catch(() => {}).then(() => { widths = new Map(); this.again(); });
  }

  /** The bright colour of the place, for a style without one of its own. */
  paint(glow) {
    if (glow === this.glow && this.painted) return;
    this.painted = true;
    this.glow = glow;
    this.p = paletteOf(this.style, glow);
    const css = document.documentElement.style;
    css.setProperty('--glow', this.p.accent);
    css.setProperty('--on-glow', this.p.onAccent);
    this.again();
  }

  /** What the player chose counts from now on, also for the screens that are shown. Gives what counts: see core/ui/tune.mjs. */
  tune(settings) {
    const { accent } = this.now;
    this.now = tuned(this.game, settings);
    this.style = { ...this.style, accent: this.now.accent };
    if (this.now.accent !== accent) { this.painted = false; this.paint(this.glow); } else this.again();
    return this.now;
  }

  /** What the builders of screens get to know. */
  about(name) {
    const [w, h] = [innerWidth, innerHeight];
    const { arrange, usual: places = {} } = this.asked[name] ?? {};
    const { see, feel } = this.now;
    return { style: this.style, words: this.words, see, near: 1 / feel.far, p: this.p, w, h, tall: isTall(w, h), unit: unitFor(w, h), glow: this.glow, arrange, places };
  }

  /** Draws one tree into `el`, which is no part of a screen, in the middle and `top(w, h, about)` points from the top. */
  sign(el, build, top) {
    const about = this.about('');
    const node = { ...build(about), cls: 'part' };
    const layout = new Layout(this.style, about.unit, measure);
    const [w, h] = layout.size(node, about.w - 28);
    layout.put(node, Math.round((about.w - w) / 2), Math.round(top(w, h, about)), w, h);
    const one = el.sign ??= { kept: new Map() };
    one.about = about;
    const wanted = new Set();
    this.node(one, wanted, node, el, 'sign', 0, 0, []);
    for (const [key, kid] of one.kept) if (!wanted.has(key)) { kid.remove(); one.kept.delete(key); }
  }

  /** What a phone keeps for its camera: [top, right, bottom, left]. */
  notch() {
    const css = getComputedStyle(document.documentElement);
    return ['top', 'right', 'bottom', 'left'].map((side) => parseFloat(css.getPropertyValue(`--safe-${side}`)) || 0);
  }

  /**
   * Draws a screen into the section of the page `into`. `build(about)` gives { shade, parts }; `press` is
   * { name: what to do }. A box with an id keeps its element for as long as the screen is shown, others for as long as
   * their place in the tree is the same. `quiet`: it does not come in.
   */
  draw(name, build, { press = {}, into = name, quiet = false } = {}) {
    const el = $(into);
    const was = this.shown.get(into);
    const fresh = was?.name !== name;
    this.shown.set(into, { name, build, press, el, kept: fresh ? new Map() : was.kept });
    if (fresh) el.replaceChildren(...el.querySelectorAll(':scope > noscript'));
    if (!el.onclick) { el.onclick = (e) => this.pressed(into, e); el.onpointerdown = (e) => this.touched(e); }
    this.write(into);
    if (!quiet && !el.hidden) this.comeIn(into);
  }

  /** Every button of the page answers a finger as the style moves, also those that a section wrote by hand. */
  answers() {
    document.addEventListener('pointerdown', ({ target, pointerId }) => {
      const button = target.closest?.('button');
      if (!button || button.disabled) return;
      const now = this.answer = answer(button, this.style.motion);
      const ways = ['pointerup', 'pointercancel'];
      const up = (e) => { if (e.pointerId !== pointerId) return; ways.forEach((way) => removeEventListener(way, up, true)); now.up(); };
      ways.forEach((way) => addEventListener(way, up, true));
    }, true);
  }

  /** A button that is still sliding in may be gone from under the finger before it is lifted. It was pressed all the same, unless the finger was pulled away. */
  touched({ target, clientX, clientY }) {
    const button = target.closest('[data-press]');
    this.sliding = button?.closest('.part')?.getAnimations?.().length ? { button, x: clientX, y: clientY } : null;
  }

  /** The button of a click: the one under it, or the one that slid away from it. */
  buttonOf({ target, clientX, clientY }) {
    const { button, x, y } = this.sliding ?? {};
    return target.closest('[data-press]') ?? (Math.hypot(clientX - x, clientY - y) < TOUCH / 2 ? button : null);
  }

  pressed(into, e) {
    const button = this.buttonOf(e);
    this.sliding = null;
    if (!button || button.disabled) return;
    const [name, ...more] = button.dataset.press.split(':');
    this.shown.get(into)?.press[name]?.(...more);
    this.answer?.keep();
  }

  drop(into) { const one = this.shown.get(into); if (one) { one.el.replaceChildren(); one.kept = new Map(); this.shown.delete(into); } }

  again() { for (const into of this.shown.keys()) this.write(into); }

  comeIn(into) {
    const { placed } = this.shown.get(into);
    comeIn(this.style.motion, placed.parts.filter(({ el, node }) => el && !node.hide).map(({ el, box, node, held, after }) => ({ el, box, held, after, tilt: node.tilt })), innerWidth, innerHeight);
  }

  /** The start, before and after everything is loaded. */
  start(ready, press) {
    this.draw('start', (about) => startScreen(about, { title: this.title, ready }), { into: 'title', press: { start: press }, quiet: !ready });
  }

  /** Where a part of a screen is now. */
  boxOf(into, part) { return this.shown.get(into).placed.parts.find(({ name }) => name === part)?.box ?? [0, 0, 0, 0]; }

  /** The middle of what a screen leaves free, from 0 to 1 each way. */
  middle(into, high) { const one = this.shown.get(into); return one ? one.middle ??= openMiddle(one.placed.taken, innerWidth, innerHeight, high) : [0.5, 0.5]; }

  write(into) {
    const one = this.shown.get(into);
    const about = this.about(one.name);
    const { shade, parts, keep, smallest } = one.build(about);
    const layout = new Layout(this.style, about.unit, measure, largerOn(one.name, this.style));
    one.placed = placeParts(layout, heldAs(parts, this.now), { w: about.w, h: about.h, safe: this.notch(), keep, smallest });
    one.middle = null;
    one.about = about;
    const wanted = new Set();
    const list = [];
    const back = this.element(one, wanted, '-', 'div');
    back.className = 'shade';
    const css = shade ? `linear-gradient(${shade.way === 'down' ? 180 : 90}deg,${shade.stops.map(([at, much]) => `rgba(6,8,14,${much}) ${at * 100}%`)})` : 'none';
    if (back.was !== css) back.style.background = back.was = css;
    list.push(back);
    for (const part of one.placed.parts) {
      let [ox, oy] = [0, 0];
      let holder = null;
      if (part.held) {
        const [x, y, w, h] = reachOf(part.box, about.w, about.h);
        holder = this.element(one, wanted, `${part.name}~`, 'div', part.held);
        holder.className = 'zone';
        this.at(holder, [x, y, w, h]);
        [ox, oy] = [x, y];
      }
      const el = this.element(one, wanted, part.name, part.node.tag ?? 'div');
      this.node(one, wanted, part.node, el, part.name, ox, oy, []);
      el.classList.add('part', part.name);
      part.el = el;
      if (holder) { this.fill(holder, [el]); list.push(holder); } else list.push(el);
    }
    // What is held lies under the buttons that are pressed once.
    list.sort((a, b) => (b.className === 'zone') - (a.className === 'zone') || (b === back) - (a === back));
    this.fill(one.el, [back, ...list.filter((el) => el !== back)], true);
    for (const [key, el] of one.kept) if (!wanted.has(key)) { el.remove(); one.kept.delete(key); }
  }

  /** The element kept under `key`, or a new one. */
  element({ kept }, wanted, key, tag, id) {
    wanted.add(key);
    let el = kept.get(key);
    if (el?.localName !== tag) {
      el = document.createElement(tag);
      if (tag === 'button') el.type = 'button';
      if (id) el.id = id;
      kept.set(key, el);
    }
    return el;
  }

  /** Makes `list` the children of `el`, touching only what is not in its place. */
  fill(el, list, more = false) {
    list.forEach((kid, i) => { if (el.children[i] !== kid) el.insertBefore(kid, el.children[i] ?? null); });
    if (!more) while (el.children.length > list.length) el.lastElementChild.remove();
  }

  at(el, [x, y, w, h]) {
    const css = `${x.toFixed(1)}px,${y.toFixed(1)}px,${w.toFixed(1)},${h.toFixed(1)}`;
    if (el.placedAt === css) return;
    el.placedAt = css;
    Object.assign(el.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` });
  }

  svg(one, wanted, key, shapes, name = '') {
    let el = one.kept.get(key);
    if (!el) { el = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); el.setAttribute('aria-hidden', 'true'); one.kept.set(key, el); }
    wanted.add(key);
    const text = JSON.stringify(shapes);
    if (el.was !== text) { el.was = text; el.innerHTML = painted(shapes); }
    if (name) el.setAttribute('class', name);
    return el;
  }

  /** Writes one box into `el`, whose parent has its corner at `ox`, `oy`; and what is in it. */
  node(one, wanted, node, el, key, ox, oy, skins) {
    const { about } = one;
    const [x, y, w, h] = node.box;
    this.at(el, [x - ox, y - oy, w, h]);
    if (node.id) el.id = node.id;
    const name = [node.cls, node.press ? 'press' : '', node.text !== undefined ? 'text' : '', node.other ? 'other' : ''].filter(Boolean).join(' ');
    if (el.named !== name) el.className = el.named = name;
    el.hidden = Boolean(node.hide);
    if (el.tilt !== node.tilt) { el.tilt = node.tilt; el.style.transform = node.tilt ? `rotate(${node.tilt}deg)` : ''; }
    if (node.after !== undefined) el.style.animationDelay = `${node.after}s`;
    if (node.press) el.dataset.press = node.press;
    if (el.localName === 'button') el.disabled = Boolean(node.off);
    for (const [k, v] of Object.entries(node.attr ?? {})) if (el.getAttribute(k) !== v) el.setAttribute(k, v);
    const own = node.skin ? [...skins, node] : skins;
    if (node.text !== undefined) { this.text(node, el, own, about); return; }
    if (node.kind === 'field') { this.field(node, el, about); return; }
    if (node.kind === 'canvas') { this.canvas(one, wanted, node, el, key); return; }
    const kids = [];
    const drawn = shapesOf(node, about);
    if (drawn.back) kids.push(this.svg(one, wanted, `${key}/b`, drawn.back, drawn.lit ? 'idle' : ''));
    if (drawn.lit) kids.push(this.svg(one, wanted, `${key}/l`, drawn.lit, 'lit'));
    if (drawn.icon) {
      const ink = inkOf(node, own, about);
      const pad = own.at(-1)?.skin === 'pad';
      kids.push(this.svg(one, wanted, `${key}/i`, iconOf(node, about.style, ink), pad ? 'idle' : ''));
      if (pad) kids.push(this.svg(one, wanted, `${key}/j`, iconOf(node, about.style, { colour: about.p.onAccent }), 'lit'));
    }
    drawn.stars?.forEach((shapes, i) => {
      const star = this.svg(one, wanted, `${key}/s${i}`, shapes, i < node.won ? 'won' : '');
      star.style.transformOrigin = `${((i + 0.5) * w) / node.all}px ${h / 2}px`;
      star.style.animationDelay = `${(node.after ?? 0) + i * (node.each ?? 0)}s`;
      kids.push(star);
    });
    if (drawn.front) { kids.push(this.svg(one, wanted, `${key}/f`, drawn.front)); }
    if (drawn.needle) {
      const needle = this.svg(one, wanted, `${key}/n`, drawn.needle, 'needle');
      needle.style.transformOrigin = dialMiddle(w, h, node.half).map((v) => `${v}px`).join(' ');
      el.dataset.half = node.half ? '1' : '';
      kids.push(needle);
    }
    if (drawn.ring) kids.push(this.ring(one, wanted, `${key}/r`, drawn.ring));
    // Boxes that only hold others together need no element.
    const inside = (list, path, around) => list.forEach((kid, i) => {
      // What has a name keeps its element wherever it stands: other code may hold on to it.
      const at = kid.id ? `#${kid.id}` : `${path}.${i}`;
      const needed = kid.skin || kid.id || kid.tag || kid.kind || kid.text !== undefined || kid.tilt || kid.cls || kid.line || kid.hide !== undefined;
      if (!needed) { inside(kid.kids ?? [], at, around); return; }
      const child = this.element(one, wanted, at, kid.kind === 'canvas' ? 'canvas' : kid.kind === 'field' ? 'textarea' : kid.tag ?? (kid.text !== undefined ? 'span' : 'div'));
      this.node(one, wanted, kid, child, at, x, y, around);
      kids.push(child);
    });
    inside(node.kids ?? [], key, own);
    this.fill(el, kids);
    if (drawn.front && el.value0 !== node.value) { el.value0 = node.value; setBar(el, node.value); }
    if (drawn.needle && el.value0 !== node.value) { el.value0 = node.value; setNeedle(el, node.value); }
  }

  text(node, el, skins, about) {
    const { colour, halo } = inkOf(node, skins, about);
    const { look, px, high, said, align = 'start', cls } = node;
    const css = `font:${px.toFixed(2)}px/${high}px ${FAMILY[look.face]};letter-spacing:${look.track}em;color:${colour};text-align:${align}`;
    if (el.css !== css) { el.css = css; const { left, top, width, height, transform, animationDelay } = el.style; el.style.cssText = css; Object.assign(el.style, { left, top, width, height, transform, animationDelay }); }
    if (cls || halo) el.classList.toggle('halo', Boolean(halo));
    const words = said.join('\n');
    if (node.cut) el.setAttribute('aria-label', node.text); else if (!node.attr?.['aria-label']) el.removeAttribute('aria-label');
    if (el.words !== words) { el.words = words; el.textContent = words; }
  }

  field(node, el, about) {
    const { p, style } = about;
    el.classList.add('line');
    Object.assign(el.style, { background: style.surface === 'glass' ? '#05070c' : '#ffffff', color: style.surface === 'glass' ? '#ffffff' : '#14181f', borderColor: p.edge });
    el.readOnly = Boolean(node.fixed);
    el.placeholder = node.empty ?? '';
    el.spellcheck = false;
    if (el.given !== node.value) { el.given = node.value; el.value = node.value ?? ''; }
  }

  canvas(one, wanted, node, el) {
    const size = [node.box[2], node.box[3]].map((v) => Math.round(v * Math.min(2, devicePixelRatio)));
    if (el.width !== size[0] || el.height !== size[1]) [el.width, el.height] = size;
    el.setAttribute('aria-hidden', 'true');
  }

  /** How full something is, as a ring: `run`, whose dashes the section sets, and `mark`. Both stay the same elements. */
  ring(one, wanted, key, { line, width, full, mark }) {
    const el = this.svg(one, wanted, key, [], 'ring');
    if (!el.firstChild) el.innerHTML = '<path class="mark" pathLength="100"/><path class="run" pathLength="100"/>';
    [mark, full].forEach((stroke, i) => {
      for (const [name, value] of Object.entries({ d: marks(poly(line, true)), stroke, 'stroke-width': width })) el.children[i].setAttribute(name, value);
    });
    return el;
  }
}
