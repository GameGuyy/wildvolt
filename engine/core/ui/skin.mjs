// What boxes, icons and gauges look like in a style, as lists of painted shapes. The page turns them into SVG and the
// kit fills them point by point, so both show the same.
//
// A shape: { d, fill, alpha, stroke, width }. `d` is a flat list of marks as in SVG: 'M', x, y, 'L', x, y,
// 'Q', cx, cy, x, y, 'Z'. A fill is a colour, or { from: [x, y], to: [x, y], stops: [[0, colour], ...] }.

import { blend } from './style.mjs';

/** How far a skin may reach out of its box, for shadows and tape. */
export const REACH = 18;

// ---- Lines ----

export const poly = (points, open = false) => [...points.flatMap(([x, y], i) => [i ? 'L' : 'M', x, y]), ...(open ? [] : ['Z'])];
/** A part of a circle, from one angle to another, as marks after a first point. */
function arc(cx, cy, r, from, to, start = 'L') {
  const n = Math.max(1, Math.ceil(Math.abs(to - from) / (Math.PI / 4)));
  const step = (to - from) / n;
  const far = r / Math.cos(step / 2);
  const out = [start, cx + r * Math.cos(from), cy + r * Math.sin(from)];
  for (let i = 0; i < n; i++) {
    const [middle, end] = [from + step * (i + 0.5), from + step * (i + 1)];
    out.push('Q', cx + far * Math.cos(middle), cy + far * Math.sin(middle), cx + r * Math.cos(end), cy + r * Math.sin(end));
  }
  return out;
}
export const circle = (cx, cy, r) => [...arc(cx, cy, r, 0, Math.PI * 2, 'M'), 'Z'];
export const bow = (cx, cy, r, from, to) => arc(cx, cy, r, from, to, 'M');
function rounded(x, y, w, h, r) {
  const q = Math.PI / 2;
  if (r < 0.5) return poly([[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  return [...arc(x + r, y + r, r, q * 2, q * 3, 'M'), ...arc(x + w - r, y + r, r, q * 3, q * 4), ...arc(x + w - r, y + h - r, r, 0, q), ...arc(x + r, y + h - r, r, q, q * 2), 'Z'];
}
/** Every point moved by `move(x, y)`. */
export function moved(d, move) {
  const out = [];
  for (let i = 0; i < d.length;) {
    if (typeof d[i] === 'string') { out.push(d[i++]); continue; }
    out.push(...move(d[i], d[i + 1]));
    i += 2;
  }
  return out;
}
/** Leaning to the right by `much` points, inside the same width. */
const slanted = (d, w, h, much) => moved(d, (x, y) => [(x * (w - much)) / w + (1 - y / h) * much, y]);

function chance(seed) {
  let s = (Math.imul(seed + 11, 2654435761) >>> 0) || 1;
  return () => { s ^= s << 13; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; };
}
const corners4 = (x, y, w, h, c) => [[x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c]];
const ring = (cx, cy, rx, ry, n = 14) => Array.from({ length: n }, (_, i) => [cx + rx * Math.cos((i / n) * 6.2832), cy + ry * Math.sin((i / n) * 6.2832)]);

/** The outline of a box in a style. `big` is for panels, which have larger corners than buttons. */
export function shapeOf(style, w, h, { u = 1, big = false, round = false, slant = 0, inset = 0, seed = 1 } = {}) {
  const [x, y, bw, bh] = [inset, inset, w - inset * 2, h - inset * 2];
  if (round) return style.surface === 'paper' ? SURFACES.paper.byHand(ring(w / 2, h / 2, bw / 2, bh / 2), 0.9 * u, 40, seed) : circle(w / 2, h / 2, Math.min(bw, bh) / 2);
  const least = Math.min(bw, bh) / 2;
  const r = { cut: 0, square: 0, round: Math.min(least, (big ? 18 : 11) * u), pill: Math.min(least, (big ? 30 : 60) * u) }[style.corners];
  let d;
  if (style.surface === 'paper') d = SURFACES.paper.byHand(corners4(x, y, bw, bh, style.corners === 'cut' ? Math.min(least, 9 * u) : Math.max(1, r * 0.55)), (big ? 1.5 : 1.2) * u, (big ? 46 : 30) * u, seed);
  else if (style.corners === 'cut') {
    const c = Math.min(least, (big ? 15 : 9) * u);
    d = poly([[x + c, y], [x + bw, y], [x + bw, y + bh - c], [x + bw - c, y + bh], [x, y + bh], [x, y + c]]);
  } else d = rounded(x, y, bw, bh, r);
  return slant && style.slant ? slanted(d, w, h, Math.min(slant * u, w / 3)) : d;
}

// ---- Skins ----

const down = (h, ...stops) => ({ from: [0, 0], to: [0, h], stops });
// A game's file holds only the skin that it uses: see onlyUsed in core/fill.mjs.
const SURFACES = {
  '[surface:glass': 0,
  glass: {
    bar(w, h, u, pieces, style) {
      if (!pieces) return style.slant ? slanted(smooth(style, w, h, u), w, h, h * 0.6) : smooth(style, w, h, u);
      const lean = style.slant ? h * 0.55 : 0;
      const gap = 2.5 * u;
      const one = (w - lean - gap * (pieces - 1)) / pieces;
      return Array.from({ length: pieces }, (_, i) => { const x = i * (one + gap); return poly([[x + lean, 0], [x + lean + one, 0], [x + one, h], [x, h]]); }).flat();
    },
    panel(w, h, { p, u, style, alpha = p.see }) {
      const d = shapeOf(style, w, h, { u, big: true });
      const c = style.corners === 'cut' ? 15 * u : 0;
      return [
        { d, fill: p.panel, alpha },
        ...(style.corners === 'cut' || style.corners === 'square' ? [{ d: poly([[0, c], [4 * u, c - 4 * u * (c ? 1 : 0)], [4 * u, Math.min(h, c + 62 * u)], [0, Math.min(h, c + 66 * u)]]), fill: p.accent }] : []),
        { d, stroke: p.ink, width: Math.max(1, style.border * u), alpha: style.border ? 0.7 : 0.14 },
      ];
    },
    card: (w, h, how) => SURFACES.glass.panel(w, h, { ...how, alpha: Math.max(how.p.see, 0.93) }),
    tag(w, h, { p, u, style }) {
      const lean = style.slant ? 12 * u : 0;
      const d = shapeOf({ ...style, corners: style.corners === 'cut' ? 'square' : style.corners }, w, h, { u, slant: 12 });
      return [{ d, fill: p.panel, alpha: p.see }, ...(style.corners === 'pill' ? [] : [{ d: poly([[lean, 0], [lean + 4 * u, 0], [4 * u, h], [0, h]]), fill: p.accent }])];
    },
    main(w, h, { p, u, style, round }) {
      const d = shapeOf(style, w, h, { u, round });
      const [a, b] = [h * 0.32, 11 * u];
      const mark = (x) => poly([[x, h / 2 - a], [x + b, h / 2 - a], [x + b + a, h / 2], [x + b, h / 2 + a], [x, h / 2 + a], [x + a, h / 2]]);
      return [
        { d, fill: down(h, [0, blend(p.accent, '#ffffff', 0.18)], [1, blend(p.accent, p.dark, 0.08)]) },
        ...(round || w < 195 * u ? [] : [0, 1, 2].map((i) => ({ d: mark(w - (24 + 21 * i) * u - a), fill: p.onAccent, alpha: 0.34 - i * 0.11 }))),
      ];
    },
    quiet: (w, h, { p, u, style, round }) => [{ d: shapeOf(style, w, h, { u, round }), fill: p.quiet, alpha: 0.94 }],
    icon: (w, h, { p, u, style }) => [{ d: shapeOf(style, w, h, { u }), fill: p.panel, alpha: p.see }],
    pad(w, h, { p, u, style, round, on }) {
      const d = shapeOf({ ...style, corners: round || !style.slant ? style.corners : 'square' }, w, h, { u, round, slant: 14, inset: round ? 1 : 0 });
      return on ? [{ d, fill: p.accent }] : [{ d, fill: p.panel, alpha: Math.max(0.6, p.see - 0.06) }, { d, stroke: p.ink, width: Math.max(1.6, style.border) * u, alpha: 0.62 }];
    },
    title: (w, h, { p, u, style }) => [{ d: slanted(poly([[0, 0], [7 * u, 0], [7 * u, h], [0, h]]), 7 * u, h, style.slant ? 0.01 : 0).map((v) => v), fill: p.accent }],
    step(w, h, { p, u, style, on }) {
      return [{ d: shapeOf(style, w, h, { u }), fill: on ? p.accent : p.panel, alpha: on ? 1 : Math.max(p.see, 0.8) }, { d: poly([[0, 0], [w, 0], [w, 4 * u], [0, 4 * u]]), fill: on ? p.onAccent : p.ink, alpha: 0.35 }];
    },
    spot: () => [], face: () => [],
  },
  ']surface:glass': 0,
  '[surface:paper': 0,
  paper: {
    bar(w, h, u, pieces) {
      if (!pieces) return SURFACES.paper.byHand(corners4(0, 0, w, h, 2 * u), 0.8 * u, 26 * u, 4);
      const n = 6;
      const r = Math.min(h / 2, w / n / 2 - 1);
      return Array.from({ length: n }, (_, i) => SURFACES.paper.byHand(ring(((i + 0.5) * w) / n, h / 2, r, r, 9), 0.5 * u, 40, i + 3)).flat();
    },
    /** A closed line cut or drawn by hand: points along the edge, each a little off. */
    byHand(points, much, step, seed) {
      const rnd = chance(seed);
      const off = () => (rnd() - 0.5) * 2 * much;
      const all = [];
      points.forEach(([x, y], i) => {
        const [ex, ey] = points[(i + 1) % points.length];
        const n = Math.max(1, Math.round(Math.hypot(ex - x, ey - y) / step));
        for (let k = 0; k < n; k++) all.push([x + ((ex - x) * k) / n + off(), y + ((ey - y) * k) / n + off()]);
      });
      const middle = (a, b) => [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
      const first = middle(all.at(-1), all[0]);
      return ['M', ...first, ...all.flatMap((point, i) => ['Q', ...point, ...middle(point, all[(i + 1) % all.length])]), 'Z'];
    },
    sheet(w, h, { p, u, style, seed, round, big = false, face = p.panel, line = style.border, alpha = 1, drop = big ? 5 : 3 }) {
      const d = shapeOf(style, w, h, { u, big, round, seed });
      return [
        { d: moved(d, (x, y) => [x + drop * 0.7 * u, y + drop * u]), fill: '#1c150c', alpha: 0.34 },
        { d, fill: face, alpha },
        ...(line ? [{ d, stroke: p.ink, width: line * u }] : []),
      ];
    },
    panel(w, h, how) {
      const { p, u, seed } = how;
      const lines = [];
      // Squared paper, and a strip of tape that holds it.
      for (let x = 17 * u; x < w - 6 * u; x += 17 * u) lines.push('M', x, 5 * u, 'L', x, h - 5 * u);
      for (let y = 17 * u; y < h - 6 * u; y += 17 * u) lines.push('M', 5 * u, y, 'L', w - 5 * u, y);
      const wide = Math.min(92 * u, w * 0.4);
      const x = w / 2 - wide / 2 + ((seed * 37) % 60 - 30) * u;
      return [
        ...SURFACES.paper.sheet(w, h, { ...how, big: true, alpha: Math.max(0.94, p.see), line: how.style.border * 0.6 }),
        { d: lines, stroke: p.second, width: u, alpha: 0.17 },
        { d: SURFACES.paper.byHand([[x, -9 * u], [x + wide, -12 * u], [x + wide + 2 * u, 9 * u], [x + 3 * u, 12 * u]], 1.3 * u, 9 * u, seed + 5), fill: '#ecd58a', alpha: 0.86 },
      ];
    },
    card: (w, h, how) => SURFACES.paper.panel(w, h, how),
    tag: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how }),
    main(w, h, how) {
      const { p, u, style, seed, round } = how;
      const d = shapeOf(style, w, h, { u, round, seed });
      const inner = shapeOf(style, w, h, { u, round, seed: seed + 3, inset: 5 * u });
      return [
        { d: moved(d, (x, y) => [x + 3 * u, y + 5 * u]), fill: '#1c150c', alpha: 0.38 },
        { d, fill: '#fffdf6' }, { d, stroke: p.dark, width: Math.max(1.5, style.border * 0.7) * u },
        { d: inner, fill: p.accent },
      ];
    },
    quiet: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how, face: '#fffdf6', drop: 2.5 }),
    icon: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how, face: '#fffdf6' }),
    pad: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how, face: how.on ? how.p.accent : '#fffdf6', drop: how.on ? 0 : 4, alpha: how.on ? 1 : 0.9 }),
    title(w, h, how) {
      const { p, u, seed } = how;
      return [{ d: SURFACES.paper.byHand([[-4 * u, h - 5 * u], [w * 0.5, h - 7 * u], [w + 6 * u, h - 6 * u], [w + 4 * u, h - 1 * u], [w * 0.45, h - 2 * u], [-3 * u, h]], 0.9 * u, 40 * u, seed), fill: p.accent, alpha: 0.95 }];
    },
    step: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how, face: how.on ? how.p.accent : how.p.panel }),
    face: () => [],
    /** A rubber stamp. */
    spot(w, h, { p, u, seed }) {
      const r = Math.min(w, h) / 2;
      return [{ d: SURFACES.paper.byHand(ring(w / 2, h / 2, r, r, 22), 1.3 * u, 40, seed), stroke: p.accentInk, width: 5 * u, alpha: 0.92 }, { d: SURFACES.paper.byHand(ring(w / 2, h / 2, r - 8 * u, r - 8 * u, 18), 1 * u, 40, seed + 2), stroke: p.accentInk, width: 1.8 * u, alpha: 0.85 }];
    },
  },
  ']surface:paper': 0,
  '[surface:metal': 0,
  metal: {
    bar: (w, h, u, pieces, style) => smooth(style, w, h, u),
    /** Polished metal in the colour of the panel: light above, a dark line where the ground is mirrored, light again. */
    polish: (c, h) => down(h, [0, blend(c, '#ffffff', 0.85)], [0.42, blend(c, '#ffffff', 0.12)], [0.52, blend(c, '#1d2633', 0.2)], [0.8, blend(c, '#ffffff', 0.3)], [1, blend(c, '#ffffff', 0.75)]),
    rim: (c, h) => down(h, [0, blend(c, '#ffffff', 0.9)], [0.3, blend(c, '#10161f', 0.45)], [0.5, blend(c, '#ffffff', 0.75)], [0.72, blend(c, '#10161f', 0.6)], [1, blend(c, '#ffffff', 0.35)]),
    plate(w, h, { p, u, style, round, big = false, alpha = Math.max(0.9, p.see) }) {
      const d = shapeOf(style, w, h, { u, big, round });
      return [
        { d: moved(d, (x, y) => [x, y + 3 * u]), fill: '#05080d', alpha: 0.3 },
        { d, fill: big ? down(h, [0, blend(p.panel, '#ffffff', 0.8)], [Math.min(0.5, (34 * u) / h), blend(p.panel, '#ffffff', 0.2)], [1, blend(p.panel, '#1d2633', 0.1)]) : SURFACES.metal.polish(p.panel, h), alpha },
        { d: shapeOf(style, w, h, { u, big, round, inset: 1.25 * u }), stroke: SURFACES.metal.rim(p.panel, h), width: Math.max(2.5, style.border) * u },
        { d, stroke: '#2a323d', width: u, alpha: 0.65 },
      ];
    },
    panel: (w, h, how) => SURFACES.metal.plate(w, h, { ...how, big: true }),
    card: (w, h, how) => SURFACES.metal.plate(w, h, { ...how, big: true, alpha: 1 }),
    tag: (w, h, how) => SURFACES.metal.plate(w, h, how),
    main(w, h, how) {
      const { p, u, style, round } = how;
      const edge = (round ? 8 : 4) * u;
      const inner = shapeOf(style, w, h, { u, round, inset: edge });
      const gloss = shapeOf({ ...style, corners: 'pill' }, w - edge * 2 - 10 * u, (h - edge * 2) * 0.4, { u });
      return [
        ...SURFACES.metal.plate(w, h, { ...how, alpha: 1 }),
        { d: inner, fill: down(h, [0, blend(p.accent, '#ffffff', 0.22)], [0.5, p.accent], [1, blend(p.accent, '#000000', 0.24)]) },
        { d: inner, stroke: '#05080d', width: 1.5 * u, alpha: 0.55 },
        ...(round ? [{ d: circle(w / 2, h / 2, w / 2 - edge - 4 * u), stroke: '#ffffff', width: 1.2 * u, alpha: 0.35 }] : [{ d: moved(gloss, (x, y) => [x + edge + 5 * u, y + edge + 2 * u]), fill: '#ffffff', alpha: 0.13 }]),
      ];
    },
    quiet: (w, h, how) => SURFACES.metal.plate(w, h, { ...how, alpha: 1 }),
    icon: (w, h, how) => SURFACES.metal.plate(w, h, { ...how, round: Math.abs(w - h) < 2 && how.style.corners === 'pill' }),
    pad(w, h, how) {
      const { p, u, style, round, on } = how;
      const inner = shapeOf(style, w, h, { u, round, inset: 5 * u });
      return [
        { d: shapeOf(style, w, h, { u, round, inset: 2.5 * u }), stroke: SURFACES.metal.rim(p.panel, h), width: 5 * u },
        { d: inner, fill: on ? p.accent : '#0d1219', alpha: on ? 1 : 0.66 },
        { d: inner, stroke: '#000000', width: 1.2 * u, alpha: 0.5 },
      ];
    },
    title: (w, h, { p, u }) => [{ d: poly([[0, h - 2 * u], [w, h - 2 * u], [w, h], [0, h]]), fill: { from: [0, 0], to: [w, 0], stops: [[0, blend(p.accent, '#ffffff', 0.1)], [0.5, '#ffffff'], [1, blend(p.accent, '#ffffff', 0.1)]] } }],
    step(w, h, how) {
      const { p, u, style, on } = how;
      const cap = Math.min(h, 13 * u);
      const body = poly([[4 * u, cap * 0.6], [w - 4 * u, cap * 0.6], [w - 4 * u, h], [4 * u, h]]);
      return [{ d: body, fill: on ? down(h, [0, p.accent], [1, blend(p.accent, '#000000', 0.45)]) : down(h, [0, blend(p.panel, '#1d2633', 0.72)], [1, blend(p.panel, '#0a0e14', 0.9)]) }, ...SURFACES.metal.plate(w, cap, { ...how, style: { ...style, corners: 'pill' }, alpha: 1 })];
    },
    spot: () => [], face: () => [],
  },
  ']surface:metal': 0,
};

/**
 * The shapes behind a box of `w` x `h`. `name` is what it is: panel, card (over everything), tag (a small plate while
 * playing), main (the button that matters), quiet (the others), icon, pad (held while playing), title, step (of a
 * podium), spot (round the place at the finish). `how`: round, on (pressed or chosen), seed (so that no two edges cut
 * by hand are the same).
 */
export const skin = (style, palette, name, w, h, u, how = {}) => SURFACES[style.surface][name](w, h, { p: palette, u, style, seed: 1, ...how });

/** The colour of text on a skin, by its name in the palette, and the colours that may be behind that text. */
export function inkOn(style, p, name, on = false) {
  const white = '#fffdf6';
  const over = (see) => [blend('#ffffff', p.panel, see), blend('#000000', p.panel, see)];
  if (name === 'main' || (on && ['pad', 'step', 'quiet'].includes(name))) return ['onAccent', style.surface === 'glass' ? [p.accent, blend(p.accent, '#ffffff', 0.12)] : [p.accent]];
  if (name === 'face') return style.surface === 'metal' ? ['dark', ['#ffffff', '#dfe3e8']] : ['ink', [p.panel]];
  if (style.surface === 'metal') {
    if (name === 'pad' || name === 'step') return ['light', name === 'step' ? [blend(p.panel, '#1d2633', 0.72)] : [blend('#ffffff', '#0d1219', 0.66), '#0d1219']];
    return ['ink', [p.panel, blend(p.panel, '#1d2633', 0.2), blend(p.panel, '#ffffff', 0.8)]];
  }
  if (style.surface === 'paper') return name === 'panel' || name === 'card' || name === 'tag' || name === 'step' ? ['ink', [p.panel]] : ['dark', [white]];
  if (name === 'quiet') return ['ink', [p.quiet]];
  if (name === 'card') return ['ink', over(Math.max(p.see, 0.93))];
  if (name === 'pad') return ['ink', over(Math.max(0.6, p.see - 0.06))];
  return ['ink', over(p.see)];
}

// ---- Bars, switches ----

/** A smooth bar. */
const smooth = (style, w, h, u) => rounded(0, 0, w, h, { cut: 0, square: 0, round: Math.min(4 * u, h / 2), pill: h / 2 }[style.corners]);
/** The part of a bar that can fill, as marks: one piece, several, or dots. */
export const barShape = (style, w, h, u, pieces = 0) => SURFACES[style.surface].bar(w, h, u, pieces, style);
/** The colours of a bar: what is not filled, and its edge. */
export const barLook = (style, p, onPad = false) => ({
  back: style.surface === 'paper' ? blend(p.panel, p.ink, 0.16) : style.surface === 'metal' ? '#1a212b' : onPad ? '#05070b' : blend(p.panel, p.ink, 0.24),
  edge: style.surface === 'paper' ? p.ink : style.surface === 'metal' ? blend(p.panel, '#10161f', 0.5) : null,
});

/** A switch that is on or off, 56 x 30 at size 1. */
export function switchShapes(style, p, w, h, u, on) {
  const track = shapeOf({ ...style, corners: style.surface === 'glass' ? style.corners : 'pill' }, w, h, { u, slant: 8, seed: 2 });
  const k = h - 8 * u;
  const x = on ? w - k - 5 * u : 5 * u;
  const knob = style.surface === 'glass' ? moved(shapeOf({ ...style, corners: style.corners === 'cut' ? 'square' : style.corners }, k * 1.05, k, { u, slant: 6 }), (a, b) => [a + x, b + 4 * u])
    : style.surface === 'paper' ? moved(SURFACES.paper.byHand(ring(k / 2, k / 2, k / 2, k / 2), 0.8 * u, 40, 6), (a, b) => [a + x, b + 4 * u]) : circle(x + k / 2, h / 2, k / 2);
  return [
    { d: track, fill: on ? p.accent : style.surface === 'paper' ? blend(p.panel, p.ink, 0.16) : style.surface === 'metal' ? blend(p.panel, '#1d2633', 0.62) : blend(p.panel, p.ink, 0.3) },
    ...(style.surface === 'glass' ? [] : [{ d: track, stroke: style.surface === 'paper' ? p.ink : '#2a323d', width: (style.surface === 'paper' ? 2 : 1) * u }]),
    { d: knob, fill: style.surface === 'metal' ? SURFACES.metal.polish(p.panel, h) : '#ffffff' },
    ...(style.surface === 'glass' ? [] : [{ d: knob, stroke: style.surface === 'paper' ? p.ink : '#2a323d', width: (style.surface === 'paper' ? 2 : 1) * u }]),
  ];
}

// ---- Icons, in a square of 24 ----

export const STAR = poly([[12, 2.2], [15, 8.6], [22, 9.5], [16.8, 14.3], [18.2, 21.2], [12, 17.8], [5.8, 21.2], [7.2, 14.3], [2, 9.5], [9, 8.6]]);
/** Icons that are lines in both kinds. */
const DRAWN = {
  again: [...bow(12, 12.5, 7, -1.1, 4.2), 'M', 15.5, 2.5, 'L', 15.8, 6.6, 'L', 11.6, 7.2],
  lock: [...poly([[5.5, 11], [18.5, 11], [18.5, 20], [5.5, 20]]), ...bow(12, 9, 4, Math.PI, Math.PI * 2), 'M', 8, 9, 'L', 8, 11, 'M', 16, 9, 'L', 16, 11],
};
const ICONS = {
  '[icons:line': 0,
  line: {
    back: ['M', 15, 5, 'L', 8, 12, 'L', 15, 19],
    next: ['M', 9, 5, 'L', 16, 12, 'L', 9, 19],
    left: ['M', 15, 4, 'L', 7, 12, 'L', 15, 20],
    right: ['M', 9, 4, 'L', 17, 12, 'L', 9, 20],
    pause: ['M', 8.5, 5, 'L', 8.5, 19, 'M', 15.5, 5, 'L', 15.5, 19],
    settings: ['M', 4, 7, 'L', 12.8, 7, 'M', 17.2, 7, 'L', 20, 7, 'M', 4, 17, 'L', 6.8, 17, 'M', 11.2, 17, 'L', 20, 17, ...circle(15, 7, 2.2), ...circle(9, 17, 2.2)],
    play: poly([[8, 5], [18, 12], [8, 19]]),
    home: ['M', 4, 11.5, 'L', 12, 4.5, 'L', 20, 11.5, 'M', 6.5, 10, 'L', 6.5, 19.5, 'L', 17.5, 19.5, 'L', 17.5, 10],
  },
  ']icons:line': 0,
  '[icons:solid': 0,
  solid: {
    back: poly([[17, 3.5], [17, 20.5], [5.5, 12]]),
    next: poly([[7, 3.5], [7, 20.5], [18.5, 12]]),
    left: poly([[14, 3.5], [14, 8.5], [21.5, 8.5], [21.5, 15.5], [14, 15.5], [14, 20.5], [3, 12]]),
    right: poly([[10, 3.5], [10, 8.5], [2.5, 8.5], [2.5, 15.5], [10, 15.5], [10, 20.5], [21, 12]]),
    pause: [...poly([[5.5, 4], [10.5, 4], [10.5, 20], [5.5, 20]]), ...poly([[13.5, 4], [18.5, 4], [18.5, 20], [13.5, 20]])],
    settings: [...poly([[3, 5.4], [10.5, 5.4], [10.5, 8.6], [3, 8.6]]), ...poly([[19, 5.4], [21, 5.4], [21, 8.6], [19, 8.6]]), ...circle(14.7, 7, 3.6), ...poly([[13.6, 15.4], [21, 15.4], [21, 18.6], [13.6, 18.6]]), ...poly([[3, 15.4], [5, 15.4], [5, 18.6], [3, 18.6]]), ...circle(9.3, 17, 3.6)],
    play: poly([[7, 3.5], [20, 12], [7, 20.5]]),
    home: poly([[12, 3], [22, 12], [19, 12], [19, 20.5], [14, 20.5], [14, 14.5], [10, 14.5], [10, 20.5], [5, 20.5], [5, 12], [2, 12]]),
  },
  ']icons:solid': 0,
};
/** An icon as one shape: { d, fill } or { d, stroke, width }, `px` large. */
export function iconShape(style, name, px, colour) {
  const k = px / 24;
  const scaled = (d) => moved(d, (x, y) => [x * k, y * k]);
  const own = ICONS[style.icons][name];
  if (style.icons === 'solid' && own) return { d: scaled(own), fill: colour };
  return { d: scaled(own ?? DRAWN[name]), stroke: colour, width: (style.surface === 'paper' ? 3.1 : 2.6) * k };
}

/** Marks as the text of an SVG path. */
export const marks = (d) => d.map((v) => (typeof v === 'string' ? v : Math.round(v * 10) / 10)).join(' ');
