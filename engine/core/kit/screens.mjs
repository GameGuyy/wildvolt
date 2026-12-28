// The screens of a game as pictures, drawn without a browser with the page's own layout, shapes and letters, and what is
// wrong with them.
import { isTall, Layout, placeParts, reachOf, SWIPE, TOUCH, unitFor, walk } from '../ui/layout.mjs';
import { dialMiddle, iconOf, inkOf, needleAngle, shapesOf } from '../ui/paint.mjs';
import { partOf, poly } from '../ui/lines.mjs';
import { heldAs, tuned } from '../ui/tune.mjs';
import { contrast, largerOn, paletteOf, READABLE } from '../ui/style.mjs';
import { Painting } from './draw.mjs';
import { fontsFor, measurer } from './fonts.mjs';
import { missingIn, stemOf } from './letters.mjs';
import { png } from './picture.mjs';

/** The two ways to hold a phone. */
export const SIZES = { wide: [800, 360], tall: [360, 800] };
/** What screens are judged on: those, and small phones. */
export const JUDGED = [...Object.values(SIZES), [667, 320], [360, 640]];

/** Places the parts of one screen: { name, about, shade, placed }. `build` and `asked` are as for the page's Screens, `settings` what a player chose. */
export function placeScreen(game, name, build, [w, h], glow, settings) {
  const now = tuned(game, settings);
  const style = { ...game.style, own: game.style.accent, accent: now.accent };
  const asked = game.screens[name];
  const about = { style, words: game.words, see: now.see, near: 1 / now.feel.far, p: paletteOf(style, glow), w, h, tall: isTall(w, h), unit: unitFor(w, h), arrange: asked?.arrange, places: asked?.usual ?? {} };
  const { shade, parts, keep, smallest } = build(about);
  return { name, about, shade, keep, placed: placeParts(new Layout(style, about.unit, measurer(fontsFor(style)), largerOn(name, style)), heldAs(parts, now), { w, h, keep, smallest }) };
}

// ---- Drawing ----

const cutAt = (painting, [x0, y0, x1, y1], draw) => { painting.clip = [x0, y0, x1, y1]; draw(); painting.clip = null; };

function drawNode(painting, node, skins, about, fonts) {
  if (node.hide || node.other) return;
  const [x, y, w, h] = node.box;
  if (node.tilt) painting.turn((node.tilt * Math.PI) / 180, node.box);
  const own = node.skin ? [...skins, node] : skins;
  const paint = (list) => list?.forEach((shape) => painting.shape(shape, x, y));
  if (node.text !== undefined) {
    const { colour, halo } = inkOf(node, own, about);
    const { look, px, high, said, align = 'start' } = node;
    said.forEach((line, i) => {
      const wide = [...line].reduce((sum, sign) => sum + (fonts[look.face].signs.get(sign.codePointAt(0))?.wide ?? 600) / 1000 + look.track, 0) * px;
      const left = align === 'center' ? (w - wide) / 2 : align === 'end' ? w - wide : 0;
      painting.text(fonts[look.face], line, x + left, y + i * high, high, px, look.track, colour, { halo: halo && { colour: halo, width: 1.6, alpha: 0.55 } });
    });
  }
  const drawn = shapesOf(node, about);
  paint(drawn.back);
  if (drawn.icon) paint(iconOf(node, about.style, inkOf(node, own, about)));
  drawn.stars?.forEach(paint);
  if (drawn.front) cutAt(painting, [x - 3, y - 3, x + w * node.value, y + h + 3], () => paint(drawn.front));
  if (drawn.needle) {
    const [cx, cy] = dialMiddle(w, h, node.half);
    painting.turn((needleAngle(node.value, node.half) * Math.PI) / 180, [x + cx, y + cy, 0, 0]);
    paint(drawn.needle);
    painting.back();
  }
  if (drawn.ring && node.value > 0.01) paint([{ d: poly(partOf(drawn.ring.line, node.value), true), stroke: drawn.ring.full, width: drawn.ring.width }]);
  node.dots?.({ paint, w, h, about });
  node.kids?.forEach((kid) => drawNode(painting, kid, own, about, fonts));
  if (node.tilt) painting.back();
}

/** One screen over `behind`, { width, height, bytes } of any size, as { width, height, bytes }. `between`: shapes that lie on the game, under the screen. */
export function drawScreen({ about, shade, placed }, behind, scale = 1, between = []) {
  const { w, h, style } = about;
  const painting = new Painting(w, h, scale);
  spread(behind, painting);
  for (const shape of between) painting.shape(shape);
  if (shade) {
    const [x, y] = shade.way === 'down' ? [0, h] : [w, 0];
    painting.shape({ d: ['M', 0, 0, 'L', w, 0, 'L', w, h, 'L', 0, h, 'Z'], fill: { from: [0, 0], to: [x, y], stops: shade.stops.map(([at, much]) => [at, '#06080e', much]) } });
  }
  const fonts = fontsFor(style);
  // As on the page, what is held lies under what is pressed once.
  for (const { node } of [...placed.parts].sort((a, b) => Boolean(b.held) - Boolean(a.held))) drawNode(painting, node, [], about, fonts);
  return { width: painting.width, height: painting.height, bytes: painting.pixels };
}

/** Fills a painting with a picture of another size, smoothly. */
function spread({ width, height, bytes }, { width: w, height: h, pixels }) {
  const [kx, ky] = [width / w, height / h];
  for (let y = 0; y < h; y++) {
    const fy = Math.min(height - 1, Math.max(0, (y + 0.5) * ky - 0.5));
    const [y0, ty] = [Math.floor(fy), fy % 1];
    const y1 = Math.min(height - 1, y0 + 1);
    for (let x = 0; x < w; x++) {
      const fx = Math.min(width - 1, Math.max(0, (x + 0.5) * kx - 0.5));
      const [x0, tx] = [Math.floor(fx), fx % 1];
      const x1 = Math.min(width - 1, x0 + 1);
      for (let c = 0; c < 3; c++) {
        const top = bytes[(y0 * width + x0) * 3 + c] * (1 - tx) + bytes[(y0 * width + x1) * 3 + c] * tx;
        const low = bytes[(y1 * width + x0) * 3 + c] * (1 - tx) + bytes[(y1 * width + x1) * 3 + c] * tx;
        pixels[(y * w + x) * 3 + c] = top * (1 - ty) + low * ty;
      }
    }
  }
}

/** Pictures of the same size side by side, `columns` in a row, each with its name over it. */
export function screenSheet(pictures, columns) {
  const [gap, label] = [10, 24];
  const { width, height } = pictures[0];
  const rows = Math.ceil(pictures.length / columns);
  const sheet = new Painting(columns * (width + gap) + gap, rows * (height + gap + label) + gap);
  sheet.box(0, 0, sheet.width, sheet.height, '#1c2029');
  const font = fontsFor({ letters: 'narrow', slant: false }).text;
  pictures.forEach(({ name, bytes }, i) => {
    const [x, y] = [gap + (i % columns) * (width + gap), gap + Math.floor(i / columns) * (height + gap + label)];
    sheet.text(font, name, x, y, label - 4, 18, 0.01, '#ffce40');
    for (let row = 0; row < height; row++) bytes.copy(sheet.pixels, ((y + label + row) * sheet.width + x) * 3, row * width * 3, (row + 1) * width * 3);
  });
  return png(sheet.width, sheet.height, sheet.pixels);
}

// ---- What is wrong ----

const list = (names) => names.map((name) => name.replaceAll('_', ' ')).join(' and ');
/** Text on the game itself needs strokes of this many points: thinner ones vanish before windows and a crowd. */
const STROKE = 1.3;

/**
 * What is wrong with one screen: { part, key, text, note, once }[], the same words for both ways to hold a phone. `key`
 * is the line of the game that decides about it: 'style accent', 'words race', 'screen playing speed', 'game', 'car Comet'. `note`: it
 * is only told, not wrong. `once`: findings with the same one are the same, on whatever screen.
 */
export function screenFindings({ name, about, keep, placed }) {
  const found = [];
  const say = (part, key, text, more) => found.push({ part, key, text, ...more });
  const { w, h, tall, words } = about;
  /** The line of the game's own word that a text is. */
  const wordKey = (text) => { const key = Object.keys(words).find((one) => words[one] === text); return key && `words ${key}`; };
  const held = `${Math.min(w, h) < 360 || Math.max(w, h) < 700 ? 'a small phone' : 'the phone'} is held ${tall ? 'upright' : 'sideways'}`;
  /**
   * The part whose line can help: of these the one that the author placed, or the one placed in the same column that
   * has pushed them away from their edge.
   */
  const blame = (names) => {
    const those = placed.parts.filter((part) => names.includes(part.name));
    const [x, y, pw] = those[0].box;
    const way = /bottom/.test(String(those[0].place)) ? -1 : 1;
    const pushing = placed.parts.filter((part) => part.asked && (y - part.box[1]) * way > 0 && part.box[0] < x + pw && x < part.box[0] + part.box[2]);
    return those.find((part) => part.asked) ?? pushing.sort((a, b) => (b.box[1] - a.box[1]) * way)[0] ?? those[0];
  };
  const keyOf = (part) => part.from ?? (part.asked ? `screen ${name} ${part.name}` : `screen ${name}`);
  /** What can be done about a part that is in the way. */
  const advice = (part) => (part.wants === 'L' ? `Give ${list([part.name])} the size M, or another place` : part.size === 'S' ? `Give ${list([part.name])} another place` : `Give ${list([part.name])} another place, or the size S`);

  for (const { parts, with: other } of placed.clashes) {
    const part = blame([...parts, ...other]);
    const what = other.length ? `${list(parts)} and ${list([...new Set(other)])} lie on each other` : `${list(parts)} do${parts.length > 1 ? '' : 'es'} not fit on the screen`;
    say(part.name, keyOf(part), `${what} when ${held}. ${advice(part)}`);
  }
  if (keep) {
    const [fx, fy, fw, fh] = keep.box.map((v, i) => v * (i % 2 ? h : w));
    const over = placed.parts.filter(({ box: [x, y, pw, ph] }) => Math.min(x + pw, fx + fw) - Math.max(x, fx) > fw * 0.3 && Math.min(y + ph, fy + fh) - Math.max(y, fy) > fh * 0.25);
    if (over.length) {
      const part = blame(over.map((one) => one.name));
      say(part.name, keyOf(part), `${list(over.map((one) => one.name))} cover${over.length > 1 ? '' : 's'} ${keep.what} when ${held}. ${advice(part)}`);
    }
  }
  const pads = placed.parts.filter((part) => part.held);
  if (pads.length === 2) {
    const [a, b] = pads.map((part) => reachOf(part.box, w, h));
    if (a[0] === b[0]) { const moved = pads.find((part) => part.asked) ?? pads[0]; say(moved.name, `screen ${name} ${moved.name}`, `${list(pads.map((part) => part.name))} are under the same thumb when ${held}. Put one at bottom_left and one at bottom_right`); }
  }
  for (const part of placed.parts) {
    const key = keyOf(part);
    const [bx, by, bw, bh] = part.box;
    if ((part.asked || part.from) && part.wants && part.size !== part.wants) {
      say(part.name, key, part.off ? `${list([part.name])} is ${part.wants}, which would touch ${keep.what}, and there is only room for ${part.size} when ${held}. ${advice(part)}`
        : `${list([part.name])} is ${part.wants} but there is only room for ${part.size} when ${held}`, { note: !part.off });
    }
    if (part.way && part.asked) say(part.name, key, `${list([part.name])} makes way for ${list([part.way])}, which a thumb holds in the same corner`, { note: true, once: `way ${part.name}` });
    if (part.held && (bx < SWIPE - 1 || bx + bw > w - SWIPE + 1)) say(part.name, key, `${list([part.name])} is so near the edge that a swipe would leave the game`);
    if (bx < -1 || by < -1 || bx + bw > w + 1 || by + bh > h + 1) say(part.name, key, `${list([part.name])} is cut off by the edge of the screen when ${held}`);
    for (const [node, above] of walk(part.node)) {
      if (node.hide || above.some((box) => box.hide)) continue;
      if (node.press && (node.box[2] < TOUCH - 0.5 || node.box[3] < TOUCH - 0.5)) say(part.name, key, `the button ${node.press} is smaller than a finger needs (44)`);
      if (node.text === undefined) continue;
      const from = (node.cut && part.wants === 'L' ? key : null) ?? node.from ?? wordKey(node.text) ?? key;
      // Where a time has no room, a word beside it is too long.
      const beside = node.cut && !node.from && !wordKey(node.text) ? longestIn(above.at(-1), wordKey) : null;
      for (const one of textFindings(node, [...above, node].filter((box) => box.skin), about, held, { beside, large: part.wants === 'L' && part.name })) say(part.name, one.key ?? (beside ? wordKey(beside) : from), one.text, one);
    }
  }
  return found.map(({ part, key, text, note, once }) => ({ part, key, text, note, once }));
}

/** The longest of the game's own words in a box, or null. */
const longestIn = (box, wordKey) => [...(box ? walk(box) : [])].map(([{ text }]) => text).filter((text) => text !== undefined && wordKey(text)).sort((a, b) => b.length - a.length)[0] ?? null;

/** What is wrong with one text: { key, text, note, once }[]. `key` is left out where the text itself is to be changed. */
function* textFindings(node, skins, about, held, { beside, large }) {
  const { style } = about;
  const words = JSON.stringify(String(node.text));
  const font = fontsFor(style)[node.look.face];
  const help = large ? `Give ${large} the size M` : beside ? `Make ${JSON.stringify(beside)} beside it shorter` : 'Use a shorter text';
  if (node.cut && !node.short) yield { text: `${words} is cut off when ${held}. ${help}` };
  const missing = missingIn(font, node.said.join(''));
  // All kinds of letters have the same signs, so choosing others would not help.
  if (missing.length) yield { note: true, once: 'signs', text: `none of the kinds of letters has ${missing.slice(0, 6).join(' ')}, as in ${words}, so the phone shows such a text in letters of its own. These pictures have boxes there` };
  const { colour, on, halo } = inkOf(node, skins, about);
  const worst = Math.min(...on.map((ground) => contrast(colour, ground)));
  if (worst < READABLE - 0.02) {
    const key = skins.some((box) => box.skin === 'main') ? 'style accent' : 'style panel';
    yield { key, once: key, text: `${words} is hard to read: the contrast is ${(Math.floor(worst * 10) / 10).toFixed(1)}, and 4.5 is needed. Use a clearly lighter or darker colour` };
  }
  if (!halo || (stemOf(font) / 1000) * node.px >= STROKE) return;
  if (skins.some(({ skin }) => skin === 'pad')) yield { key: 'controls buttons_see', note: true, once: 'faint', text: `${words} is thin on a button so faint. For clearer words set buttons_see to 0.5, or the letters of the style to round` };
  else yield { key: 'style letters', once: 'stroke', text: `${words} is written so thin that it is lost over the game. Choose other letters: narrow, round or wide` };
}
