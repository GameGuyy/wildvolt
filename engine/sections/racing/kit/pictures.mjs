// The pictures of `play`: moments of real races as the player sees them, a map of each track, and the cars.
import { Canvas, SCALE } from '../../../phase0/kit/lib/picture.mjs';
import { frameAt, newFrame } from '../../src/track.mjs';
import { raceOnce, roadOf } from './playtest.mjs';
import { piecesOf } from './road.mjs';
import { Scene, carPicture, chase } from './scene.mjs';

const WIDE = 640;
const HIGH = 360;
const LABEL = 26;
const GAP = 8;
/** Maps on one picture: more would be too small to read. */
export const MOST_MAPS = 6;

const PAPER = [18, 21, 32];
const INK = [240, 243, 250];
const DIM = [150, 160, 182];
const YELLOW = [255, 206, 64];
const CYAN = [80, 220, 255];
const PINK = [255, 110, 170];

/** Moments worth a picture, in the order of a race. The rest show the road itself, at parts of the distance. */
const KINDS = ['start', 'jump', 'drift', 'shortcut', 'nitro', 'finish'];
const NAMES = { start: 'START', jump: 'JUMP', drift: 'DRIFT', shortcut: 'SHORTCUT', nitro: 'NITRO', finish: 'FINISH' };
const PLACES = [0.2, 0.38, 0.55, 0.72, 0.88];
const TWINS = ['#f2f2f0', '#1f7ae0', '#f5b81f', '#18a56b', '#7a3cd6', '#23262e', '#ff6a1f'];

function snapshot(race) {
  const seen = new Set();
  return {
    time: race.time,
    cars: race.cars.map((one, i) => {
      const paint = seen.has(one.car.name) ? TWINS.filter((hex) => hex !== one.car.paint)[i % 6] : undefined;
      seen.add(one.car.name);
      return {
        car: one.car, paint, pos: [...one.pos], forward: [...one.forward], up: [...one.up], speed: one.speed, steer: one.steer,
        burst: one.burst, braking: one.braking, height: one.air ? one.air.height : 0,
      };
    }),
  };
}

/** Drives race `index` once and keeps its best moments: { start: snapshot, ... }. */
function momentsOf(game, index, car) {
  const { distance } = roadOf(game, game.races[index]);
  const best = {};
  const keep = (kind, race, score) => {
    if (!(score > (best[kind]?.score ?? 0))) return;
    best[kind] = { score, ...snapshot(race) };
  };
  let inside = 0;
  raceOnce(game, index, {
    style: 'careful', seed: 1, car,
    watch(race) {
      const me = race.cars[0];
      if (race.phase !== 'racing' || me.crashed) return;
      if (race.time >= 0.9) keep('start', race, 1);
      if (me.air) keep('jump', race, me.air.height);
      if (me.drift) keep('drift', race, Math.abs(me.slide));
      inside = me.fork >= 0 ? inside + 1 : 0;
      if (inside === 45) keep('shortcut', race, 1);
      if (me.burst && race.time > 6) {
        const ahead = Math.min(...race.cars.slice(1).map((other) => other.dist - me.dist).filter((gap) => gap > 6));
        keep('nitro', race, 1 / (1 + Math.abs(Math.min(200, ahead) - 16)));
      }
      if (me.dist > distance - 45) keep('finish', race, 1);
      PLACES.forEach((part) => { if (me.dist > distance * part) keep(`road ${part}`, race, 1); });
    },
  });
  return best;
}

/** Six moments, from as many tracks as there are and `until` allows. `only` is the name of one track. */
function chooseMoments(game, carFor, only, until) {
  const races = [];
  game.races.forEach((race, index) => {
    if ((!only || race.track === only) && !races.some((other) => game.races[other].track === race.track)) races.push(index);
  });
  // Never more than six short drives, however large the game is.
  const seen = [];
  for (const index of races.slice(0, 6)) {
    if (!seen.length || Date.now() < until) seen.push({ index, moments: momentsOf(game, index, carFor(index)), used: 0 });
  }
  if (!seen.length) return [];
  return KINDS.map((kind, i) => {
    const from = seen.filter(({ moments }) => moments[kind]).sort((a, b) => a.used - b.used)[0]
      ?? [...seen].sort((a, b) => a.used - b.used)[0];
    from.used++;
    const place = PLACES.map((part) => `road ${part}`).filter((key) => from.moments[key])[i % PLACES.length];
    const chosen = from.moments[kind] ? kind : place ?? Object.keys(from.moments)[0];
    return { index: from.index, name: NAMES[chosen] ?? 'ROAD', shot: from.moments[chosen] };
  }).filter(({ shot }) => shot);
}

const letters = (text) => text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toUpperCase();
/** Text from its left edge. */
const write = (canvas, text, x, y, block, colour) => canvas.text(letters(text), x + ((text.length * 6 - 1) * block) / 2, y, block, colour);

/** Puts a picture on a sheet. One of `scale` 1 has a single point where the sheet has SCALE x SCALE. */
function paste(canvas, { bytes, scale }, x, y, width, height) {
  const row = width * SCALE * 3;
  const repeat = SCALE / scale;
  const wide = Buffer.alloc(row);
  for (let line = 0; line < height * SCALE; line++) {
    const from = Math.floor(line / repeat) * width * scale * 3;
    for (let i = 0; i < width * SCALE; i++) bytes.copy(wide, i * 3, from + Math.floor(i / repeat) * 3, from + Math.floor(i / repeat) * 3 + 3);
    wide.copy(canvas.pixels, ((y * SCALE + line) * canvas.width + x) * SCALE * 3);
  }
}

/**
 * Draws as many of `draws` as there is time for, and at least the first: ({ bytes, scale } | undefined)[]. Each takes a
 * scale: SCALE gives smooth edges, 1 is about four times quicker. A quick one comes first, to see what this machine can do.
 */
export function drawInTime(draws, until) {
  const start = Date.now();
  const done = [];
  let quick = 0;
  draws.forEach((draw, i) => {
    const now = Date.now();
    if (i && now + quick > until) return;
    if (!i) {
      done[i] = { bytes: draw(1), scale: 1 };
      quick = Date.now() - start;
    }
    // Smooth only if the rest can still be drawn quickly after it.
    if (Date.now() + quick * (SCALE * SCALE * 1.2 + draws.length - i - 1) < until) done[i] = { bytes: draw(SCALE), scale: SCALE };
    else done[i] ??= { bytes: draw(1), scale: 1 };
  });
  return done;
}

/**
 * Six moments of real races: { png, shown, whole }, where `shown` says in words what each picture is. `whole` is false
 * when there was no time for all of them.
 */
export function drivingSheet(game, carFor, only, until = Infinity) {
  const start = Date.now();
  // Half of the time at most goes to driving to these moments.
  const moments = chooseMoments(game, carFor, only, start + (until - start) / 2);
  const rows = Math.ceil(moments.length / 2);
  const canvas = new Canvas(WIDE * 2 + GAP * 3, rows * (HIGH + LABEL + GAP) + GAP);
  canvas.rect(0, 0, canvas.width, canvas.height, PAPER);
  const scenes = new Map();
  const pictures = drawInTime(moments.map(({ index, shot }) => (scale) => {
    const race = game.races[index];
    const { def, track } = roadOf(game, race);
    if (!scenes.has(def.name)) scenes.set(def.name, new Scene(game, def, track));
    const me = shot.cars[0];
    const [f, u] = [me.forward, me.up];
    const right = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]];
    const camera = chase({ ...me, right, air: me.height > 0 });
    return scenes.get(def.name).picture(WIDE * scale, HIGH * scale, camera, shot.cars);
  }), until);
  const drawn = moments.filter((_, i) => pictures[i]);
  drawn.forEach(({ index, name }, i) => {
    const [x, y] = [GAP + (i % 2) * (WIDE + GAP), GAP + Math.floor(i / 2) * (HIGH + LABEL + GAP)];
    write(canvas, `${i + 1} ${name}`, x + 4, y + LABEL / 2, 2, YELLOW);
    write(canvas, game.races[index].track, x + 170, y + LABEL / 2, 2, INK);
    paste(canvas, pictures[i], x, y + LABEL, WIDE, HIGH);
  });
  return { png: canvas.png(), whole: drawn.length === moments.length, shown: drawn.map(({ index, name }, i) => `${i + 1} ${name.toLowerCase()} on ${JSON.stringify(game.races[index].track)}`) };
}

const MAP_HIGH = 400;
const heat = (t) => [[70, 120, 230], [70, 190, 160], [240, 200, 80], [240, 100, 70]].reduce((c, next, i, all) => {
  if (!i) return next;
  const k = Math.min(1, Math.max(0, t * (all.length - 1) - i + 1));
  return c.map((v, n) => v + (next[n] - v) * k);
}, null);

function drawMap(canvas, game, race, find, x0, y0) {
  const { def, track, distance } = roadOf(game, race);
  const pieces = piecesOf(game, race);
  canvas.rect(x0, y0, WIDE, MAP_HIGH, [27, 31, 46]);
  write(canvas, def.name, x0 + 10, y0 + 15, 2, YELLOW);
  const heights = Array.from({ length: track.count }, (_, i) => track.pos[i * 3 + 1]);
  const [low, high] = [Math.min(...heights), Math.max(...heights)];
  write(canvas, `${Math.round(track.length)} M${track.loop ? ' A LAP' : ''}, ${Math.round(high - low)} M UP AND DOWN, LOOK ${def.look}`, x0 + 10, y0 + 33, 1.4, DIM);

  // From above, turned so that the longer side lies flat.
  const box = { x: x0 + 34, y: y0 + 56, w: WIDE - 68, h: MAP_HIGH - 156 };
  const range = (k) => { let [a, b] = [Infinity, -Infinity]; for (let i = 0; i < track.count; i++) { a = Math.min(a, track.pos[i * 3 + k]); b = Math.max(b, track.pos[i * 3 + k]); } return [a, b]; };
  let [[ax, bx], [az, bz]] = [range(0), range(2)];
  const turned = bz - az > bx - ax;
  const flat = (x, z) => (turned ? [-z, x] : [x, z]);
  if (turned) [ax, bx, az, bz] = [-bz, -az, ax, bx];
  const scale = Math.min(box.w / Math.max(1, bx - ax), box.h / Math.max(1, bz - az));
  const at = (x, z) => {
    const [a, b] = flat(x, z);
    return [box.x + box.w / 2 + (a - (ax + bx) / 2) * scale, box.y + box.h / 2 + (b - (az + bz) / 2) * scale];
  };
  const frame = newFrame();
  const spot = (road, s, x = 0) => { frameAt(road, s, x, frame); return at(frame.pos[0], frame.pos[2]); };
  const line = (road, from, to, wide, colour) => {
    const step = Math.max(4, 3 / scale);
    for (let s = from; s < to; s += step) {
      const e = Math.min(to, s + step);
      const [a, b, c, d] = [spot(road, s, -wide / 2), spot(road, s, wide / 2), spot(road, e, wide / 2), spot(road, e, -wide / 2)];
      canvas.polygon([a, b, c, d], typeof colour === 'function' ? colour(s) : colour);
    }
  };
  const road = Math.max(def.width, 7 / scale);
  for (const fork of track.forks) line(fork.path, 0, fork.path.length, 4 / scale, PINK);
  line(track, 0, track.length, road + 3 / scale, [8, 9, 14]);
  line(track, 0, track.length, road, (s) => heat((heights[Math.floor(s / track.step) % track.count] - low) / Math.max(8, high - low)));
  for (const fork of track.forks) line(fork.path, fork.path.length * 0.12, fork.path.length * 0.88, 4 / scale, PINK);
  for (const ramp of track.ramps) line(track, ramp.from - 2 / scale, ramp.to + 2 / scale, road + 6 / scale, INK);
  for (const pad of track.boosts) canvas.circle(...spot(track, pad.s, pad.x), 3.4, CYAN);

  // The start, and which way the cars go.
  const [sx, sy] = spot(track, 0);
  const [ex, ey] = spot(track, 30 / scale);
  const long = Math.hypot(ex - sx, ey - sy) || 1;
  const [ux, uy] = [(ex - sx) / long, (ey - sy) / long];
  canvas.polygon([[sx + ux * 15, sy + uy * 15], [sx - uy * 8, sy + ux * 8], [sx + uy * 8, sy - ux * 8]], [90, 235, 120]);

  // Line numbers in the source, on the outside of the road.
  const placed = [[sx, sy]];
  const numbers = [];
  def.pieces.forEach((piece, i) => {
    const to = pieces.starts[i + 1] ?? pieces.end;
    const middle = (pieces.starts[i] + to) / 2;
    const { line: number } = find.piece(def.name, i);
    numbers.push({ s: middle, number });
    for (const side of [-1, 1]) {
      const [lx, ly] = spot(track, middle, side * (road / 2 + 13 / scale));
      if (placed.some(([px, py]) => Math.hypot(px - lx, py - ly) < 17) || ly < box.y - 12) continue;
      placed.push([lx, ly]);
      canvas.text(String(number), lx, ly, 1.3, INK);
      break;
    }
  });

  // The height along the way.
  const floor = y0 + MAP_HIGH - 20;
  const tall = 44;
  const goal = track.loop ? track.length : distance;
  const px = (s) => x0 + 14 + (s / track.length) * (WIDE - 28);
  const rise = (s) => (heights[Math.min(track.count - 1, Math.floor(s / track.step))] - low) / Math.max(12, high - low);
  for (let x = x0 + 14; x < x0 + WIDE - 14; x += 2) {
    const t = rise(((x - x0 - 14) / (WIDE - 28)) * track.length);
    canvas.rect(x, floor - 4 - t * tall, 2, 4 + t * tall, heat(t));
  }
  for (const ramp of track.ramps) canvas.rect(px(ramp.from) - 1, floor - tall - 6, 3, tall + 6, INK, 0.9);
  for (const fork of track.forks) canvas.rect(px(fork.from), floor + 2, px(fork.to) - px(fork.from), 3, PINK);
  if (!track.loop) canvas.rect(px(goal) - 1, floor - tall - 6, 2, tall + 6, [90, 235, 120]);
  let last = -Infinity;
  for (const { s, number } of numbers) {
    if (px(s) - last < 18) continue;
    last = px(s);
    canvas.text(String(number), last, floor + 12, 1.1, DIM);
  }
}

/** Maps of the tracks that are raced on, seen from above, with their heights. */
export function mapSheet(game, find, only) {
  const races = game.races.filter((race, i) => (!only || race.track === only) && game.races.findIndex((other) => other.track === race.track) === i);
  const shown = races.slice(0, MOST_MAPS);
  if (!shown.length) return null;
  const columns = shown.length > 1 ? 2 : 1;
  const top = 30;
  const canvas = new Canvas(columns * (WIDE + GAP) + GAP, top + Math.ceil(shown.length / columns) * (MAP_HIGH + GAP) + GAP);
  canvas.rect(0, 0, canvas.width, canvas.height, PAPER);
  [['START', [90, 235, 120]], ['RAMP', INK], ['SHORTCUT', PINK], ['BOOST', CYAN], ['LOW', heat(0)], ['HIGH', heat(1)], ['12 = LINE IN SOURCE', DIM]].reduce((x, [word, colour]) => {
    write(canvas, word, x, 16, 1.5, colour);
    return x + word.length * 9 + 18;
  }, GAP + 4);
  shown.forEach((race, i) => drawMap(canvas, game, race, find, GAP + (i % columns) * (WIDE + GAP), top + Math.floor(i / columns) * (MAP_HIGH + GAP)));
  return { png: canvas.png(), shown: shown.map(({ track }) => track), left: races.slice(MOST_MAPS).map(({ track }) => track) };
}

/** All cars, side by side, or as many as there is time for: { png, whole }. */
export function carSheet(game, until = Infinity) {
  const [wide, high] = [312, 210];
  const columns = Math.min(4, game.cars.length);
  const canvas = new Canvas(columns * (wide + GAP) + GAP, Math.ceil(game.cars.length / columns) * (high + 48 + GAP) + GAP);
  canvas.rect(0, 0, canvas.width, canvas.height, PAPER);
  const pictures = drawInTime(game.cars.map((car) => (scale) => carPicture(wide * scale, high * scale, car)), until);
  game.cars.forEach((car, i) => {
    const [x, y] = [GAP + (i % columns) * (wide + GAP), GAP + Math.floor(i / columns) * (high + 48 + GAP)];
    if (pictures[i]) paste(canvas, pictures[i], x, y, wide, high);
    write(canvas, car.name.slice(0, 24), x + 4, y + high + 14, 1.8, YELLOW);
    const part = (value) => Math.round(value * 100);
    write(canvas, `${car.speed} KM/H, ${car.stars} STARS`, x + 4, y + high + 29, 1.2, INK);
    write(canvas, `PULL ${part(car.pull)} GRIP ${part(car.grip)} DRIFT ${part(car.drift)} NITRO ${part(car.nitro)}`, x + 4, y + high + 41, 1.1, DIM);
  });
  return { png: canvas.png(), whole: game.cars.every((_, i) => pictures[i]) };
}
