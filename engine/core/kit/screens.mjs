// The screens of a game as pictures, drawn without a browser with the page's own layout, shapes and letters, and what is
// wrong with them.
import { isTall, Layout, placeParts, reachOf, SWIPE, TOUCH, unitFor, walk } from '../ui/layout.mjs';
import { dialMiddle, iconOf, inkOf, needleAngle, shapesOf } from '../ui/paint.mjs';
import { bow, circle } from '../ui/skin.mjs';
import { contrast, paletteOf, READABLE } from '../ui/style.mjs';
import { Painting } from './draw.mjs';
import { fontsFor, measurer } from './fonts.mjs';
import { missingIn } from './letters.mjs';
import { png } from './picture.mjs';

/** The two ways to hold a phone. */
export const SIZES = { wide: [800, 360], tall: [360, 800] };

/** Places the parts of one screen: { name, about, shade, placed }. `build` and `asked` are as for the page's Screens. */
export function placeScreen(game, name, build, [w, h], glow) {
  const { style } = game;
  const asked = game.screens[name];
  const about = { style, p: paletteOf(style, glow), w, h, tall: isTall(w, h), unit: unitFor(w, h), arrange: asked?.arrange, places: asked?.usual ?? {} };
  const { shade, parts } = build(about);
  return { name, about, shade, placed: placeParts(new Layout(style, about.unit, measurer(fontsFor(style))), parts, { w, h }) };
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
  if (drawn.icon) paint([iconOf(node, about.style, inkOf(node, own, about).colour)]);
  drawn.stars?.forEach(paint);
  if (drawn.front) cutAt(painting, [x - 3, y - 3, x + w * node.value, y + h + 3], () => paint(drawn.front));
  if (drawn.needle) {
    const [cx, cy] = dialMiddle(w, h, node.half);
    painting.turn((needleAngle(node.value, node.half) * Math.PI) / 180, [x + cx, y + cy, 0, 0]);
    paint(drawn.needle);
    painting.back();
  }
  if (drawn.ring && node.value > 0.01) paint([{ d: node.value > 0.99 ? circle(w / 2, h / 2, drawn.ring.r) : bow(w / 2, h / 2, drawn.ring.r, -Math.PI / 2, (node.value * 4 - 1) * (Math.PI / 2)), stroke: drawn.ring.full, width: drawn.ring.width }]);
  node.dots?.({ paint, w, h, about });
  node.kids?.forEach((kid) => drawNode(painting, kid, own, about, fonts));
  if (node.tilt) painting.back();
}

/** One screen over `behind`, { width, height, bytes } of any size, as { width, height, bytes }. */
export function drawScreen({ about, shade, placed }, behind, scale = 1) {
  const { w, h, style } = about;
  const painting = new Painting(w, h, scale);
  spread(behind, painting);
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

/**
 * What is wrong with one screen: { text, part, key }[], the same words for both ways to hold a phone. `key` is the line
 * of the game that decides about it: 'style accent', 'screen playing speed'. `free`: { what, box: [x, y, w, h] in parts
 * of the screen }, what the player must see and no part may cover.
 */
export function screenFindings({ name, about, placed }, free = null) {
  const found = [];
  const say = (part, key, text) => found.push({ part, key, text });
  const { w, h, tall, style } = about;
  const way = tall ? 'upright' : 'sideways';
  const fonts = fontsFor(style);
  for (const { parts, with: other } of placed.clashes) {
    const asked = placed.parts.filter((part) => parts.includes(part.name) || other.includes(part.name)).filter((part) => part.asked);
    const blame = asked[0]?.name ?? parts[0];
    say(blame, `screen ${name} ${blame}`, other.length ? `${list(parts)} and ${list([...new Set(other)])} lie on each other when the phone is held ${way}. Give one of them another place or a smaller size, S` : `${list(parts)} do not fit on the screen when the phone is held ${way}. Move a part to another place, or make it smaller with S`);
  }
  if (free) {
    const [fx, fy, fw, fh] = free.box.map((v, i) => v * (i % 2 ? h : w));
    const over = placed.parts.filter(({ box: [x, y, pw, ph] }) => Math.min(x + pw, fx + fw) - Math.max(x, fx) > fw * 0.3 && Math.min(y + ph, fy + fh) - Math.max(y, fy) > fh * 0.25);
    if (over.length) say(over[0].name, `screen ${name} ${(over.find((part) => part.asked) ?? over[0]).name}`, `${list(over.map((part) => part.name))} cover${over.length > 1 ? '' : 's'} ${free.what} when the phone is held ${way}. Put ${over.length > 1 ? 'one of them' : 'it'} somewhere else`);
  }
  const held = placed.parts.filter((part) => part.held);
  if (held.length === 2) {
    const [a, b] = held.map((part) => reachOf(part.box, w, h));
    if (a[0] === b[0]) { const moved = held.find((part) => part.asked) ?? held[0]; say(moved.name, `screen ${name} ${moved.name}`, `${list(held.map((part) => part.name))} are under the same thumb when the phone is held ${way}. Put one at bottom_left and one at bottom_right`); }
  }
  for (const part of placed.parts) {
    const key = part.asked ? `screen ${name} ${part.name}` : `screen ${name}`;
    const [bx, by, bw, bh] = part.box;
    if (part.held && (bx < SWIPE - 1 || bx + bw > w - SWIPE + 1)) say(part.name, key, `${list([part.name])} is so near the edge that a swipe would leave the game`);
    if (bx < -1 || by < -1 || bx + bw > w + 1 || by + bh > h + 1) say(part.name, key, `${list([part.name])} is cut off by the edge of the screen when the phone is held ${way}`);
    for (const [node, above] of walk(part.node)) {
      if (node.hide || above.some((box) => box.hide)) continue;
      if (node.press && (node.box[2] < TOUCH - 0.5 || node.box[3] < TOUCH - 0.5)) say(part.name, key, `the button ${node.press} is smaller than a finger needs (44)`);
      if (node.text === undefined) continue;
      const words = JSON.stringify(String(node.text));
      if (node.cut) say(part.name, node.from ?? key, `${words} is cut off when the phone is held ${way}. Use a shorter text`);
      const missing = missingIn(fonts[node.look.face], node.said.join(''));
      if (missing.length) say(part.name, node.from ?? 'style letters', `the letters "${style.letters}" have no ${missing.join(' ')}, as in ${words}. Write it without, or choose other letters`);
      const { colour, on } = inkOf(node, [...above, node].filter((box) => box.skin), about);
      const worst = Math.min(...on.map((ground) => contrast(colour, ground)));
      if (worst < READABLE - 0.02) say(part.name, node.skin === 'main' || above.some((box) => box.skin === 'main') ? 'style accent' : 'style panel', `${words} is hard to read: the contrast is ${worst.toFixed(1)}, and 4.5 is needed. Use a clearly lighter or darker colour`);
    }
  }
  return found;
}
