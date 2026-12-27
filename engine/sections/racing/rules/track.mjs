// Turns a drawn line of pieces into a road that can be driven: evenly spaced points with their axes, width and bend.
import { KMH, airTime, riseFrom } from './handling.mjs';
import { RADIANS, TURN, atan2, clamp, cos, ease, mix, sin, wrapAngle } from '../../../core/maths.mjs';

export const BOOST_WIDTH = 4;
export const BOOST_LENGTH = 7;

const STEP = 2;
const FINE_STEP = 0.5;
const MAX_LENGTH = 12_000;
const MIN_LENGTH = 400;
/** The road runs into the bend and out of it over this many metres. */
const BEND_EASE = 24;
/** Straight road before the start line of a loop, and after the finish line of a sprint. */
const RUN_IN = 40;
const RUN_OFF = 80;
/** Two roads that cross need this much height between them. */
const CLEARANCE = 6;
const MAX_SLOPE = 0.3;
/** The piece number of the stretch that the engine adds to close a loop. */
const CLOSING = -1;

// A section is a stretch with one bend: `turn` radians in all (right is positive), run into over `soft` metres.
const straight = (length, piece) => ({ length, turn: 0, soft: 0, piece });
function bend(turn, radius, piece) {
  const arc = Math.abs(turn) * radius;
  const soft = Math.min(BEND_EASE, arc * 0.6);
  return { length: arc + soft, turn, soft, piece };
}

/** How much of the section's turn is done after `u` metres, from 0 to 1. */
function turned({ length, soft }, u) {
  if (soft === 0) return 0;
  const run = (d) => {
    const t = d / soft;
    return soft * t * t * t * (1 - t / 2);
  };
  const whole = length - soft;
  if (u < soft) return run(u) / whole;
  if (u > length - soft) return 1 - run(length - u) / whole;
  return (u - soft / 2) / whole;
}

/** Where `length` metres of a section lead: metres to the right and ahead, seen from its start. */
function reach(section, length, step) {
  const parts = Math.max(6, Math.ceil(length / step));
  let right = 0;
  let ahead = 0;
  for (let i = 0; i < parts; i++) {
    const angle = section.turn * turned(section, length * (i + 0.5) / parts);
    right += sin(angle);
    ahead += cos(angle);
  }
  const part = length / parts;
  return { right: right * part, ahead: ahead * part };
}

/** The main road at a fork: out to one side, back past the middle and in again, `length` metres on as the crow flies. */
function detour(length, side, out, piece) {
  const shape = (angle, radius) => {
    const part = (turn) => ({ length: radius * (Math.abs(turn) + angle * 0.35), turn, soft: radius * angle * 0.35, piece });
    return [part(-side * angle), part(2 * side * angle), part(-side * angle)];
  };
  // The way back mirrors the way out, so half of it is enough: to the middle of the second bend.
  const measure = (angle) => {
    const [first, second] = shape(angle, 1);
    const a = reach(first, first.length, first.length / 60);
    const b = reach(second, second.length / 2, first.length / 60);
    const heading = first.turn;
    return {
      ahead: 2 * (a.ahead + b.ahead * cos(heading) - b.right * sin(heading)),
      out: Math.abs(a.right + b.ahead * sin(heading) + b.right * cos(heading)),
    };
  };
  let low = 0.05;
  let high = 1.3;
  for (let i = 0; i < 40; i++) {
    const middle = (low + high) / 2;
    const m = measure(middle);
    if (m.out / m.ahead < out / length) low = middle;
    else high = middle;
  }
  return shape(low, length / measure(low).ahead);
}

function sectionsOf(def) {
  const sections = [];
  def.pieces.forEach((piece, index) => {
    const side = piece.side === 'left' ? -1 : 1;
    if (piece.kind === 'turn') sections.push(bend(side * piece.degrees * RADIANS, piece.radius, index));
    else if (piece.kind === 'fork') {
      sections.push(...detour(piece.length, side, Math.max(piece.width + 6, piece.length * 0.2), index));
    } else sections.push(straight(piece.length, index));
  });
  return sections;
}

const total = (sections) => sections.reduce((sum, section) => sum + section.length, 0);

/** Follows the sections and notes every half metre: distance, place and heading. The start is at 0, 0 facing -z. */
function follow(sections) {
  const out = { s: [0], x: [0], z: [0], heading: [0], section: [0] };
  let [s, x, z, heading] = [0, 0, 0, 0];
  sections.forEach((section, index) => {
    const parts = Math.max(2, Math.ceil(section.length / FINE_STEP));
    const part = section.length / parts;
    for (let i = 1; i <= parts; i++) {
      const angle = heading + section.turn * turned(section, (i - 0.5) * part);
      x += sin(angle) * part;
      z -= cos(angle) * part;
      out.s.push(s + i * part);
      out.x.push(x);
      out.z.push(z);
      out.heading.push(heading + section.turn * turned(section, i * part));
      out.section.push(index);
    }
    s += section.length;
    heading += section.turn;
  });
  return out;
}

/** A small turn gets a wide bend, or it would be a kink. */
const closingBend = (turn, radius) => bend(turn, Math.max(radius, 25 / Math.max(0.05, Math.abs(turn))), CLOSING);

/** The sections that lead from the end of the road back to its start: a bend, a straight and a bend. Shortest first. */
function waysHome(end, roomy) {
  const found = [];
  const radii = [160, 120, 90, 70, 55, 45, 35].filter((radius) => radius >= roomy);
  if (!radii.length) radii.push(roomy);
  for (const runIn of [RUN_IN, 0]) {
    for (const radius of radii) {
      for (const [first, second] of [[1, 1], [-1, -1], [1, -1], [-1, 1]]) {
        const measure = (angle, step = 3) => {
          const heading = end.heading + first * angle;
          const back = second * -heading;
          const one = closingBend(first * angle, radius);
          const two = closingBend(second * (back - TURN * Math.floor(back / TURN)), radius);
          const a = reach(one, one.length, step);
          const b = reach(two, two.length, step);
          const x = -end.x - a.right * cos(end.heading) - a.ahead * sin(end.heading) - b.right * cos(heading) - b.ahead * sin(heading);
          const z = runIn - end.z - a.right * sin(end.heading) + a.ahead * cos(end.heading) - b.right * sin(heading) + b.ahead * cos(heading);
          return { one, two, aside: x * cos(heading) + z * sin(heading), ahead: x * sin(heading) - z * cos(heading) };
        };
        // Look roughly for where the way home fits, then find the exact angle there.
        const parts = 48;
        let before = measure(0, 9);
        for (let i = 1; i <= parts; i++) {
          const now = measure(TURN * i / parts, 9);
          if (before.aside * now.aside <= 0) {
            let [low, high, lowSide] = [TURN * (i - 1) / parts, TURN * i / parts, before.aside];
            let middle = before;
            for (let n = 0; n < 32; n++) {
              const at = (low + high) / 2;
              middle = measure(at);
              if (middle.aside * lowSide > 0) [low, lowSide] = [at, middle.aside];
              else high = at;
            }
            if (Math.abs(middle.aside) < 0.01 && middle.ahead >= 0) {
              const sections = [middle.one, straight(middle.ahead, CLOSING), middle.two, straight(runIn, CLOSING)].filter((x) => x.length > 0.001);
              const turning = Math.abs(middle.one.turn) + Math.abs(middle.two.turn);
              const cost = total(sections) + 60 * turning + (radius < 70 ? 80 : 0) + (runIn ? 0 : 60);
              found.push({ sections, cost });
            }
          }
          before = now;
        }
      }
    }
  }
  return found.sort((a, b) => a.cost - b.cost);
}

/** Is `a` on a shortcut and `b` on the main road beside it, or on the way into it or out of it? */
const besideFork = (a, b) => a.fork !== null && b.fork === null && b.s > a.fork.from - 60 && b.s < a.fork.to + 60;

/** Tells the first place where the road meets itself without room for a bridge, or null. */
function firstCrossing(points, length, loop) {
  const size = 40;
  const cells = new Map();
  const key = (cx, cz) => (cx + 2000) * 4096 + cz + 2000;
  for (const p of points) {
    const [cx, cz] = [Math.floor(p.x / size), Math.floor(p.z / size)];
    for (let dx = -1; dx <= 1; dx++) {
      for (let dz = -1; dz <= 1; dz++) {
        for (const q of cells.get(key(cx + dx, cz + dz)) ?? []) {
          const near = (p.width + q.width) / 2 + 2;
          let apart = Math.abs(p.s - q.s);
          if (loop) apart = Math.min(apart, length - apart);
          // A stretch of the same bend, or a shortcut beside its own main road, is meant to be near.
          if (apart < near * 2.5 || besideFork(p, q) || besideFork(q, p)) continue;
          const x = p.x - q.x;
          const z = p.z - q.z;
          if (x * x + z * z < near * near && Math.abs(p.y - q.y) < CLEARANCE) return [q, p];
        }
      }
    }
    const here = key(cx, cz);
    if (cells.has(here)) cells.get(here).push(p);
    else cells.set(here, [p]);
  }
  return null;
}

/** Heights between knots with even slopes: no steps between climbs, and flat pieces stay flat. */
function heightsOf(knots, loop) {
  const slopes = knots.slice(1).map((knot, i) => (knot.y - knots[i].y) / Math.max(1, knot.s - knots[i].s));
  const last = slopes.length;
  const meet = (a, b) => (a * b <= 0 ? 0 : 2 * a * b / (a + b));
  const at = knots.map((knot, i) => {
    if (knot.flat) return 0;
    if (i > 0 && i < last) return meet(slopes[i - 1], slopes[i]);
    return loop ? meet(slopes[last - 1], slopes[0]) : 0;
  });
  if (loop && (knots[0].flat || knots[last].flat)) at[0] = at[last] = 0;
  let k = 0;
  return (s) => {
    while (k < last - 1 && s > knots[k + 1].s) k++;
    while (k > 0 && s < knots[k].s) k--;
    const run = Math.max(1, knots[k + 1].s - knots[k].s);
    const t = clamp((s - knots[k].s) / run, 0, 1);
    const [t2, t3] = [t * t, t * t * t];
    return knots[k].y * (2 * t3 - 3 * t2 + 1) + knots[k + 1].y * (3 * t2 - 2 * t3)
      + run * (at[k] * (t3 - 2 * t2 + t) + at[k + 1] * (t3 - t2));
  };
}

const emptyTrack = (count, length, loop) => ({
  length, loop, step: loop ? length / count : length / (count - 1), count, finish: length,
  pos: new Float32Array(3 * count), forward: new Float32Array(3 * count), right: new Float32Array(3 * count), up: new Float32Array(3 * count),
  width: new Float32Array(count), wallLeft: new Float32Array(count), wallRight: new Float32Array(count), curve: new Float32Array(count), heading: new Float64Array(count),
  scenery: [], boosts: [], ramps: [], forks: [], problems: [],
});

/** Sets the axes of one point from its heading, slope and bank. */
function setAxes(track, i, heading, slope, bank) {
  const flat = 1 / Math.sqrt(1 + slope * slope);
  const [sh, ch] = [sin(heading), cos(heading)];
  const forward = [sh * flat, slope * flat, -ch * flat];
  const side = [ch, 0, sh];
  const top = [-sh * slope * flat, flat, ch * slope * flat];
  const [sb, cb] = [sin(bank), cos(bank)];
  for (let a = 0; a < 3; a++) {
    track.forward[3 * i + a] = forward[a];
    track.right[3 * i + a] = side[a] * cb - top[a] * sb;
    track.up[3 * i + a] = top[a] * cb + side[a] * sb;
  }
}

/** Adds what is missing between the last piece and the start line. Says so in `fault` when that is not reasonable. */
function closeLoop(def, sections, fault) {
  const last = def.pieces.length - 1;
  const roomy = Math.ceil(def.width / 2 + 8);
  const ends = follow(sections);
  const at = ends.s.length - 1;
  const end = { x: ends.x[at], z: ends.z[at], heading: ends.heading[at] };
  const turning = end.heading;
  // A loop turns round once. A figure eight turns as much to the left as to the right, so its turns add up to 0.
  const off = Math.round(turning / TURN) * TURN - turning;
  const isBend = (section) => def.pieces[section.piece].kind === 'turn';
  const all = sections.reduce((sum, section) => sum + (isBend(section) ? Math.abs(section.turn) : 0), 0);
  if (Math.sqrt(end.x * end.x + end.z * end.z) < 25 && Math.abs(off) < 10 * RADIANS && all > TURN * 0.95) {
    // Nearly closed already: spread the small rest of the turn over the bends, and the rest of the way over the road.
    const nudged = sections.map((section) => (isBend(section) ? { ...section, turn: section.turn + off * Math.abs(section.turn) / all } : section));
    const again = follow(nudged);
    if (Math.sqrt(again.x[at] * again.x[at] + again.z[at] * again.z[at]) < 25) return { sections: nudged, added: 0, gap: '' };
  }
  const own = total(sections);
  const ways = waysHome(end, roomy);
  const longest = Math.max(300, own * 0.5);
  const crosses = (way) => {
    const whole = [...sections, ...way.sections];
    const line = follow(whole);
    const points = [];
    for (let i = 0; i < line.s.length; i += 12) {
      points.push({ x: line.x[i], z: line.z[i], y: 0, s: line.s[i], width: def.width, fork: null });
    }
    return firstCrossing(points, total(whole), true) !== null;
  };
  const best = ways.slice(0, 12).find((way) => total(way.sections) <= longest && !crosses(way)) ?? ways[0];
  const added = best ? total(best.sections) : 0;
  let gap = '';
  KIT: {
    const ahead = end.z * cos(end.heading) - end.x * sin(end.heading);
    const right = -end.x * cos(end.heading) - end.z * sin(end.heading);
    const way = [
      Math.abs(ahead) > 5 ? `${Math.round(Math.abs(ahead))} ${ahead > 0 ? 'ahead' : 'behind'}` : '',
      Math.abs(right) > 5 ? `${Math.round(Math.abs(right))} to the ${right > 0 ? 'right' : 'left'}` : '',
    ].filter(Boolean).join(' and ');
    gap = `Seen from the end of the last piece, the start line is ${Math.round(Math.sqrt(end.x * end.x + end.z * end.z))} m away${way ? ` (${way})` : ''}.`;
    if (!best || added > longest) {
      const sum = Math.round(turning / RADIANS);
      fault(last, `The loop cannot be closed. ${gap} `
        + `The turns add up to ${Math.abs(sum)} degrees ${sum < 0 ? 'left' : 'right'}; a loop needs about 360, and a figure eight about 0.`, 'error', LOOP);
    } else if (added > 450) {
      fault(last, `The engine had to add ${Math.round(added)} m of plain road to close the loop. Draw more of the way back yourself.`, 'warn', LOOP);
    }
  }
  return { sections: best ? [...sections, ...best.sections] : sections, added, gap };
}

/** Moves the points a little so that the road ends exactly where it starts. Shortcuts are moved whole. */
function meetStart(line, sections, def, added) {
  const at = line.s.length - 1;
  const [ex, ez] = [line.x[at], line.z[at]];
  const from = line.s[at] - added;
  const moves = (i) => (added ? line.s[i] > from : def.pieces[sections[line.section[i]].piece].kind !== 'fork');
  let way = 0;
  for (let i = 1; i <= at; i++) if (moves(i)) way += line.s[i] - line.s[i - 1];
  let done = 0;
  for (let i = 1; i <= at; i++) {
    if (moves(i)) done += line.s[i] - line.s[i - 1];
    const t = added ? ease(done / way) : done / way;
    line.x[i] -= ex * t;
    line.z[i] -= ez * t;
  }
}

/** Averages over `reach` samples to each side, so that the road widens and banks softly. */
function soften(values, reachOut, loop) {
  const n = values.length;
  return values.map((_, i) => {
    let sum = 0;
    for (let d = -reachOut; d <= reachOut; d++) sum += values[loop ? (i + d + n) % n : clamp(i + d, 0, n - 1)];
    return sum / (2 * reachOut + 1);
  });
}

/** The shortcut itself: straight from the edge of the main road back to the same edge further on. */
function buildFork(track, piece, from, to, start) {
  const side = piece.side === 'left' ? -1 : 1;
  const count = Math.max(2, Math.round(piece.length / STEP) + 1);
  const path = emptyTrack(count, piece.length, false);
  const main = Math.floor(from / track.step + 0.5) % track.count;
  const shift = side * (track.width[main] - piece.width) / 2;
  const [sh, ch] = [sin(start.heading), cos(start.heading)];
  for (let i = 0; i < count; i++) {
    const p = i * path.step;
    const t = p / piece.length;
    path.pos[3 * i] = start.x + shift * ch + p * sh;
    path.pos[3 * i + 1] = start.y + piece.climb * ease(t);
    path.pos[3 * i + 2] = start.z + shift * sh - p * ch;
    path.heading[i] = start.heading;
    path.width[i] = piece.width;
    setAxes(path, i, start.heading, piece.climb * 6 * t * (1 - t) / piece.length, 0);
  }
  const own = ONE_PLACE.includes(piece.scenery);
  path.scenery.push({ from: 0, to: piece.length, kind: piece.scenery, side: own ? 'both' : piece.side });
  for (const at of piece.boosts) path.boosts.push({ s: clamp(at, BOOST_LENGTH, piece.length - BOOST_LENGTH), x: 0 });

  // Where the two roads still lie on each other, the wall between them is open.
  const fork = { from, to, side: piece.side, path, split: 0, join: 0, pathSplit: 0, pathJoin: 0 };
  const wall = side > 0 ? track.wallRight : track.wallLeft;
  for (let i = Math.ceil(from / track.step); i * track.step <= to; i++) {
    const n = i % track.count;
    const half = track.width[n] / 2;
    const [dx, dz] = [track.pos[3 * n] - start.x, track.pos[3 * n + 2] - start.z];
    const aside = side * (dx * ch + dz * sh);
    const lean = track.right[3 * n] * ch + track.right[3 * n + 2] * sh;
    const outer = (Math.abs(shift) + piece.width / 2 - aside) / lean;
    const inner = (Math.abs(shift) - piece.width / 2 - aside) / lean;
    if (inner <= half) wall[n] = Math.max(half, outer);
    else {
      const p = (dx + track.right[3 * n] * half * side) * sh - (dz + track.right[3 * n + 2] * half * side) * ch;
      if (!fork.split) [fork.split, fork.pathSplit] = [i * track.step, p];
      [fork.join, fork.pathJoin] = [i * track.step, p];
    }
  }
  const [near, far] = side > 0 ? [path.wallLeft, path.wallRight] : [path.wallRight, path.wallLeft];
  for (let i = 0; i < count; i++) {
    const p = i * path.step;
    far[i] = piece.width / 2;
    near[i] = p < fork.pathSplit || p > fork.pathJoin ? piece.width / 2 + track.width[main] : piece.width / 2;
  }
  return fork;
}

/** Scenery kinds that belong over the shortcut itself, not beside the main road. */
const ONE_PLACE = ['tunnel', 'bridge', 'arches'];

const pieceName = (piece) => `${piece.kind}${piece.side ? ` ${piece.side}` : ''} ${piece.kind === 'turn' ? piece.degrees : Math.round(piece.length)}`;

const LOOP = { code: 'loop' };
/** What most pieces of road have. */
const USUAL = { side: '', degrees: 0, radius: 0, climb: 0, bank: 0, height: 0, spin: 'none', boosts: [], scenery: 'none' };

/** The game with only what is not usual in each piece of road, for its file: that is half of the words. */
export const shorter = (game) => ({
  ...game,
  tracks: game.tracks.map((track) => ({
    ...track, pieces: track.pieces.map((piece) => Object.fromEntries(Object.entries(piece).filter(([key, value]) => (key === 'boosts' ? value.length : value !== { ...USUAL, width: track.width }[key])))),
  })),
});

/**
 * Builds the road of one track. A line after `KIT:` checks it and is left out of the page, whose roads have passed.
 * `problems` says in words what is wrong with it; `faults` adds the piece, how bad it is, and LOOP when a better way back would mend it.
 */
export function buildTrack(given) {
  const def = { ...given, pieces: given.pieces.map((piece) => ({ ...USUAL, width: given.width, ...piece })) };
  const faults = [];
  const fault = (piece, text, level = 'error', more = {}) => faults.push({ piece, level, text, ...more });
  const { loop, pieces } = def;
  let sections = sectionsOf(def);
  const drawn = total(sections);
  if (drawn > MAX_LENGTH) {
    KIT: fault(0, `The road is ${Math.round(drawn / 100) / 10} km long. Keep it under ${MAX_LENGTH / 1000} km.`);
    let sum = 0;
    sections = sections.filter((section) => (sum += section.length) <= MAX_LENGTH);
  }
  if (!sections.length) sections = [straight(MIN_LENGTH, 0)];
  let added = 0;
  let gap = '';
  if (loop && drawn <= MAX_LENGTH) ({ sections, added, gap } = closeLoop(def, sections, fault));
  const line = follow(sections);
  if (loop) meetStart(line, sections, def, added);

  const length = total(sections);
  KIT: if (length < MIN_LENGTH) fault(0, `The road is only ${Math.round(length)} m long. Make it ${MIN_LENGTH} m or more.`);
  const count = loop ? Math.max(8, Math.round(length / STEP)) : Math.max(8, Math.ceil(length / STEP) + 1);
  const track = emptyTrack(count, length, loop);
  track.finish = loop ? length : Math.max(length * 0.6, length - RUN_OFF);
  track.turning = line.heading.at(-1);

  // Piece by piece: where it starts, how high it goes and what stands beside it.
  const knots = [{ s: 0, y: 0, flat: false }];
  const spans = [];
  let s = 0;
  for (const section of sections) {
    const span = spans.at(-1);
    if (span?.piece === section.piece) span.to += section.length;
    else spans.push({ piece: section.piece, from: s, to: s + section.length });
    s += section.length;
  }
  for (const span of spans) {
    const piece = pieces[span.piece] ?? { kind: 'straight', climb: -knots.at(-1).y };
    const flat = piece.kind === 'fork';
    if (flat) knots.at(-1).flat = true;
    knots.push({ s: span.to, y: knots.at(-1).y + piece.climb, flat });
    KIT: if (Math.abs(piece.climb) > MAX_SLOPE * (span.to - span.from) / 1.5) {
      const run = Math.round(span.to - span.from);
      fault(Math.max(0, span.piece < 0 ? pieces.length - 1 : span.piece), span.piece < 0
        ? `The last piece ends ${Math.round(Math.abs(piece.climb))} m ${piece.climb < 0 ? 'above' : 'below'} the start line, too much for the ${run} m that close the loop. Climb less, or go down again earlier.`
        : `This piece climbs ${piece.climb} m in ${run} m, which is too steep. Use at most ${Math.floor(run * MAX_SLOPE / 1.5)}.`, 'error', span.piece < 0 ? LOOP : {});
    }
  }
  if (loop && !added && Math.abs(knots.at(-1).y) > 0.01) {
    const over = knots.at(-1).y;
    KIT: if (Math.abs(over) > 1) fault(pieces.length - 1, `The road ends ${Math.round(Math.abs(over))} m ${over > 0 ? 'above' : 'below'} its start line. The climbs of a loop must add up to 0.`);
    for (const knot of knots) knot.y -= over * knot.s / length;
  }
  const heightAt = heightsOf(knots, loop);

  const forkAt = (span) => pieces[span.piece]?.kind === 'fork';
  const starts = new Map();
  const banks = new Float64Array(count);
  const widths = new Array(count);
  const place = { x: new Float64Array(count), y: new Float64Array(count), z: new Float64Array(count) };
  let [f, k] = [0, 0];
  for (let i = 0; i < count; i++) {
    const at = Math.min(length, i * track.step);
    while (f < line.s.length - 2 && line.s[f + 1] < at) f++;
    while (k < spans.length - 1 && spans[k].to <= at) k++;
    const t = clamp((at - line.s[f]) / (line.s[f + 1] - line.s[f]), 0, 1);
    place.x[i] = mix(line.x[f], line.x[f + 1], t);
    place.z[i] = mix(line.z[f], line.z[f + 1], t);
    track.heading[i] = mix(line.heading[f], line.heading[f + 1], t);
    const span = spans[k];
    const piece = pieces[span.piece];
    widths[i] = piece && piece.kind !== 'fork' ? piece.width : def.width;
    banks[i] = piece?.kind === 'turn' ? (piece.side === 'left' ? -1 : 1) * piece.bank * RADIANS : 0;
    let climbAt = at;
    if (forkAt(span)) {
      if (!starts.has(span)) {
        const first = line.s.findIndex((d) => d >= span.from - 1e-6);
        starts.set(span, { x: line.x[first], z: line.z[first], heading: line.heading[first], y: heightAt(span.from) });
      }
      const start = starts.get(span);
      const ahead = (place.x[i] - start.x) * sin(start.heading) - (place.z[i] - start.z) * cos(start.heading);
      climbAt = span.from + clamp(ahead / piece.length, 0, 1) * (span.to - span.from);
    }
    place.y[i] = heightAt(climbAt);
  }
  // A shortcut is level from side to side where it leaves, so banks end before it.
  const bank = soften(Array.from(banks), 8, loop);
  for (const span of spans.filter(forkAt)) {
    for (let i = Math.floor(span.from / track.step) - 9; i <= span.to / track.step + 9; i++) {
      const n = loop ? (i + count) % count : clamp(i, 0, count - 1);
      const away = Math.max(span.from - i * track.step, i * track.step - span.to, 0);
      bank[n] *= ease(away / 16);
    }
  }
  const width = soften(widths, 6, loop);
  KIT: for (const span of spans.filter(forkAt)) {
    const beside = Math.min(...[span.from, span.to].map((at) => width[Math.floor(at / track.step + 0.5) % count] ?? def.width));
    const wide = pieces[span.piece].width;
    if (wide > beside + 0.01) {
      fault(span.piece, `This shortcut is ${wide} wide, but the road where it parts and comes back is only ${Math.floor(beside)}. Use a width of ${Math.floor(beside)} or less.`);
    }
  }
  const beside = (i, by) => (loop ? (i + by + count) % count : clamp(i + by, 0, count - 1));
  for (let i = 0; i < count; i++) {
    const [a, b] = [beside(i, -1), beside(i, 1)];
    const [dx, dy, dz] = [place.x[b] - place.x[a], place.y[b] - place.y[a], place.z[b] - place.z[a]];
    const heading = track.heading[i] + wrapAngle(atan2(dx, -dz) - track.heading[i]);
    track.heading[i] = heading;
    setAxes(track, i, heading, dy / Math.sqrt(dx * dx + dz * dz), bank[i]);
    track.pos.set([place.x[i], place.y[i], place.z[i]], 3 * i);
    track.width[i] = width[i];
    track.wallLeft[i] = track.wallRight[i] = width[i] / 2;
  }
  for (let i = 0; i < count; i++) {
    const [a, b] = [beside(i, -1), beside(i, 1)];
    const over = loop && b < a ? track.turning : 0;
    track.curve[i] = (track.heading[b] - track.heading[a] + over) / ((loop ? 2 : Math.max(1, b - a)) * track.step);
  }

  furnish(track, def, spans, starts);
  track.faults = faults;
  KIT: if (faults.every((x) => x.level !== 'error')) checkRoad(track, def, spans, gap, fault);
  KIT: track.problems = faults.map(({ piece, text }) => `Piece ${piece + 1} (${pieces[piece] ? pieceName(pieces[piece]) : 'none'}): ${text}`);
  return track;
}

/** Puts ramps, boosts, shortcuts and scenery on the road. */
function furnish(track, def, spans, starts) {
  const lanes = [0, -0.24, 0.24];
  let pads = 0;
  const last = [...def.pieces].reverse().find((piece) => !ONE_PLACE.includes(piece.scenery));
  for (const span of spans) {
    const piece = def.pieces[span.piece] ?? { kind: 'straight', scenery: last?.scenery ?? 'none', boosts: [], side: '' };
    let [kind, side] = [piece.scenery, 'both'];
    if (piece.kind === 'ramp') track.ramps.push({ from: span.from, to: span.to, height: piece.height, spin: piece.spin });
    if (piece.kind === 'fork') {
      track.forks.push(buildFork(track, piece, span.from, span.to, starts.get(span)));
      if (ONE_PLACE.includes(kind)) kind = 'none';
      side = piece.side === 'left' ? 'right' : 'left';
    } else {
      for (const at of piece.boosts) {
        const s = clamp(span.from + at, 0, track.finish);
        const x = piece.kind === 'turn' ? (piece.side === 'left' ? -0.22 : 0.22) : lanes[pads++ % 3];
        track.boosts.push({ s, x: x * track.width[Math.floor(s / track.step) % track.count] });
      }
    }
    if (kind === 'none') continue;
    const before = track.scenery.at(-1);
    if (before && before.kind === kind && before.side === side && before.to === span.from) before.to = span.to;
    else track.scenery.push({ from: span.from, to: span.to, kind, side });
  }
}

/** Looks for a road that meets itself, jumps without room to land and starts without room for the cars. */
function checkRoad(track, def, spans, missed, fault) {
  const { pieces } = def;
  const points = [];
  // `s` is always along the main road, so the end of one shortcut and the start of the next are at the same place.
  const add = (road, fork) => {
    for (let i = 0; i < road.count; i += 3) {
      const s = fork ? fork.from + i * road.step / road.length * (fork.to - fork.from) : i * road.step;
      points.push({ x: road.pos[3 * i], y: road.pos[3 * i + 1], z: road.pos[3 * i + 2], s, width: road.width[i], fork });
    }
  };
  add(track, null);
  for (const fork of track.forks) add(fork.path, fork);
  const met = firstCrossing(points, track.length, track.loop);
  if (met) {
    const names = met.map((point) => {
      const { piece } = spans.find((span) => point.s <= span.to) ?? spans.at(-1);
      return { piece, text: piece < 0 ? 'the stretch that closes the loop' : `piece ${piece + 1} (${pieceName(pieces[piece])})` };
    }).sort((a, b) => a.piece - b.piece);
    const closing = names[0].piece < 0 && names[1].piece >= 0;
    fault(Math.max(...names.map((n) => n.piece), 0), closing
      ? `The stretch that the engine adds to close the loop meets ${names[1].text}. ${missed} Draw the way back yourself, so that the last piece ends nearer to it.`
      : `The road runs into itself: ${names[1].text} meets ${names[0].text} at the same height. `
        + `Let one of them climb ${CLEARANCE + 1} or more to make a bridge, or change a turn before it.`, 'error', closing ? LOOP : {});
  }
  spans.forEach((span, n) => {
    const piece = pieces[span.piece];
    if (piece?.kind !== 'ramp') return;
    const flight = (dial) => {
      const speed = dial / KMH;
      return speed * airTime(riseFrom(speed, piece.height, span.to - span.from), piece.height);
    };
    const room = flight(300) + 15;
    for (let i = 1; i < spans.length; i++) {
      const next = spans[(n + i) % spans.length];
      const gap = (next.from - span.to + track.length) % track.length;
      if (gap >= room || (!track.loop && n + i >= spans.length)) break;
      const to = pieces[next.piece];
      if (to && (to.kind === 'fork' || to.kind === 'ramp' || (to.kind === 'turn' && to.radius < 100))) {
        fault(span.piece, `A car at 300 flies ${Math.round(flight(300))} m from this ramp, one at 450 flies ${Math.round(flight(450))} m, but the ${pieceName(to)} starts ${Math.round(gap)} m after it. `
          + `Leave a straight of ${Math.ceil(room / 10) * 10} or more.`, 'warn');
        break;
      }
    }
  });
  if (pieces[0].kind !== 'straight' || pieces[0].length < 100) fault(0, 'Start with a straight of 100 or more, so that the cars can line up.', 'warn');
  const end = pieces.at(-1);
  if (!track.loop && (end.kind !== 'straight' || end.length < RUN_OFF + 40)) {
    fault(pieces.length - 1, `End with a straight of ${RUN_OFF + 40} or more. The finish line stands ${RUN_OFF} before the end.`, 'warn');
  }
}

export const newFrame = () => ({ pos: [0, 0, 0], forward: [0, 0, 0], right: [0, 0, 0], up: [0, 0, 0], width: 0 });

/** The sample before `s` in a list with one number for each point, and the way to the next one, mixed. */
export function valueAt(track, list, s) {
  const { count, loop } = track;
  let d = s / track.step;
  if (loop) {
    d -= count * Math.floor(d / count);
    if (d >= count) d = 0;
  } else d = d < 0 ? 0 : d > count - 1 ? count - 1 : d;
  let i = Math.floor(d);
  if (!loop && i === count - 1) i--;
  const next = i + 1 === count ? 0 : i + 1;
  return list[i] + (list[next] - list[i]) * (d - i);
}

/** The place and axes at distance `s` and `x` metres to the right of the middle. Before and after an open road it goes straight on. */
export function frameAt(track, s, x, out = newFrame()) {
  const { count, loop, pos } = track;
  let d = s / track.step;
  if (loop) {
    d -= count * Math.floor(d / count);
    if (d >= count) d = 0;
  }
  let i = Math.floor(d);
  if (!loop) i = i < 0 ? 0 : i > count - 2 ? count - 2 : i;
  const next = 3 * (i + 1 === count ? 0 : i + 1);
  const t = d - i;
  const mixed = t < 0 ? 0 : t > 1 ? 1 : t;
  const at = 3 * i;
  for (let axis = 0; axis < 3; axis++) {
    out.forward[axis] = track.forward[at + axis] + (track.forward[next + axis] - track.forward[at + axis]) * mixed;
    out.right[axis] = track.right[at + axis] + (track.right[next + axis] - track.right[at + axis]) * mixed;
    out.up[axis] = track.up[at + axis] + (track.up[next + axis] - track.up[at + axis]) * mixed;
    out.pos[axis] = pos[at + axis] + (pos[next + axis] - pos[at + axis]) * t;
  }
  unit(out.forward);
  unit(out.right);
  unit(out.up);
  for (let axis = 0; axis < 3; axis++) out.pos[axis] += out.right[axis] * x;
  out.width = track.width[i] + (track.width[next / 3] - track.width[i]) * mixed;
  return out;
}

function unit(v) {
  const size = 1 / Math.sqrt(v[0] * v[0] + v[1] * v[1] + v[2] * v[2]);
  v[0] *= size;
  v[1] *= size;
  v[2] *= size;
}

/** The number of the ramp at `s`, or -1. */
export function rampAt(track, s) {
  for (let i = 0; i < track.ramps.length; i++) if (s >= track.ramps[i].from && s < track.ramps[i].to) return i;
  return -1;
}

/** How high the ramp stands above the road at `s`, or 0. It starts nearly flat and ends at its steepest. */
export function rampHeight(track, s) {
  const i = rampAt(track, s);
  if (i < 0) return 0;
  const ramp = track.ramps[i];
  const t = (s - ramp.from) / (ramp.to - ramp.from);
  return ramp.height * t * (0.3 + 0.7 * t);
}

/** Metres up for each metre along the ramp, or 0. */
export function rampSlope(track, s) {
  const i = rampAt(track, s);
  if (i < 0) return 0;
  const ramp = track.ramps[i];
  const run = ramp.to - ramp.from;
  return ramp.height / run * (0.3 + 1.4 * (s - ramp.from) / run);
}

const headingAt = (track, s) => {
  const i = Math.min(track.count - 1, Math.max(0, Math.floor(s / track.step)));
  if (i + 1 === track.count) return track.heading[i];
  return track.heading[i] + (track.heading[i + 1] - track.heading[i]) * (s / track.step - i);
};

const here = newFrame();

/** Moves a place on the main road, { s, x, yaw }, to the same place on the shortcut. */
export function ontoFork(track, fork, car) {
  const { path } = fork;
  frameAt(track, car.s, car.x, here);
  const dx = here.pos[0] - path.pos[0];
  const dz = here.pos[2] - path.pos[2];
  car.yaw += headingAt(track, car.s) - path.heading[0];
  const sh = path.right[2];
  const ch = path.right[0];
  car.x = dx * ch + dz * sh;
  return dx * sh - dz * ch;
}

/** Moves a place on the shortcut, `along` metres in and `car.x` aside, back to the main road. */
export function offFork(track, fork, along, car) {
  frameAt(fork.path, along, car.x, here);
  const px = here.pos[0];
  const pz = here.pos[2];
  let s = fork.join;
  for (let i = 0; i < 6; i++) {
    frameAt(track, s, 0, here);
    s += (px - here.pos[0]) * here.forward[0] + (pz - here.pos[2]) * here.forward[2];
  }
  car.s = s;
  car.x = (px - here.pos[0]) * here.right[0] + (pz - here.pos[2]) * here.right[2];
  car.yaw += fork.path.heading[0] - headingAt(track, s);
}
