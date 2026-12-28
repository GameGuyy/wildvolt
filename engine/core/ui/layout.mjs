// Where everything on a screen goes. A screen is a list of parts, each a small tree of boxes and texts; this file gives
// every box its place in points of the screen. The page and the kit use the same file, so a picture made by the kit
// shows what the player will see.
//
// A box: { dir: 'row' | 'col' | 'over', kids, w, h, grow, pad, gap, align, justify, touch }. A text: { text, type, lines, w or most }.
// Sizes are for a phone held at 360 points; `unit` makes them larger or smaller for others.

import { typeOf } from './style.mjs';

/** Fingers need this much. */
export const TOUCH = 44;
/** Swiping in from the side of a phone means Back, so nothing that is held while playing may lie here. */
export const SWIPE = 34;
/** Text is never made smaller than this. A screen can ask for more: `smallest`, see placeParts. */
export const SMALLEST = 12;
export const LINE = 1.2;
/** A space at which no line is broken. */
export const TOGETHER = '\u00a0';

/** How large things are on a screen of this size, against a phone of 800 x 360 or 360 x 800. */
export function unitFor(w, h) {
  const fit = h > w ? Math.min(w / 360, h / 690) : Math.min(h / 360, w / 660);
  return Math.round(Math.min(1.7, Math.max(0.84, fit)) * 100) / 100;
}
export const isTall = (w, h) => h > w;

const sides = (pad = 0) => (Array.isArray(pad) ? (pad.length === 2 ? [pad[0], pad[1], pad[0], pad[1]] : pad) : [pad, pad, pad, pad]);

/** Texts of this size are large enough for everybody. */
const LARGE = 24;

/** Lays out trees. `measure(face, text)` gives the width of a text of size 1; `larger` is from largerOn in style.mjs. */
export class Layout {
  constructor(style, unit, measure, larger = 1) {
    this.style = style;
    this.unit = unit;
    this.measure = measure;
    this.larger = larger;
    this.smallest = SMALLEST;
  }

  widthOf(node, given, px) {
    const { face, track } = node.look;
    const text = given.replaceAll(TOGETHER, ' ');
    return (this.measure(face, text) + track * [...text].length) * px;
  }

  /** A text that has at most `most` points: broken into lines, then made smaller, if need be than its `least`, and last cut short. `short`: it may be cut before it gets that small. */
  text(node, most) {
    const look = node.look = typeOf(this.style, node.type ?? 'body', node.ink === 'bright' || node.ink === 'goldBright');
    const full = Math.max(this.smallest, look.px * this.unit * (look.px < LARGE ? this.larger : 1) * (node.scale ?? 1));
    const said = String(node.sample ?? node.text ?? '');
    const text = look.caps ? said.toUpperCase() : said;
    const lines = node.lines ?? 1;
    const room = node.w ? node.w * this.unit : Math.min(most, (node.most ?? Infinity) * this.unit);
    let least = Math.max(this.smallest, full * (node.least ?? 0.62));
    node.cut = false;
    for (let px = full; ; px = Math.max(least, px * 0.94)) {
      const broken = lines === 1 ? [text] : this.breakUp(node, text, room, px);
      const wide = Math.max(0, ...broken.map((line) => this.widthOf(node, line, px)));
      const fits = wide <= room + 0.01 && broken.length <= lines;
      if (!fits && px <= least && !node.short) least = Math.min(least, SMALLEST);
      if (fits || px <= least) {
        node.px = px;
        node.said = broken.slice(0, lines);
        const last = node.said.length - 1;
        if (broken.length > lines) node.said[last] += ` ${broken[lines]}`;
        node.said = node.said.map((line) => {
          if (this.widthOf(node, line, px) <= room + 0.5) return line;
          node.cut = true;
          let short = [...line];
          while (short.length > 1 && this.widthOf(node, `${short.join('').trimEnd()}…`, px) > room) short.pop();
          return `${short.join('').trimEnd()}…`;
        });
        break;
      }
    }
    // A text that changes while it is seen has room for its sample, and shows what it says now.
    let held = node.said;
    if (node.sample !== undefined) {
      if (lines === 1) held = [text];
      const now = look.caps ? String(node.text ?? '').toUpperCase() : String(node.text ?? '');
      const high = node.said.length;
      node.said = lines === 1 ? [now] : this.breakUp(node, now, room, node.px);
      while (node.said.length < high) node.said.push('');
    }
    node.said = node.said.map((line) => line.replaceAll(TOGETHER, ' ').replace(/ ·$/, ''));
    const wide = Math.max(0, ...(node.sample !== undefined ? held : node.said).map((line) => this.widthOf(node, line, node.px)));
    node.high = Math.round(node.px * (node.tight ? 0.92 : LINE));
    return [node.w ? node.w * this.unit : Math.min(room, Math.ceil(wide)), node.high * node.said.length];
  }

  /** Lines that fit into `room`, about equally long, so that no word stands alone. */
  breakUp(node, text, room, px) {
    let best = this.breakAt(node, text, room, px);
    for (let less = room * 0.94; best.length > 1 && less > room * 0.4; less *= 0.94) {
      const next = this.breakAt(node, text, less, px);
      if (next.length > best.length || next.some((line) => this.widthOf(node, line, px) > less)) break;
      best = next;
    }
    return best;
  }

  breakAt(node, text, room, px) {
    const out = [''];
    for (const word of text.split(' ')) {
      const longer = out.at(-1) ? `${out.at(-1)} ${word}` : word;
      if (this.widthOf(node, longer, px) <= room) out[out.length - 1] = longer;
      else if (out.at(-1)) out.push(word);
      else out[out.length - 1] = word;
    }
    return out;
  }

  /** The size of a tree that may be `most` wide. `fill`: it will be exactly that wide. */
  size(node, most, fill = false) {
    const u = this.unit;
    let size;
    if (node.text !== undefined) size = this.text(node, most);
    else if (!node.kids) size = [(node.w ?? 0) * u, (node.h ?? 0) * u];
    else size = this.box(node, most, fill);
    if (node.touch) size = size.map((v) => Math.max(TOUCH, v));
    if (fill && node.w === undefined) size[0] = Math.max(size[0], most);
    node.wants = size;
    return size;
  }

  box(node, most, fill) {
    const u = this.unit;
    const [top, right, bottom, left] = sides(node.pad).map((v) => v * u);
    const gap = (node.gap ?? 0) * u;
    const wide = node.w !== undefined ? Math.min(most, node.w * u) : most;
    const inner = wide - left - right;
    const kids = node.kids.filter(Boolean);
    node.kids = kids;
    let [w, h] = [0, 0];
    if (node.dir === 'row') {
      const known = node.w !== undefined || fill;
      const gaps = gap * Math.max(0, kids.length - 1);
      let left2 = inner - gaps;
      for (const kid of kids) if (!kid.grow) left2 -= this.size(kid, Math.max(1, left2))[0];
      const shares = kids.reduce((sum, kid) => sum + (kid.grow ?? 0), 0);
      for (const kid of kids) if (kid.grow) this.size(kid, Math.max(1, (left2 * kid.grow) / shares), known);
      w = kids.reduce((sum, kid) => sum + kid.wants[0], gaps);
      h = Math.max(0, ...kids.map((kid) => kid.wants[1]));
    } else {
      const known = node.w !== undefined || fill;
      const stretch = (node.align ?? 'fill') === 'fill';
      for (const kid of kids) this.size(kid, inner, known && stretch);
      w = Math.max(0, ...kids.map((kid) => kid.wants[0]));
      if (!known && stretch) for (const kid of kids) this.size(kid, w, true);
      const highs = kids.map((kid) => kid.wants[1]);
      h = node.dir === 'over' ? Math.max(0, ...highs) : highs.reduce((sum, v) => sum + v, gap * Math.max(0, kids.length - 1));
    }
    return [node.w !== undefined ? wide : w + left + right, node.h !== undefined ? Math.max(node.h * u, node.tight ? 0 : h + top + bottom) : h + top + bottom];
  }

  /** Gives a tree and all in it their places. `box` is [x, y, width, height] on the screen. */
  put(node, x, y, w, h) {
    node.box = [x, y, w, h];
    if (!node.kids) return;
    const u = this.unit;
    const [top, right, bottom, left] = sides(node.pad).map((v) => v * u);
    const gap = (node.gap ?? 0) * u;
    const [ix, iy, iw, ih] = [x + left, y + top, w - left - right, h - top - bottom];
    const along = (room, size, how) => (how === 'end' ? room - size : how === 'center' ? (room - size) / 2 : 0);
    if (node.dir === 'over') {
      for (const kid of node.kids) {
        const [kw, kh] = kid.fill ? [iw, ih] : kid.wants;
        if (kid.fill) this.size(kid, iw, true);
        const [ax, ay] = kid.at ?? [0.5, 0.5];
        this.put(kid, ix + (iw - kw) * ax + (kid.dx ?? 0) * u, iy + (ih - kh) * ay + (kid.dy ?? 0) * u, kw, kh);
      }
      return;
    }
    const row = node.dir === 'row';
    const room = row ? iw : ih;
    const k = row ? 0 : 1;
    const used = node.kids.reduce((sum, kid) => sum + kid.wants[k], gap * Math.max(0, node.kids.length - 1));
    const shares = node.kids.reduce((sum, kid) => sum + (kid.grow ?? 0), 0);
    const spare = room - used;
    let at = shares && spare > 0 ? 0 : node.justify === 'between' ? 0 : along(room, used, node.justify);
    const step = node.justify === 'between' && !shares && node.kids.length > 1 ? spare / (node.kids.length - 1) : 0;
    for (const kid of node.kids) {
      const long = kid.wants[k] + (kid.grow && shares ? (spare * kid.grow) / shares : 0);
      if (row) {
        const kh = (kid.align2 ?? node.align) === 'fill' ? ih : kid.wants[1];
        this.put(kid, ix + at, iy + along(ih, kh, kid.align2 ?? node.align ?? 'center'), long, kh);
      } else {
        const stretch = (node.align ?? 'fill') === 'fill';
        const kw = stretch && kid.w === undefined && !kid.keep ? iw : kid.wants[0];
        this.put(kid, ix + along(iw, kw, kid.align2 ?? (stretch ? 'start' : node.align)), iy + at, kw, long);
      }
      at += long + gap + step;
    }
  }
}

// ---- Parts on a screen ----

const GAP = 8;
export const SCALE = { S: 0.8, M: 1, L: 1.35 };
const SMALLER = { L: 'M', M: 'S', S: 'S' };
const colOf = (place) => (/left/.test(place) ? 0 : /right/.test(place) ? 1 : 0.5);
const rowOf = (place) => (/top/.test(place) ? 0 : /bottom/.test(place) ? 1 : 0.5);

/** The part and all that hang on it as one box, with what is over it, beside it (towards the middle) and under it. */
function family(part, parts, side) {
  const on = (word) => parts.filter(({ place }) => place?.[word] === part.name).map((other) => family(other, parts, side));
  const align = side === 0 ? 'start' : side === 1 ? 'end' : 'center';
  const beside = on('beside');
  const mine = part.node;
  const row = beside.length ? { dir: 'row', gap: GAP, align: 'start', kids: side === 1 ? [...beside.reverse(), mine] : [mine, ...beside] } : mine;
  const [over, under] = [on('over'), on('under')];
  return over.length || under.length ? { dir: 'col', gap: part.gap ?? GAP * 0.75, align, kids: [...over, row, ...under] } : row;
}

/** A tree in another size. */
export function scaled(node, k) {
  if (k === 1) return node;
  for (const key of ['w', 'h', 'gap', 'dx', 'dy']) if (node[key]) node[key] *= k;
  if (node.pad) node.pad = sides(node.pad).map((v) => v * k);
  if (node.text !== undefined) node.scale = (node.scale ?? 1) * k;
  for (const kid of node.kids ?? []) if (kid) scaled(kid, k);
  return node;
}

/** What a thumb that holds a part may touch: its corner of the screen, wide enough to find without looking. */
export function reachOf([x, y, bw, bh], w, h) {
  const tall = h > w;
  const wide = Math.max(w * (tall ? 0.5 : 0.44), bw + SWIPE);
  const top = Math.min(y - 8, h * (tall ? 0.45 : 0.32));
  return [x + bw / 2 < w / 2 ? 0 : w - wide, top, wide, h - top];
}

const overlap = (a, b, gap = 0) => a[0] < b[0] + b[2] + gap && b[0] < a[0] + a[2] + gap && a[1] < b[1] + b[3] + gap && b[1] < a[1] + a[3] + gap;

/** The part that a place names, when it is not a place of the screen itself. */
const nameIn = (place) => (typeof place === 'object' ? Object.values(place)[0] : null);

/** Whether `part` can have this place: on the screen, or on parts that are there and do not hang on `part` themselves. */
function stands(place, part, parts) {
  const seen = new Set([part.name]);
  for (let at = place; ;) {
    const name = nameIn(at);
    if (!name) return at !== 'off';
    const next = parts.find((other) => other.name === name);
    if (!next || seen.has(name)) return false;
    seen.add(name);
    at = next.place;
  }
}

/** Where a part goes whose neighbour is off, or that hangs on itself in a circle: home, or else to the home of what is gone. */
function homeOf(part, parts, given) {
  const seen = new Set();
  for (let one = part; one && !seen.has(one.name);) {
    seen.add(one.name);
    const home = one.home ?? one.place;
    if (stands(home, part, parts)) return home;
    one = given.find(({ name }) => name === nameIn(home));
  }
  return 'top';
}

/**
 * Puts parts on a screen of `w` x `h`. A part is { name, place, size, node, make, held }: `make()` gives its tree at
 * the size M, `held` parts are under a thumb all the time and are placed first, clear of the edges. `safe` is what a notch
 * takes: [top, right, bottom, left]. `keep`: { box: [x, y, w, h] in parts of the screen }, what the player must see: parts
 * stay off it as long as there is another way, and those of the size L off its `whole` box, if it has one (`off`: it got
 * smaller because of that). `smallest`: no text is made smaller than so many points, except before it would be cut short. `also` is a second name of a part, for others to hang on.
 * Parts that share a place stand in a column, but what is held has its corner for itself, and others there make way
 * (`way`: for which part); `scales` when a part makes its own tree for a size, from `make(size)`; a group that would lie on another moves towards the middle, and when there
 * is no room, it gets smaller. Gives { parts, unit, clashes }; every part then has a `box`.
 */
export function placeParts(layout, given, { w, h, safe = [0, 0, 0, 0], keep = null, smallest = SMALLEST }) {
  layout.smallest = smallest;
  const u = layout.unit;
  const edge = (i, least) => Math.max(least, safe[i]);
  const room = { t: edge(0, 10), r: edge(1, 14), b: edge(2, 12), l: edge(3, 14) };
  const parts = given.filter(({ place }) => place !== 'off').map((part) => ({ ...part, size: part.size ?? 'M' }));
  for (const part of parts) {
    const host = parts.find(({ also }) => also && also === nameIn(part.place));
    if (host) part.place = { [Object.keys(part.place)[0]]: host.name };
  }
  for (const part of parts) if (!stands(part.place, part, parts)) part.place = homeOf(part, parts, given);
  const groups = new Map();
  for (const part of parts) {
    if (typeof part.place !== 'string') continue;
    const thumb = part.held ? null : parts.find((other) => other.held && other.place === part.place);
    if (thumb) part.way = thumb.name;
    const key = `${part.place}${thumb ? '+' : ''}`;
    groups.set(key, [...(groups.get(key) ?? []), part]);
  }
  // First what is held, then the corners, then the rest.
  const rank = ([place, list]) => (list.some(({ last }) => last) ? 9 : list.some(({ held }) => held) ? 0 : list.some(({ first }) => first) ? 1 : colOf(place) !== 0.5 ? 2 : 3);
  const order = [...groups].sort((a, b) => rank(a) - rank(b));
  const inPoints = (box) => box?.map((v, i) => v * (i % 2 ? h : w));
  const done = keep ? [{ box: inPoints(keep.box), whole: inPoints(keep.whole), names: [], keep: true }] : [];
  const clashes = [];
  const members = (list) => list.flatMap((part) => [part, ...members(parts.filter(({ place }) => typeof place === 'object' && Object.values(place)[0] === part.name))]);
  for (const [key, list] of order) {
    const place = key.replace('+', '');
    let open = done;
    const [side, level] = [colOf(place), rowOf(place)];
    const all = members(list);
    const held = list.some((part) => part.held);
    const [l, r] = held ? [Math.max(SWIPE, room.l), Math.max(SWIPE, room.r)] : [room.l, room.r];
    for (let tries = 0; ; tries++) {
      for (const part of all) { part.node = scaled(part.make(part.size), (part.scales || SCALE)[part.size]); part.node.part = part; }
      const trees = list.map((part) => family(part, parts, side));
      const tree = trees.length === 1 ? trees[0] : { dir: 'col', gap: GAP, align: side === 0 ? 'start' : side === 1 ? 'end' : 'center', kids: trees };
      const wide = list.some(({ wide: whole }) => whole);
      const [tw, th] = layout.size(tree, w - l - r, wide);
      const box = [side === 0 ? l : side === 1 ? w - r - tw : l + (w - l - r - tw) / 2, level === 0 ? room.t : level === 1 ? h - room.b - th : room.t + (h - room.t - room.b - th) / 2, tw, th];
      // Out of the way of what is there already: away from its own edge, and in the middle row whichever way is shorter.
      const start = box[1];
      const large = !held && all.some(({ size }) => size === 'L');
      const around = open.map((one) => (large && one.whole ? { ...one, box: one.whole } : one));
      const clear = (up) => {
        box[1] = start;
        for (let i = 0; i < around.length; i++) {
          const hit = around.find((other) => overlap(box, other.box, 5));
          if (!hit) break;
          if (hit.keep && held) return NaN; // a thumb does not reach over the car: rather smaller
          box[1] = up ? hit.box[1] - 6 - th : hit.box[1] + hit.box[3] + 6;
        }
        return box[1];
      };
      const ways = (level === 0 ? [false] : level === 1 ? [true] : [true, false]).map(clear)
        .filter((y) => y >= room.t - 0.5 && y + th <= h - room.b + 0.5).sort((a, b) => Math.abs(a - start) - Math.abs(b - start));
      box[1] = ways[0] ?? start;
      const fits = ways.length > 0 && !around.some((other) => overlap(box, other.box)) && box[0] >= l - 0.5 && tw <= w - l - r + 0.5;
      const smaller = all.filter((part) => part.size !== 'S' && !part.fixed);
      if (!fits && smaller.length && tries < 8) {
        const largest = smaller.sort((a, b) => 'SML'.indexOf(b.size) - 'SML'.indexOf(a.size))[0].size;
        const off = large && around.some((one) => one.whole && box[0] < one.box[0] + one.box[2] && box[0] + tw > one.box[0]);
        for (const part of all) if (part.size === largest && !part.fixed) { part.shrunk ??= part.size; part.off ||= off; part.size = SMALLER[part.size]; }
        continue;
      }
      // Two that are held share the width: where the second has no room at all, the first gets smaller too. The same for
      // anything else that has no room even over what must be seen.
      const beside = !fits && (held || !around.some((one) => one.keep)) && done.find((one) => one.held && overlap(box, one.box) && one.held.some(({ size, fixed }) => size !== 'S' && !fixed));
      if (beside) {
        const less = new Map(beside.held.map(({ name, size }) => [name, SMALLER[size]]));
        return placeParts(layout, given.map((part) => (less.has(part.name) ? { ...part, size: less.get(part.name) } : part)), { w, h, safe, keep, smallest });
      }
      if (!fits && around.some((one) => one.keep)) { // there is no room beside it: then over it
        open = done.filter((one) => !one.keep);
        for (const part of all) if (part.shrunk) { part.size = part.shrunk; part.shrunk = undefined; }
        tries = -1;
        continue;
      }
      if (!fits) clashes.push({ parts: all.map(({ name }) => name), with: around.filter((other) => overlap(box, other.box)).flatMap(({ names }) => names) });
      layout.put(tree, ...box.map((v) => Math.round(v)));
      done.push({ box, names: all.map(({ name }) => name), held: held && all });
      break;
    }
  }
  for (const part of parts) part.box = part.node?.box;
  return { parts, unit: u, clashes, taken: done.filter((one) => !one.keep).map(({ box }) => box) };
}

/** How far down a box of `w` x `h` must stand to be clear of `boxes`: from `y`, or lower; with `up`, or higher. */
export function clearOf(boxes, [x, y, w, h], up = false) {
  for (let i = 0; i <= boxes.length; i++) {
    const hit = boxes.find((other) => overlap([x, y, w, h], other, 6));
    if (!hit) break;
    y = up ? hit[1] - h - 8 : hit[1] + hit[3] + 8;
  }
  return y;
}

/**
 * The middle of the largest free part of the picture, from 0 to 1 each way: where the car should stand. `high`: how much
 * of the height that part must have.
 */
export function openMiddle(taken, w, h, high = 0) {
  const n = 24;
  const free = Array.from({ length: n * n }, (_, i) => {
    const [x, y] = [((i % n) + 0.5) * (w / n), (Math.floor(i / n) + 0.5) * (h / n)];
    return !taken.some(([l, t, bw, bh]) => x > l && x < l + bw && y > t && y < t + bh);
  });
  let best = [0, 0.5, 0.5];
  // Every rectangle of free fields, by growing down from each row.
  for (let top = 0; top < n; top++) {
    const open = Array(n).fill(true);
    for (let bottom = top; bottom < n; bottom++) {
      let run = 0;
      for (let x = 0; x <= n; x++) {
        if (x < n && (open[x] &&= free[bottom * n + x])) { run++; continue; }
        const area = run * (bottom - top + 1);
        if (area > best[0] && bottom - top + 1 >= high * n) best = [area, (x - run / 2) / n, (top + bottom + 1) / 2 / n];
        run = 0;
      }
    }
  }
  return [best[1], best[2]];
}

/** Every box of a tree, from the outside in. */
export function* walk(node, above = []) {
  yield [node, above];
  for (const kid of node.kids ?? []) yield* walk(kid, [...above, node]);
}
