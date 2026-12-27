// What boxes, icons and gauges look like in a style, as lists of painted shapes. The page turns them into SVG and the
// kit fills them point by point, so both show the same.
//
// A shape: { d, fill, alpha, stroke, width }. `d` is a flat list of marks as in SVG: 'M', x, y, 'L', x, y,
// 'Q', cx, cy, x, y, 'Z'. A fill is a colour, or { from: [x, y], to: [x, y], stops: [[0, colour], ...] }.

import { chance, circle, corners4, moved, poly, ring, rounded, roundFrom, slanted } from './lines.mjs';
import { blend, overGame } from './style.mjs';

/** The outline of a box in a style. `big` is for panels, which have larger corners than buttons. */
export function shapeOf(style, w, h, { u = 1, big = false, round = false, slant = 0, inset = 0, seed = 1 } = {}) {
  const [x, y, bw, bh] = [inset, inset, w - inset * 2, h - inset * 2];
  if (round) return style.surface === 'paper' ? byHand(ring(w / 2, h / 2, bw / 2, bh / 2), 0.9 * u, 40, seed) : circle(w / 2, h / 2, Math.min(bw, bh) / 2);
  const least = Math.min(bw, bh) / 2;
  const r = { cut: 0, square: 0, round: Math.min(least, (big ? 18 : 11) * u), pill: Math.min(least, (big ? 30 : 60) * u) }[style.corners];
  let d;
  if (style.surface === 'paper') d = byHand(corners4(x, y, bw, bh, style.corners === 'cut' ? Math.min(least, 9 * u) : Math.max(1, r * 0.55)), (big ? 1.5 : 1.2) * u, (big ? 46 : 30) * u, seed);
  else if (style.corners === 'cut') {
    const c = Math.min(least, (big ? 15 : 9) * u);
    d = poly([[x + c, y], [x + bw, y], [x + bw, y + bh - c], [x + bw - c, y + bh], [x, y + bh], [x, y + c]]);
  } else d = rounded(x, y, bw, bh, r);
  return slant && style.slant ? slanted(d, w, h, Math.min(slant * u, w / 3)) : d;
}

// ---- Skins ----

const down = (h, ...stops) => ({ from: [0, 0], to: [0, h], stops });
/** Between two shades of the panel, for what is polished. */
const NIGHT = '#0d1219';
const PAPER = '#fffdf6';
const STICKY = '#ffe27a';
const SHADOW = '#1c150c';

/** A closed line cut or drawn by hand: points along the edge, each a little off. */
function byHand(points, much, step, seed) {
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
}

/** The same shape, seen from the other side. */
const mirrored = (d, w) => moved(d, (x, y) => [w - x, y]);

/** Round a colour that is as bright as the panel under it: a light or dark edge, so that it is seen as it was asked for. */
const seamOf = (p, d, u) => (p.seam ? [{ d, stroke: p.seam, width: 2 * u }] : []);

// A game's file holds only the skin that it uses: see onlyUsed in core/fill.mjs.
const SURFACES = {
  '[surface:glass': 0,
  glass: {
    bar(w, h, u, pieces, style) {
      if (!pieces) return style.slant ? slanted(smooth(style, w, h, u), w, h, h * 0.6) : smooth(style, w, h, u);
      const lean = style.slant ? h * 0.55 : 0;
      const gap = 2.5 * u;
      const one = (w - lean - gap * (pieces - 1)) / pieces;
      return Array.from({ length: pieces }, (_, i) => {
        const x = i * (one + gap);
        return poly([[x + lean, 0], [x + lean + one, 0], [x + one, h], [x, h]]);
      }).flat();
    },
    panel(w, h, { p, u, style, alpha = p.see }) {
      const d = shapeOf(style, w, h, { u, big: true });
      const c = style.corners === 'cut' ? 15 * u : 0;
      const stripe = poly([[0, c], [4 * u, c ? c - 4 * u : 0], [4 * u, Math.min(h, c + 62 * u)], [0, Math.min(h, c + 66 * u)]]);
      const sharp = style.corners === 'cut' || style.corners === 'square';
      return [
        { d, fill: p.panel, alpha },
        ...(sharp ? [{ d: stripe, fill: p.accent }] : []),
        { d, stroke: p.ink, width: Math.max(1, style.border * u), alpha: style.border ? 0.7 : 0.14 },
      ];
    },
    card: (w, h, how) => SURFACES.glass.panel(w, h, { ...how, alpha: Math.max(how.p.see, 0.93) }),
    /** Behind numbers while playing. */
    plate(w, h, { p, u, style }) {
      return [{ d: shapeOf(sharper(style), w, h, { u, slant: 12 }), fill: p.panel, alpha: p.see }];
    },
    tag(w, h, how) {
      const { p, u, style } = how;
      const lean = style.slant ? 12 * u : 0;
      const stripe = poly([[lean, 0], [lean + 4 * u, 0], [4 * u, h], [0, h]]);
      return [...SURFACES.glass.plate(w, h, how), ...(style.corners === 'pill' ? [] : [{ d: stripe, fill: p.accent }])];
    },
    hint: (w, h, how) => SURFACES.glass.tag(w, h, how),
    said(w, h, { p, u, style, tone = p.accent }) {
      const lean = style.slant ? 16 * u : 0;
      const line = 4 * u;
      const under = poly([[lean * (line / h), h - line], [w - lean, h - line], [w - lean, h], [0, h]]);
      return [{ d: shapeOf(sharper(style), w, h, { u, slant: 16 }), fill: p.panel, alpha: Math.max(0.8, p.see) }, { d: under, fill: tone }];
    },
    main(w, h, { p, u, style, round }) {
      const d = shapeOf(style, w, h, { u, round });
      const [a, b] = [h * 0.32, 11 * u];
      const mark = (x) => poly([[x, h / 2 - a], [x + b, h / 2 - a], [x + b + a, h / 2], [x + b, h / 2 + a], [x, h / 2 + a], [x + a, h / 2]]);
      const marks = round || w < 195 * u ? [] : [0, 1, 2].map((i) => ({ d: mark(w - (24 + 21 * i) * u - a), fill: p.onAccent, alpha: 0.34 - i * 0.11 }));
      return [{ d, fill: down(h, ...p.button.stops) }, ...seamOf(p, shapeOf(style, w, h, { u, round, inset: u }), u), ...marks];
    },
    quiet: (w, h, { p, u, style, round }) => [{ d: shapeOf(style, w, h, { u, round }), fill: p.quiet }],
    icon: (w, h, { p, u, style }) => [{ d: shapeOf(style, w, h, { u }), fill: p.panel, alpha: p.see }],
    /** Leaning plates; the round ones of a game with round corners stay round. */
    padLine(w, h, { u, style, way, inset = 0 }) {
      const arrow = way === 'left' || way === 'right';
      return shapeOf(arrow ? sharper(style) : style, w, h, { u, slant: 14, inset, big: true });
    },
    pad(w, h, how) {
      const { p, u, style, on } = how;
      const d = SURFACES.glass.padLine(w, h, how);
      if (on) return [{ d, fill: p.button.fill }, { d, stroke: '#ffffff', width: 2.4 * u }];
      const sharp = style.corners === 'cut' || style.corners === 'square';
      const lean = style.slant ? Math.min(14 * u, w / 3) : 0;
      const line = 5 * u;
      const end = how.way === 'left' || how.way === 'right' || style.corners !== 'cut' ? 0 : 15 * u;
      const under = poly([[lean * (line / h), h - line], [w - lean - Math.max(0, end - line), h - line], [w - lean - end, h], [0, h]]);
      return [
        { d, fill: p.panel, alpha: p.padSee },
        { d, stroke: p.ink, width: Math.max(1.4, style.border) * u, alpha: 0.42 },
        ...(sharp ? [{ d: under, fill: p.accent }] : []),
      ];
    },
    title: (w, h, { p, u }) => [{ d: poly([[0, 0], [7 * u, 0], [7 * u, h], [0, h]]), fill: p.accent }],
    step(w, h, { p, u, style, on }) {
      return [
        { d: shapeOf(style, w, h, { u }), fill: on ? p.button.fill : p.panel, alpha: on ? 1 : Math.max(p.see, 0.8) },
        { d: poly([[0, 0], [w, 0], [w, 4 * u], [0, 4 * u]]), fill: on ? p.onAccent : p.ink, alpha: 0.35 },
      ];
    },
    spot: () => [], face: () => [],
  },
  ']surface:glass': 0,
  '[surface:paper': 0,
  paper: {
    bar: (w, h, u) => byHand(corners4(0, 0, w, h, 2 * u), 0.8 * u, 26 * u, 4),
    /** Dots to fill in, as on a form. */
    dots(w, h, pieces) {
      const r = Math.min(h / 2, w / pieces / 2 - 1);
      return Array.from({ length: pieces }, (_, i) => byHand(ring(((i + 0.5) * w) / pieces, h / 2, r, r, 9), r * 0.08, 40, i + 3)).flat();
    },
    sheet(w, h, { p, u, style, seed, round, big = false, face = p.panel, line = style.border, alpha = 1, drop = big ? 5 : 3 }) {
      const d = shapeOf(style, w, h, { u, big, round, seed });
      return [
        { d: moved(d, (x, y) => [x + drop * 0.7 * u, y + drop * u]), fill: SHADOW, alpha: 0.34 },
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
        ...SURFACES.paper.sheet(w, h, { ...how, big: true, alpha: p.see, line: how.style.border * 0.6 }),
        { d: lines, stroke: p.second, width: u, alpha: p.ruled },
        { d: byHand([[x, -9 * u], [x + wide, -12 * u], [x + wide + 2 * u, 9 * u], [x + 3 * u, 12 * u]], 1.3 * u, 9 * u, seed + 5), fill: '#ecd58a', alpha: 0.86 },
      ];
    },
    card: (w, h, how) => SURFACES.paper.panel(w, h, how),
    tag: (w, h, how) => SURFACES.paper.sheet(w, h, how),
    plate: (w, h, how) => SURFACES.paper.sheet(w, h, how),
    /** A yellow note that sticks. */
    hint: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how, style: { ...how.style, corners: 'square' }, face: STICKY, line: 0 }),
    /** A strip torn off a sheet, with a line under the words. */
    said(w, h, { p, u, seed, tone = p.accent }) {
      const n = Math.max(3, Math.round(h / (8 * u)));
      const torn = (x, way) => Array.from({ length: n }, (_, i) => [x + (i % 2 ? 7 : 0) * u * way, way > 0 ? h - ((i + 0.5) * h) / n : ((i + 0.5) * h) / n]);
      const d = byHand([[4 * u, 0], [w - 4 * u, 2 * u], ...torn(w, -1), [w - 5 * u, h], [5 * u, h - 2 * u], ...torn(0, 1)], 1.1 * u, 60 * u, seed);
      const under = byHand([[w * 0.1, h - 13 * u], [w * 0.9, h - 14 * u], [w * 0.91, h - 8 * u], [w * 0.1, h - 8 * u]], 1.2 * u, 24 * u, seed + 2);
      return [{ d: moved(d, (x, y) => [x + 2 * u, y + 5 * u]), fill: SHADOW, alpha: 0.42 }, { d, fill: PAPER }, { d: under, fill: tone, alpha: 0.6 }];
    },
    main(w, h, how) {
      const { p, u, style, seed, round } = how;
      const d = shapeOf(style, w, h, { u, round, seed });
      const inner = shapeOf(style, w, h, { u, round, seed: seed + 3, inset: 5 * u });
      return [
        { d: moved(d, (x, y) => [x + 3 * u, y + 5 * u]), fill: SHADOW, alpha: 0.38 },
        { d, fill: PAPER }, { d, stroke: p.dark, width: Math.max(1.5, style.border * 0.7) * u },
        { d: inner, fill: p.button.fill },
      ];
    },
    quiet: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how, face: PAPER, drop: 2.5 }),
    icon: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how, face: PAPER }),
    /** Cut out by hand: arrows, a yellow note, and a sticker with a wavy edge. */
    padLine(w, h, { u, way, seed, inset = 0 }) {
      const much = 0.9 * u;
      if (way === 'large') {
        const r = Math.min(w, h) / 2 - inset;
        return inset ? byHand(ring(w / 2, h / 2, r, r), much, 40, seed) : byHand(Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; const far = r * (i % 2 ? 0.9 : 1.03); return [w / 2 + Math.cos(a) * far, h / 2 + Math.sin(a) * far]; }), 0, 40, seed);
      }
      if (way === 'left' || way === 'right') {
        const d = byHand([[2 * u, h / 2], [w * 0.36, h * 0.07], [w * 0.41, h * 0.05], [w - 3 * u, h * 0.09], [w - 2 * u, h * 0.9], [w * 0.41, h * 0.95], [w * 0.36, h * 0.93]], much, 60 * u, seed);
        return way === 'left' ? d : mirrored(d, w);
      }
      return byHand(corners4(3 * u, 3 * u, w - 6 * u, h - 6 * u, 2 * u), much, 34 * u, seed);
    },
    pad(w, h, how) {
      const { p, u, way, on } = how;
      const d = SURFACES.paper.padLine(w, h, how);
      if (on) return [{ d, fill: p.button.fill }, { d, stroke: p.dark, width: 2.4 * u }];
      return [
        { d: moved(d, (x, y) => [x + 3 * u, y + 5 * u]), fill: SHADOW, alpha: 0.36, cast: true },
        { d, fill: way === 'small' ? STICKY : PAPER, alpha: 0.95 }, { d, stroke: p.dark, width: 2.2 * u },
      ];
    },
    title(w, h, { p, u, seed }) {
      const line = [[-4 * u, h - 5 * u], [w * 0.5, h - 7 * u], [w + 6 * u, h - 6 * u], [w + 4 * u, h - 1 * u], [w * 0.45, h - 2 * u], [-3 * u, h]];
      return [{ d: byHand(line, 0.9 * u, 40 * u, seed), fill: p.accent, alpha: 0.95 }];
    },
    step: (w, h, how) => SURFACES.paper.sheet(w, h, { ...how, face: how.on ? how.p.button.fill : how.p.panel }),
    face: () => [],
    /** A rubber stamp. */
    spot(w, h, { p, u, seed }) {
      const r = Math.min(w, h) / 2;
      return [
        { d: byHand(ring(w / 2, h / 2, r, r, 22), 1.3 * u, 40, seed), stroke: p.accentInk, width: 5 * u, alpha: 0.92 },
        { d: byHand(ring(w / 2, h / 2, r - 8 * u, r - 8 * u, 18), 1 * u, 40, seed + 2), stroke: p.accentInk, width: 1.8 * u, alpha: 0.85 },
      ];
    },
  },
  ']surface:paper': 0,
  '[surface:metal': 0,
  metal: {
    bar: (w, h, u, pieces, style) => smooth(style, w, h, u),
    /** The edge of everything: light, dark where the ground is mirrored, light again. */
    rim: (c, h) => down(h, [0, blend(c, '#ffffff', 0.9)], [0.3, blend(c, '#10161f', 0.45)], [0.5, blend(c, '#ffffff', 0.75)], [0.72, blend(c, '#10161f', 0.6)], [1, blend(c, '#ffffff', 0.35)]),
    steel(w, h, { p, u, style, round, big = false }) {
      const d = shapeOf(style, w, h, { u, big, round });
      return [
        { d: moved(d, (x, y) => [x, y + 3 * u]), fill: '#05080d', alpha: 0.34 },
        { d, fill: down(h, ...p.stops), alpha: p.see },
        { d: shapeOf(style, w, h, { u, big, round, inset: 1.25 * u }), stroke: SURFACES.metal.rim(p.panel, h), width: Math.max(2.5, style.border) * u },
        { d, stroke: '#2a323d', width: u, alpha: 0.65 },
      ];
    },
    /** Four or two screws in the corners of a plate. */
    screws(w, h, u, at) {
      const r = 3.4 * u;
      const all = at.map(([x, y]) => [x * u + (x < 0 ? w : 0), y * u + (y < 0 ? h : 0)]);
      return [
        { d: all.flatMap(([x, y]) => circle(x, y, r)), fill: '#8b95a1' }, { d: all.flatMap(([x, y]) => circle(x, y, r)), stroke: '#2a323d', width: 0.9 * u, alpha: 0.8 },
        { d: all.flatMap(([x, y], i) => { const a = 0.5 + i * 1.3; const [c, s] = [Math.cos(a) * r * 0.8, Math.sin(a) * r * 0.8]; return ['M', x - c, y - s, 'L', x + c, y + s]; }), stroke: '#20262f', width: 1.3 * u },
      ];
    },
    panel: (w, h, how) => [...SURFACES.metal.steel(w, h, { ...how, big: true }), ...(h > 80 * how.u ? SURFACES.metal.screws(w, h, how.u, how.style.corners === 'pill' ? [[17, 17], [-17, 17], [17, -17], [-17, -17]] : [[11, 11], [-11, 11], [11, -11], [-11, -11]]) : [])],
    card: (w, h, how) => SURFACES.metal.panel(w, h, how),
    /** A dark window with a steel edge, as numbers have in a dashboard. */
    tag(w, h, { p, u, style, round }) {
      const inside = shapeOf(style, w, h, { u, round, inset: 3 * u });
      return [
        { d: moved(shapeOf(style, w, h, { u, round }), (x, y) => [x, y + 3 * u]), fill: '#05080d', alpha: 0.34 },
        { d: inside, fill: down(h, [0, '#05080c'], [0.5, NIGHT], [1, '#1d2530']), alpha: 0.94 },
        { d: shapeOf(style, w, h, { u, round, inset: 2 * u }), stroke: SURFACES.metal.rim(p.panel, h), width: 4 * u },
        { d: inside, stroke: '#000000', width: 1.2 * u, alpha: 0.6 },
      ];
    },
    plate: (w, h, how) => SURFACES.metal.tag(w, h, how),
    hint: (w, h, how) => SURFACES.metal.tag(w, h, how),
    /** A steel plate with screws and a coloured lamp under the words. */
    said(w, h, how) {
      const { p, u, tone = p.accent } = how;
      const lamp = rounded(w * 0.2, h - 10 * u, w * 0.6, 4 * u, 2 * u);
      return [
        ...SURFACES.metal.steel(w, h, { ...how, p: { ...p, see: p.saidSee }, style: { ...how.style, corners: 'round' } }),
        ...SURFACES.metal.screws(w, h, u, [[12, h / u / 2], [-12, h / u / 2]]),
        { d: lamp, fill: tone }, { d: lamp, stroke: '#2a323d', width: u, alpha: 0.8 },
      ];
    },
    main(w, h, how) {
      const { p, u, style, round } = how;
      const edge = (round ? 8 : 4) * u;
      const inner = shapeOf(style, w, h, { u, round, inset: edge });
      return [
        ...SURFACES.metal.steel(w, h, how),
        { d: inner, fill: down(h, ...p.button.stops) },
        ...(p.seam ? seamOf(p, inner, u) : [{ d: inner, stroke: '#05080d', width: 1.8 * u, alpha: 0.6 }]),
        ...(round ? [{ d: circle(w / 2, h / 2, w / 2 - edge - 4 * u), stroke: '#ffffff', width: 1.2 * u, alpha: 0.35 }] : []),
      ];
    },
    quiet: (w, h, how) => SURFACES.metal.steel(w, h, how),
    icon: (w, h, how) => SURFACES.metal.steel(w, h, { ...how, round: Math.abs(w - h) < 2 && how.style.corners === 'pill' }),
    /** The two halves of a rocker, a pedal, and a round button that starts an engine. */
    padLine(w, h, { u, way, inset = 0 }) {
      const [x, y, bw, bh] = [inset, inset, w - inset * 2, h - inset * 2];
      if (way === 'large' || !way) return circle(w / 2, h / 2, Math.min(bw, bh) / 2);
      if (way === 'small') return rounded(x, y, bw, bh, Math.max(3 * u, 15 * u - inset));
      const [far, near] = [Math.min(bh / 2, bw * 0.55), Math.max(3 * u, 9 * u - inset)];
      const d = rounded(x, y, bw, bh, [far, near, near, far]);
      return way === 'left' ? d : mirrored(d, w);
    },
    pad(w, h, how) {
      const { p, u, way, on } = how;
      const line = (inset) => SURFACES.metal.padLine(w, h, { ...how, inset: inset * u });
      // Rubber ribs over and under the word on a pedal, and at the outer end of the rocker.
      const rib = (x0, y0, x1, y1) => ['M', x0, y0, 'L', x1, y1];
      const side = way === 'left' ? 1 : -1;
      const from = way === 'left' ? 0 : w;
      const ribs = way === 'small' ? [15, 22, h / u - 22, h / u - 15].flatMap((y) => rib(17 * u, y * u, w - 17 * u, y * u))
        : way === 'large' ? [] : [0, 1, 2].flatMap((i) => rib(from + side * (14 + i * 6) * u, h * (0.4 - i * 0.05), from + side * (14 + i * 6) * u, h * (0.6 + i * 0.05)));
      return [
        { d: moved(line(0), (x, y) => [x, y + 3 * u]), fill: '#05080d', alpha: 0.36, cast: true },
        { d: line(3), fill: on ? p.button.fill : down(h, [0, '#222b36'], [1, NIGHT]), alpha: on ? 1 : 0.92 },
        ...(ribs.length ? [{ d: ribs, stroke: on ? p.onAccent : '#8b95a1', width: 2.6 * u, alpha: on ? 0.4 : 0.6 }] : []),
        ...(on ? [{ d: line(7), stroke: '#000000', width: 4 * u, alpha: 0.28 }] : []),
        { d: line(2.5), stroke: SURFACES.metal.rim(p.panel, h), width: 5 * u },
        { d: line(5), stroke: '#000000', width: 1.2 * u, alpha: 0.5 },
      ];
    },
    title(w, h, { p, u }) {
      const ends = blend(p.accent, '#ffffff', 0.1);
      return [{ d: poly([[0, h - 2 * u], [w, h - 2 * u], [w, h], [0, h]]), fill: { from: [0, 0], to: [w, 0], stops: [[0, ends], [0.5, '#ffffff'], [1, ends]] } }];
    },
    step(w, h, { p, u, on, ...how }) {
      const cap = Math.min(h, 13 * u);
      const body = poly([[4 * u, cap * 0.6], [w - 4 * u, cap * 0.6], [w - 4 * u, h], [4 * u, h]]);
      return [
        { d: body, fill: on ? down(h, ...p.button.stops) : down(h, [0, blend(p.panel, '#1d2633', 0.72)], [1, blend(p.panel, '#0a0e14', 0.9)]) },
        ...SURFACES.metal.steel(w, cap, { ...how, p, u, style: { ...how.style, corners: 'pill' } }),
      ];
    },
    spot: () => [], face: () => [],
  },
  ']surface:metal': 0,
};
/** Cut corners look ragged on a small leaning plate. */
const sharper = (style) => (style.corners === 'cut' ? { ...style, corners: 'square' } : style);

/**
 * The shapes behind a box of `w` x `h`. `name` is what it is: panel, card (over everything), tag (a small plate), plate
 * (behind numbers while playing), hint, said (a word that flashes up), main (the button that matters), quiet (the
 * others), icon, pad (held while playing), title, step (of a podium), spot (round the place at the finish). `how`:
 * round, on (pressed or chosen), way (which pad: left, right, small, large), tone (the colour of what is said), seed
 * (so that no two edges cut by hand are the same).
 */
export const skin = (style, palette, name, w, h, u, how = {}) => SURFACES[style.surface][name](w, h, { p: palette, u, style, seed: 1, ...how });

/** The line along the edge of a pad, `inset` points inside it, as points from the middle of the top. */
export const padEdge = (style, w, h, u, how) => roundFrom(SURFACES[style.surface].padLine(w, h, { style, u, seed: 1, ...how }));

/** The colour of text on a skin, by its name in the palette, and the colours that may be behind that text. */
export function inkOn(style, p, name, on = false) {
  if (name === 'main' || (on && name === 'quiet') || (on && name === 'step' && style.surface === 'metal')) return ['onAccent', p.button.stops.map(([, colour]) => colour)];
  if (on && (name === 'pad' || name === 'step')) return ['onAccent', [p.button.fill]];
  return {
    '[surface:glass': 0,
    glass: () => ['ink', {
      quiet: [p.quiet], card: overGame(p.panel, Math.max(p.see, 0.93)), pad: overGame(p.panel, p.padSee), said: overGame(p.panel, Math.max(p.see, 0.8)),
      step: overGame(p.panel, Math.max(p.see, 0.8)),
    }[name] ?? p.grounds],
    ']surface:glass': 0,
    '[surface:paper': 0,
    paper: () => {
      if (name === 'hint') return ['dark', [STICKY]];
      if (name === 'pad') return ['dark', [...overGame(PAPER, 0.95), ...overGame(STICKY, 0.95)]];
      if (['quiet', 'icon', 'said'].includes(name)) return ['dark', [PAPER]];
      return ['ink', [...p.grounds, blend(p.panel, p.second, p.ruled)]];
    },
    ']surface:paper': 0,
    '[surface:metal': 0,
    metal: () => {
      if (name === 'face') return ['dark', ['#ffffff', '#dfe3e8']];
      if (name === 'said') return ['ink', p.stops.flatMap(([, colour]) => overGame(colour, p.saidSee))];
      if (name === 'step') return ['light', [blend(p.panel, '#1d2633', 0.72)]];
      if (['pad', 'tag', 'plate', 'hint'].includes(name)) return ['light', [...overGame('#1d2530', 0.92), NIGHT]];
      return ['ink', p.grounds];
    },
    ']surface:metal': 0,
  }[style.surface]();
}

// ---- Bars, switches ----

/** A smooth bar. */
const smooth = (style, w, h, u) => rounded(0, 0, w, h, { cut: 0, square: 0, round: Math.min(4 * u, h / 2), pill: h / 2 }[style.corners]);
/** The part of a bar that can fill, as marks: one piece, several, or dots. */
export function barShape(style, w, h, u, pieces = 0) {
  const of = SURFACES[style.surface];
  return pieces && of.dots ? of.dots(w, h, pieces) : of.bar(w, h, u, pieces, style);
}
/** The colours of a bar: what is not filled, and its edge. */
export const barLook = (style, p) => ({
  back: style.surface === 'paper' ? '#ffffff' : style.surface === 'metal' ? '#1a212b' : blend(p.panel, p.ink, 0.24),
  edge: style.surface === 'paper' ? p.ink : style.surface === 'metal' ? blend(p.panel, '#10161f', 0.5) : p.seam,
});

/** A switch that is on or off, 56 x 30 at size 1. */
export function switchShapes(style, p, w, h, u, on) {
  const track = shapeOf({ ...style, corners: style.surface === 'glass' ? style.corners : 'pill' }, w, h, { u, slant: 8, seed: 2 });
  const k = h - 8 * u;
  const x = on ? w - k - 5 * u : 5 * u;
  const knob = style.surface === 'glass' ? moved(shapeOf({ ...style, corners: style.corners === 'cut' ? 'square' : style.corners }, k * 1.05, k, { u, slant: 6 }), (a, b) => [a + x, b + 4 * u])
    : style.surface === 'paper' ? moved(byHand(ring(k / 2, k / 2, k / 2, k / 2), 0.8 * u, 40, 6), (a, b) => [a + x, b + 4 * u]) : circle(x + k / 2, h / 2, k / 2);
  return [
    { d: track, fill: on ? p.accent : style.surface === 'paper' ? blend(p.panel, p.ink, 0.16) : style.surface === 'metal' ? blend(p.panel, '#1d2633', 0.62) : blend(p.panel, p.ink, 0.3) },
    ...(style.surface === 'glass' ? (on ? seamOf(p, track, u) : []) : [{ d: track, stroke: style.surface === 'paper' ? p.ink : '#2a323d', width: (style.surface === 'paper' ? 2 : 1) * u }]),
    { d: knob, fill: style.surface === 'metal' ? { from: [0, 0], to: [0, h], stops: p.stops } : '#ffffff' },
    ...(style.surface === 'glass' ? [] : [{ d: knob, stroke: style.surface === 'paper' ? p.ink : '#2a323d', width: (style.surface === 'paper' ? 2 : 1) * u }]),
  ];
}
