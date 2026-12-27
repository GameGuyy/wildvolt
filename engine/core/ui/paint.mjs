// What each box of a screen looks like: its shapes and the colour of its text. The page and the kit both ask here.
import { iconShape, STAR } from './icons.mjs';
import { bow, circle, moved, poly } from './lines.mjs';
import { barLook, barShape, inkOn, padEdge, skin, switchShapes } from './skin.mjs';
import { blend, contrast, readable } from './style.mjs';

/** The name of the skin that a box has now: a button that cannot be used is quiet, a chosen one is bright. */
export const skinOf = (node) => (node.off ? 'quiet' : node.on && node.skin === 'quiet' ? 'main' : node.skin);

/** The same box always gets the same edge, wherever it stands. */
const seedOf = ([, , w, h]) => Math.round(w * 7 + h * 13);

/** Below this a button that is held is only a hint of itself, and its word is white with a dark edge, as on the open game. */
const FAINT = 0.35;
/**
 * How strongly a button that is held shows, for `see` from 0 to 1: in the middle as drawn, never quite gone. Between
 * the two is a step, because half a plate has no colour that words can be read on.
 */
const seen = (alpha, see) => (see < FAINT ? alpha * (0.1 + 0.7 * see) : see < 0.5 ? alpha * (1 - 1.8 * (0.5 - see)) : 1 - (1 - alpha) * (2 - 2 * see));

/**
 * { back, lit, front, needle }: the shapes behind a box, those while it is pressed (for what is held), the full part of
 * a bar, and what turns on a dial. `u` is the size of the screen.
 */
export function shapesOf(node, { style, p, unit: u, see = 0.5 }) {
  const [, , w, h] = node.box;
  const how = { round: node.round, on: node.on, way: node.way, tone: node.tone, seed: seedOf(node.box) % 97 };
  const out = {};
  const name = skinOf(node);
  if (name && !node.bare) {
    out.back = skin(style, p, name, w, h, u, how);
    if (name === 'pad' && see !== 0.5) out.back = out.back.map((shape) => (shape.cast && see > 0.5 ? shape : { ...shape, alpha: seen(shape.alpha ?? 1, see) }));
    if (name === 'pad') out.lit = skin(style, p, name, w, h, u, { ...how, on: true });
  }
  if (node.kind === 'icon') out.icon = node.name;
  if (node.kind === 'stars') {
    const each = w / node.all;
    const k = Math.min(each, h) / 24;
    // `open`: on the game itself, which a screen darkens.
    const empty = node.open ? { fill: '#ffffff', alpha: 0.34 } : { glass: { fill: p.ink, alpha: 0.3 }, paper: { fill: p.ink, alpha: 0.2 }, metal: { fill: p.unlit } }[style.surface];
    const metal = style.stars ? [[0, blend(p.gold, '#ffffff', 0.55)], [0.5, p.gold], [1, blend(p.gold, '#000000', 0.25)]] : [[0, '#fff0b8'], [0.5, p.gold], [1, '#c07a00']];
    out.stars = Array.from({ length: node.all }, (_, i) => {
      const d = moved(STAR, (x, y) => [x * k + i * each, y * k + (h - 24 * k) / 2]);
      const edge = style.surface === 'paper' ? [{ d, stroke: p.ink, width: 1.4 * u }] : style.surface === 'metal' ? [{ d, stroke: '#1a212b', width: u, alpha: 0.7 }] : [];
      return i < node.won ? [{ d, fill: style.surface === 'metal' ? { from: [0, 0], to: [0, h], stops: metal } : p.gold }, ...(p.starSeam && !edge.length ? [{ d, stroke: p.starSeam, width: 1.4 * u }] : edge)] : [{ d, ...empty }, ...edge];
    });
  }
  if (node.kind === 'bar') {
    const d = barShape(style, w, h, u, node.pieces);
    const look = barLook(style, p);
    out.back = [{ d, fill: look.back, alpha: style.surface === 'glass' ? 0.85 : 1 }];
    out.front = [{ d, fill: p.accent }, ...(look.edge ? [{ d, stroke: look.edge, width: 1.3 * u }] : [])];
    if (look.edge) out.back.push({ d, stroke: look.edge, width: 1.3 * u });
  }
  if (node.kind === 'dial') Object.assign(out, dial(style, p, w, h, u, node.half));
  if (node.kind === 'ring') {
    const { surface } = style;
    const inset = { glass: 7, paper: 14, metal: 10.5 }[surface] * u;
    out.ring = { line: padEdge(style, w, h, u, { way: node.way, inset }), width: (surface === 'glass' ? 6 : 7) * u, full: p.accent, mark: surface === 'paper' ? '#f0a800' : '#ffcf33' };
    out.back = [{ d: poly(out.ring.line, true), stroke: surface === 'paper' ? p.dark : '#ffffff', width: out.ring.width, alpha: p.seam ? 0.6 : 0.22 }];
  }
  if (node.kind === 'switch') out.back = switchShapes(style, p, w, Math.min(h, 30 * u), u, node.on).map((shape) => lower(shape, (h - Math.min(h, 30 * u)) / 2));
  if (node.kind === 'knob') out.back = [{ d: circle(w / 2, h / 2, w / 2 - 1), fill: style.surface === 'glass' ? p.ink : p.accent, alpha: 0.95 }, { d: circle(w / 2, h / 2, w / 2 - 2), stroke: '#000000', width: 2 * u, alpha: 0.35 }];
  if (node.kind === 'field') out.back = [{ d: poly([[0, 0], [w, 0], [w, h], [0, h]]), fill: style.surface === 'glass' ? '#05070c' : '#ffffff' }, { d: poly([[0, 0], [w, 0], [w, h], [0, h]]), stroke: p.ink, width: 1.2 * u, alpha: 0.4 }];
  if (node.kind === 'drawing') out.back = node.shapes(w, h);
  if (node.line) out.back = [...(out.back ?? []), { d: ['M', 0, h, 'L', w, h], stroke: p.ink, width: 1, alpha: 0.16 }];
  return out;
}
const lower = (shape, y) => ({ ...shape, d: moved(shape.d, (a, b) => [a, b + y]) });

/** How far a needle turns, in degrees from straight up, for a part from 0 to 1. */
export const needleAngle = (value, half) => (half ? -100 : -130) + Math.min(1, Math.max(0, value)) * (half ? 200 : 260);
/** Where the needle of a dial of `w` x `h` turns. */
export const dialMiddle = (w, h, half) => [w / 2, half ? h - w * 0.24 : h / 2];

function dial(style, p, w, h, u, half) {
  const [cx, cy] = dialMiddle(w, h, half);
  const r = Math.min(w / 2, cy) - 2 * u;
  const at = (degrees, far) => { const a = ((degrees - 90) * Math.PI) / 180; return [cx + Math.cos(a) * far, cy + Math.sin(a) * far]; };
  const [from, to] = [needleAngle(0, half), needleAngle(1, half)];
  const ticks = (n, inner, outer) => Array.from({ length: n + 1 }, (_, i) => { const a = from + ((to - from) * i) / n; return ['M', ...at(a, inner), 'L', ...at(a, outer)]; }).flat();
  const rad = (d) => ((d - 90) * Math.PI) / 180;
  const metal = style.surface === 'metal';
  const face = half ? [...bow(cx, cy, r, rad(-118), rad(118)), 'Z'] : circle(cx, cy, r);
  const ink = metal ? '#161c25' : p.ink;
  return {
    back: [
      { d: moved(face, (x, y) => [x, y + 2.5 * u]), fill: '#05080d', alpha: 0.32 },
      { d: face, fill: metal ? { from: [0, 0], to: [0, h], stops: [[0, '#ffffff'], [1, '#dfe3e8']] } : p.panel },
      { d: bow(cx, cy, r * 0.8, rad(to - (to - from) * 0.22), rad(to)), stroke: p.accent, width: r * 0.09 },
      { d: ticks(half ? 16 : 10, r * 0.78, r * 0.87), stroke: ink, width: 1.1 * u }, { d: ticks(half ? 8 : 5, r * 0.7, r * 0.87), stroke: ink, width: 1.9 * u },
      { d: face, stroke: { from: [0, 0], to: [0, h], stops: [[0, '#ffffff'], [0.45, '#7b8592'], [0.6, '#eef1f4'], [1, '#59626e']] }, width: 4 * u },
      { d: face, stroke: '#1a212b', width: 0.9 * u, alpha: 0.6 },
    ],
    // Round a number in the middle, only the end of the needle is seen.
    needle: half ? [{ d: poly([[cx - 2.8 * u, cy - r * 0.62], [cx + 2.8 * u, cy - r * 0.62], [cx + 1 * u, cy - r * 0.9], [cx - 1 * u, cy - r * 0.9]]), fill: p.accent }] : [{ d: poly([[cx - 1.7 * u, cy + r * 0.16], [cx + 1.7 * u, cy + r * 0.16], [cx + 0.7 * u, cy - r * 0.76], [cx - 0.7 * u, cy - r * 0.76]]), fill: p.accent }, { d: circle(cx, cy, r * 0.1), fill: '#161c25' }],
  };
}

/** An icon as shapes. `halo` is the dark edge that inkOf gives. */
export function iconOf(node, style, { colour, halo }) {
  const px = Math.min(node.box[2], node.box[3]);
  const shape = iconShape(style, node.name, px, colour);
  return halo ? [{ d: shape.d, stroke: halo, width: (shape.width ?? 0) + px * 0.1, alpha: 0.6 }, shape] : [shape];
}

/**
 * The colour of a text or an icon: { colour, on, halo }. `skins` are the boxes round it that have a skin, the nearest
 * last, `on` the colours that may be behind it, and `halo` a dark edge for what stands on the game itself.
 */
export function inkOf(node, skins, { style, p, see = 0.5 }, on = false) {
  const box = skins.at(-1);
  if (!box || node.ink === 'bright' || node.ink === 'goldBright') return { colour: node.ink === 'goldBright' ? '#ffd75e' : '#ffffff', on: [], halo: '#06080e' };
  const skinned = skinOf(box);
  const [name, grounds] = inkOn(style, p, skinned, on || Boolean(box.on));
  const base = p[name];
  if (box.skin === 'pad' && see < 0.5 && !on && !box.on && (see < FAINT || contrast(base, '#000000') > 10)) return { colour: '#ffffff', on: [], halo: '#06080e' };
  if (box.off) return { colour: readable(blend(base, grounds[0], 0.35), grounds, base), on: grounds };
  if (skinned === 'main') return { colour: base, on: grounds };
  const wish = node.tone ?? { dim: blend(base, grounds[0], 0.28), accentInk: p.accent, goldInk: '#ffc93c' }[node.ink];
  return { colour: wish ? readable(wish, grounds, base) : base, on: grounds };
}
