// Pictures of a race as the phone shows it: the same land, scenery, cars and light, drawn in plain JavaScript.
// Clouds, fine grain, mirrors and most smoke are left out.
import { LAYER } from '../page/art.js';
import { Chase } from '../page/chase.js';
import { CREASE, SHAPES, itemOf } from '../page/garage.js';
import { wheelShape } from '../page/wheels.js';
import { clamp, crossInto, hashText, light, mix, normalise, soft } from '../../../core/page/gl.js';
import { buildLand, landMesh, placeOf } from '../page/land.js';
import { PROPS } from '../page/props.js';
import { placeProps } from '../page/scenery.js';
import { LAMP_GAP, roadAir } from '../page/air.js';
import { rideOf } from '../rules/ride.mjs';
import { BOOST_LENGTH, BOOST_WIDTH, frameAt, newFrame, rampHeight } from '../rules/track.mjs';
import { PlainCanvas } from '../../../core/kit/canvas.mjs';
import { CORNER } from '../../../core/kit/raster.mjs';
import { Mesh, SHADE, Studio, makeRidges, noise, part, shapeOf } from '../../../core/kit/studio.mjs';

/** Kinds of surface beyond the layers of the page's own art. */
const ROAD = 20, GROUND = 21, PAVING = 22, WATER = 23, PAINT = 25, GLASS = 26, NOSE = 27, TAIL = 28;
/** How far the shadow of a vehicle reaches to its sides and ends. */
const shadeOf = ({ wide, long }) => [wide * 0.7, (long * 2.8) / 4.4];

const items = new Map();
/** The garage item of a vehicle, as the page makes it, with a `key` of its own and the picture on its paint. */
function madeOnce(car) {
  const key = JSON.stringify(car);
  if (!items.has(key)) {
    const item = { ...itemOf(car), key };
    const { art } = SHAPES[item.shape];
    if (art) { const g = new PlainCanvas(...art.size); art.draw(g, car, 0); item.marks = { size: art.size, pixels: g.painting.pixels }; }
    items.set(key, item);
  }
  return items.get(key);
}

/**
 * What each shape's looks mean, as its shader has it: { base, shine, deep, lamp, kind } of a corner. `base` is the colour,
 * `shine` how much of the sky is in it, `deep` how much darker it is where it turns away, `lamp` what it sends out by itself.
 * `one` is the vehicle in the race, and `seen` { paint, item, facing, strength, night }.
 */
const SURFACES = {
  car(look, one, { paint, item, facing, strength, night }) {
    const painted = look[0] > 0.75;
    const end = painted && look[2] > 0.2;
    const glass = look[0] > 0.15 && look[0] < 0.4;
    return {
      base: painted ? paint : look[0] > 0.25 ? item.trim : [look[1] ** 2, look[1] ** 2, look[1] ** 2],
      shine: (look[3] / 255) * (look[0] < 0.25 && look[1] > 0.5 ? 0.55 : strength),
      deep: painted ? mix(0.62, 1.12, facing) : 1,
      lamp: end ? [0, 0, 0] : look[2] > 0.75 ? [1.7 * (one.braking ? 2 : 0.8), 0.04, 0.03] : look[2] > 0.2 ? [1, 1.05, 1.15].map((k) => k * mix(0.35, 2, night)) : [0, 0, 0],
      kind: end ? (look[2] > 0.75 ? TAIL : NOSE) : painted ? PAINT : glass ? GLASS : 0,
    };
  },
};

/** A studio with cars, and with what the road and its scenery are painted with. */
class RoadStudio extends Studio {
  constructor(look) { super(look, roadAir(look)); }

  /** `cars`: { car, paint, pos, forward, up, steer, burst, height }[]. */
  drawCars(raster, cars, close = 45) {
    const { eye } = raster.camera;
    const { air } = this;
    for (const one of cars) {
      const { car, pos } = one;
      const item = madeOnce(car);
      const away = Math.hypot(pos[0] - eye[0], pos[1] - eye[1], pos[2] - eye[2]);
      if (away > 900) continue;
      const near = away < close;
      const forward = normalise([...one.forward]);
      const right = normalise(crossInto([0, 0, 0], forward, one.up));
      const up = crossInto([0, 0, 0], right, forward);
      const spot = ([x, y, z]) => [0, 1, 2].map((i) => pos[i] + right[i] * x + up[i] * y + forward[i] * z);
      const paint = light(one.paint ?? car.paint);
      const mirrored = (normal, at) => { // the sky in the paint
        const v = normalise([0, 1, 2].map((i) => eye[i] - at[i]));
        const facing = Math.max(0, normal[0] * v[0] + normal[1] * v[1] + normal[2] * v[2]);
        const back = 2 * (normal[0] * v[0] + normal[1] * v[1] + normal[2] * v[2]);
        const rise = back * normal[1] - v[1];
        const edge = (1 - facing) ** 2;
        const sun = Math.max(0, [0, 1, 2].reduce((sum, i) => sum + (back * normal[i] - v[i]) * air.sunAt[i], 0)) ** 40;
        const sky = [0, 1, 2].map((i) => (rise > 0 ? mix(air.horizon[i], air.top[i], soft(0, 0.7, rise)) : air.bounce[i] * 0.8) + air.direct[i] * sun * 2);
        return { facing, sky, strength: 0.075 + 0.2 * edge + 0.62 * edge * edge };
      };
      const detail = near ? 'near' : 'far';
      const shape = shapeOf(`${detail} ${item.key}`, () => item[detail], CREASE[detail]);
      const out = new Float32Array(shape.corners.length * CORNER);
      shape.corners.forEach(({ at, normal, look, u, v }, i) => {
        const place = spot(at);
        const facingOut = [0, 1, 2].map((k) => right[k] * normal[0] + up[k] * normal[1] + forward[k] * normal[2]);
        const lit = this.lit(facingOut);
        const { facing, sky, strength } = mirrored(facingOut, place);
        const { base, shine, deep, lamp, kind } = SURFACES[item.shape](look, one, { paint, item, facing, strength, night: air.night });
        const shade = mix(0.3, 1, soft(0.02, 0.62, at[1])) * mix(0.55, 1, soft(-0.9, 0.1, normal[1]));
        const n = i * CORNER;
        out.set(place, n);
        for (let k = 0; k < 3; k++) out[n + 3 + k] = base[k] * deep * lit[k] * shade * (1 - shine * 0.6) + sky[k] * shine * shade * 1.25 + lamp[k];
        out[n + 6] = u; out[n + 7] = v;
        out[n + 8] = lit[1] * shade * deep;
        out[n + 9] = kind;
      });
      const sunny = this.lit([0, 0.8, 0.6]);
      this.car = {
        paint, stripe: item.stripe ?? paint, marks: item.marks, braking: one.braking,
        tone: sunny.map((v) => v / sunny[1]),
      };
      raster.draw(out, shape.indices, shape.indices.length, true);

      const wheel = shapeOf(`wheel ${near}`, () => wheelShape(near), near ? 0.8 : 0.5);
      for (const w of away < close * 6 ? item.wheels : []) {
        const turn = w.front ? (one.steer ?? 0) * 0.42 : 0;
        const [c, s, side] = [Math.cos(turn), Math.sin(turn), w.x < 0 ? -1 : 1];
        const axle = right.map((v, i) => (v * c - forward[i] * s) * side);
        const ahead = crossInto([0, 0, 0], up, axle);
        const middle = spot([w.x, w.radius, w.z]);
        const wheels = new Float32Array(wheel.corners.length * CORNER);
        wheel.corners.forEach(({ at, normal, look }, i) => {
          const facingOut = [0, 1, 2].map((k) => axle[k] * normal[0] + up[k] * normal[1] + ahead[k] * normal[2]);
          const lit = this.lit(facingOut);
          const rim = look[0] > 0.5 ? 0.3 : 0.012;
          wheels.set([0, 1, 2].map((k) => middle[k] + axle[k] * at[0] * w.wide + (up[k] * at[1] + ahead[k] * at[2]) * w.radius), i * CORNER);
          wheels.set(lit.map((v) => v * rim), i * CORNER + 3);
        });
        raster.draw(wheels, wheel.indices);
      }
      if (one.burst) this.drawFlames(raster, item, spot, one.burst);
    }
  }

  drawFlames(raster, { pipes }, spot, burst) {
    const mesh = new Mesh();
    const long = 0.9 + burst * 0.5;
    for (const [x, y, z] of pipes) {
      for (const [dx, dy] of [[0.07, 0], [0, 0.07]]) {
        const c = [[-1, 0], [1, 0], [0.1, 1], [-0.1, 1]].map(([side, t]) => mesh.corner(spot([x + dx * side, y + dy * side, z - long * t]), t ? [0.1, 0.4, 2] : [1.4, 2.4, 4], 0, 0, 0, LAYER.plain));
        mesh.quad(...c);
      }
    }
    const { corners, indices } = mesh.done();
    raster.draw(corners, indices);
  }

  /** The light of one point. Patterns fade with distance, where they would only flicker. */
  shade(out, at, kind, u, v, r, g, b, glow, far) {
    if (kind < LAYER.barrier || kind === SHADE) {
      super.shade(out, at, kind, u, v, r, g, b, glow, far);
      return;
    }
    const { air, accent } = this;
    let p = 1, q = 1, s = 1, shine = 0; // the pattern's colour, and how much of it shines
    if (kind === ROAD) {
      const across = (u + 1) / 2;
      const m = across * glow * 2;
      const edge = Math.min(across, 1 - across) * 14;
      const lane = Math.min(Math.abs(across - 1 / 3), Math.abs(across - 2 / 3)) * 14;
      const dash = part(v / 12);
      const soften = Math.max(0.02, far * 0.0016);
      const paint = clamp((0.13 - Math.abs(edge - 0.42)) / soften + 0.5, 0, 1) * Math.min(1, 0.26 / soften)
        + (dash < 0.4 ? clamp((0.09 - lane) / soften + 0.5, 0, 1) * Math.min(1, 0.18 / soften) : 0);
      const tone = 0.62 + (noise(m * 1.7, v * 0.35) - 0.5) * 0.3 + (far < 40 ? (noise(m * 14, v * 5) - 0.5) * 0.25 * (1 - far / 40) : 0);
      const low = far > 0 ? 1 - Math.min(1, 1.8 / far) : 0;
      const wet = air.wet * (0.35 + 0.65 * soft(0.4, 0.65, noise(m * 0.4 + 9, v * 0.12)));
      const mirror = (low ** 4 * 0.6 + 0.04) * wet;
      const k = Math.min(1, paint * 0.8);
      p = mix(air.road[0] * tone, air.line[0] * 0.85, k); q = mix(air.road[1] * tone, air.line[1] * 0.85, k); s = mix(air.road[2] * tone, air.line[2] * 0.85, k);
      const snow = air.snow * soft(0.62, 1.05, Math.abs(u) + (noise(m, v * 0.4) - 0.5) * 0.4) * 0.85;
      p = mix(p, 0.8, snow); q = mix(q, 0.85, snow); s = mix(s, 0.92, snow);
      const dry = 1 - 0.45 * wet;
      out[at] = p * r * dry + air.haze[0] * mirror; out[at + 1] = q * g * dry + air.haze[1] * mirror; out[at + 2] = s * b * dry + air.haze[2] * mirror;
      return;
    } else if (kind === GROUND || kind === PAVING) {
      let tone = 0.68 + noise(u * 0.02, v * 0.02) * 0.5;
      if (far < 160) tone += (noise(u * 0.7, v * 0.7) - 0.5) * 0.45 * (1 - far / 160);
      if (kind === PAVING && far < 200) tone *= Math.max(Math.abs(part(u / 9) - 0.5), Math.abs(part(v / 9) - 0.5)) > 0.485 ? 0.75 : 1;
      p = q = s = tone;
      if (kind === GROUND) { const green = noise(u * 0.05 + 7, v * 0.05) * (1 - air.snow); p *= 1 - green * 0.3; q *= 1 - green * 0.1; s *= 1 - green * 0.35; }
    } else if (kind === WATER) {
      const low = clamp(1 - 6 / far, 0, 1) ** 4 * 0.75 + 0.08;
      for (let i = 0; i < 3; i++) out[at + i] = mix(air.top[i] * 0.16 + 0.012, air.haze[i] * 0.85, low);
      return;
    } else if (kind === PAINT) {
      const [dark, stripe, white] = this.marksAt(u, v);
      this.repaint(out, at, r, g, b, glow, (own, i) => mix(mix(own, this.car.stripe[i], stripe) * (1 - dark * 0.85), 0.88, white), 1 - dark * 0.8);
      return;
    } else if (kind === GLASS) {
      const [pane] = this.marksAt(u, v);
      const [clear, pillar] = [soft(0.6, 0.9, pane), soft(0.4, 0.1, pane)];
      const { paint, tone } = this.car;
      [r, g, b].forEach((seen, i) => { out[at + i] = seen * clear + paint[i] * tone[i] * glow * pillar; });
      return;
    } else if (kind === NOSE || kind === TAIL) {
      const [lens, hole, white] = this.marksAt(u, v);
      const hot = lens * white;
      const shines = kind === NOSE ? [1, 1.03, 1.1].map((k) => k * mix(0.9, 2, air.night)) : [1.7, 0.05, 0.03].map((k) => k * (this.car.braking ? 1.8 : 0.9));
      const glass = kind === NOSE ? [0.05, 0.055, 0.06] : [0.12, 0.004, 0.005];
      this.repaint(out, at, r, g, b, glow, (own, i) => mix(mix(own, 0.012, Math.max(lens, hole)), 0.62, white * (1 - lens)) + lens * glass[i], 1 - Math.max(hole, lens) * 0.8);
      for (let i = 0; i < 3; i++) out[at + i] += hot * shines[i];
      return;
    } else if (kind === LAYER.barrier) {
      const y = 1 - part(v);
      const kerb = y < 0.19 && Math.floor(part(u) * 4) % 2 === 0;
      if (kerb || (y >= 0.19 && y < 0.35)) { [p, q, s] = accent; shine = y >= 0.19 ? 0.6 : 0; } else p = q = s = y < 0.19 ? 0.9 : y > 0.9 ? 0.3 : 0.7;
    } else if (kind === LAYER.arrows) {
      const x = Math.abs(part(u) - 0.5) * 2;
      const y = 1 - part(v * 2);
      const on = x < 0.86 && part(y - x * 0.52 + 0.1) < 0.36;
      if (on) [p, q, s] = accent; else p = q = s = 0.012;
      shine = on ? 0.9 : 0.02;
    }
    this.paint(out, at, p, q, s, shine, r, g, b, glow);
  }

  /** The three marks of the car's picture at one place, each 0 to 1. */
  marksAt(u, v) {
    const { size: [wide, high], pixels } = this.car.marks;
    const [x, y] = [clamp(u * wide - 0.5, 0, wide - 1.001), clamp((1 - v) * high - 0.5, 0, high - 1.001)];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [fx, fy, o] = [x - i, y - j, (j * wide + i) * 3];
    return [0, 1, 2].map((c) => mix(mix(pixels[o + c], pixels[o + c + 3], fx), mix(pixels[o + wide * 3 + c], pixels[o + wide * 3 + c + 3], fx), fy) / 255);
  }

  /** A point that was lit as plain paint gets another colour of its own; `mirrors` is how much of the sky stays in it. */
  repaint(out, at, r, g, b, glow, colour, mirrors) {
    const { paint, tone } = this.car;
    [r, g, b].forEach((seen, i) => {
      const light = tone[i] * glow;
      out[at + i] = colour(paint[i], i) * light + Math.max(0, seen - paint[i] * light) * mirrors;
    });
  }
}

/** A track with everything that stands on it. */
export class Scene extends RoadStudio {
  constructor(game, def, track) {
    super(game.looks[def.look]);
    this.track = track;
    const { air } = this;
    const seed = hashText(def.name);
    this.place = placeOf(track);
    this.land = buildLand(track, this.place, seed);
    this.lampGap = track.length / Math.round(track.length / LAMP_GAP);
    this.ground = this.makeGround();
    this.roads = this.makeRoads();
    this.props = placeProps(track, this.look, air, this.land, seed).packed;
    this.ridges = makeRidges(this.place.far, seed);
    this.farTone = this.place.far === 'city' ? [0.34, 0.36, 0.44] : air.ground.map((v) => v * 1.1 + 0.05);
  }

  lampAt(s) {
    const f = Math.abs(part(s / this.lampGap) - 0.5) * 2;
    return this.air.lamps * f * f * (3 - 2 * f);
  }

  makeGround() {
    const { land, air } = this;
    const mesh = new Mesh();
    const { vertices, indices } = landMesh(land);
    const floats = new Float32Array(vertices.buffer);
    const signed = new Int8Array(vertices.buffer);
    for (let i = 0; i < floats.length / 4; i++) {
      const at = [floats[i * 4], floats[i * 4 + 1], floats[i * 4 + 2]];
      const lit = this.lit(normalise([signed[i * 16 + 12], signed[i * 16 + 13], signed[i * 16 + 14]]));
      let own = air.ground.map((v, k) => v * [0.84, 0.77, 0.84][k]);
      if (land.water !== null) {
        const sand = soft(3.4, 1.2, at[1] - land.water + 0.5);
        const wet = mix(0.45, 1, soft(-0.1, 0.7, at[1] - land.water));
        own = own.map((v, k) => mix(v, [0.5, 0.37, 0.21][k] * wet, sand));
      }
      if (air.snow) own = own.map((v, k) => mix(v, [0.8, 0.85, 0.93][k], 0.86));
      mesh.corner(at, own.map((v, k) => v * lit[k]), at[0], at[2], 0, land.city ? PAVING : GROUND);
    }
    mesh.indices = [...indices];
    if (land.water !== null) {
      const wide = 4000;
      const c = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => mesh.corner([land.ox + a * wide, land.water, land.oz + b * wide], [0, 0, 0], 0, 0, 0, WATER));
      mesh.quad(...c);
    }
    return mesh.done();
  }

  makeRoads() {
    const mesh = new Mesh();
    const { track, accent } = this;
    this.addRoad(mesh, track, 0);
    for (const fork of track.forks) this.addRoad(mesh, fork.path, -0.03);

    const at = newFrame();
    const point = (road, s, x, y) => { frameAt(road, s, x, at); return [0, 1, 2].map((i) => at.pos[i] + at.up[i] * y); };
    const glow = this.air.night;
    for (const road of [track, ...track.forks.map((fork) => fork.path)]) {
      for (const { s, x } of road.boosts) {
        const row = (k) => [-1, 1].map((side) => mesh.corner(point(road, s + k * BOOST_LENGTH, x + (side * BOOST_WIDTH) / 2, 0.06), [1, 1, 1], (side + 1) / 2, k * 2, -mix(0.35, 2.1, glow), LAYER.arrows));
        const [a, b] = [row(-0.5), row(0.5)];
        mesh.quad(a[0], a[1], b[1], b[0]);
      }
    }
    for (const ramp of track.ramps) {
      const half = track.width[Math.floor(ramp.from / track.step) % track.count] / 2 + 0.3;
      const steps = 8;
      const lit = this.lit([0, 1, 0]);
      const row = (k, across, kind) => {
        const s = ramp.from + (k / steps) * (ramp.to - ramp.from) * 0.999;
        const colour = kind === LAYER.metal ? lit.map((v) => v * 0.1) : lit;
        return across.map((x) => mesh.corner(point(track, s, x * half, rampHeight(track, s) + 0.05), colour, x, (k / steps) * 4, kind === LAYER.metal ? 0 : -mix(0.35, 2.1, glow), kind));
      };
      for (let k = 0; k < steps; k++) {
        for (const [from, to] of [[-1, -0.5], [-0.5, 0], [0, 0.5], [0.5, 1]]) {
          const kind = Math.abs(from + to) > 1 ? LAYER.metal : LAYER.arrows;
          const [a, b] = [row(k, [from, to], kind), row(k + 1, [from, to], kind)];
          mesh.quad(a[0], a[1], b[1], b[0]);
        }
      }
      const s = ramp.from + (ramp.to - ramp.from) * 0.999;
      const top = rampHeight(track, s) + 0.05;
      const side = lit.map((v) => v * 0.1);
      const c = [[-1, -0.2], [1, -0.2], [1, top], [-1, top]].map(([x, y]) => mesh.corner(point(track, s, x * half, y), side, x * 3, y, 0, LAYER.metal));
      mesh.quad(...c);
      const lip = [[-1, s - 0.5], [1, s - 0.5], [1, s], [-1, s]].map(([x, to]) => mesh.corner(point(track, to, x * half, top + 0.03), lit.map((v, i) => v * 0.9 + accent[i]), 0, 0, 0, LAYER.plain));
      mesh.quad(...lip);
    }
    return mesh.done();
  }

  addRoad(mesh, road, lower) {
    const { land, air } = this;
    const rows = road.count + (road.loop ? 1 : 0);
    const lamp = [1, 0.78, 0.5];
    let before = null;
    for (let row = 0; row < rows; row++) {
      const i = row % road.count;
      const s = row * road.step;
      const vector = (list) => [list[i * 3], list[i * 3 + 1], list[i * 3 + 2]];
      const [pos, up, right] = [vector(road.pos), vector(road.up), vector(road.right)];
      const point = (x, y) => [0, 1, 2].map((k) => pos[k] + right[k] * x + up[k] * y);
      const half = road.width[i] / 2;
      const lit = this.lit(up).map((v, k) => v + lamp[k] * this.lampAt(s) * 0.8 + air.glow[k] * 0.1 * air.night);
      const now = { road: [-1, 1].map((side) => mesh.corner(point(side * half, lower), lit, side, s, half, ROAD)), sides: [] };
      for (const side of [-1, 1]) {
        const walled = (side > 0 ? road.wallRight : road.wallLeft)[i] < half + 0.05;
        const tall = walled ? 0.95 : 0.04;
        const inward = this.lit(right.map((v) => -v * side));
        const turn = Math.abs(road.curve[i]) > 0.0065 && road.curve[i] * side < 0 && walled;
        const [kind, glow] = turn ? [LAYER.arrows, -mix(0.35, 2.1, air.night)] : [LAYER.barrier, air.night * 1.7];
        const face = (y) => (turn ? [y, (s * -side) / 2.2] : [s / 16, 0.05 + y * 0.75]);
        const edge = point(side * (half + 0.95), -0.25);
        const deep = edge[1] - land.heightAt(edge[0], edge[2]);
        const toe = deep > 5 ? point(side * (half + 0.95), -1.7) : point(side * (half + 1.4 + Math.min(9, Math.max(0, deep) * 1.5)), 0);
        if (deep <= 5) toe[1] = Math.min(edge[1] - 0.05, land.heightAt(toe[0], toe[2]) - 0.25);
        const grey = lit.map((v) => v * 0.45);
        const bank = deep > 5 ? inward.map((v) => v * 0.25) : lit.map((v, k) => v * (air.snow ? [0.7, 0.75, 0.82][k] : air.ground[k] * 0.8));
        now.sides.push([
          [mesh.corner(point(side * half, lower), lit, s / 8, 0.98, 0, LAYER.barrier), mesh.corner(point(side * (half + 0.55), 0.03), lit, s / 8, 0.83, 0, LAYER.barrier)],
          [mesh.corner(point(side * (half + 0.55), 0), inward, ...face(0), glow, kind), mesh.corner(point(side * (half + 0.5), tall), inward, ...face(1), glow, kind)],
          [mesh.corner(point(side * (half + 0.5), tall), grey), mesh.corner(point(side * (half + 0.88), tall), grey)],
          [mesh.corner(point(side * (half + 0.88), tall), grey), mesh.corner(edge, grey)],
          [mesh.corner(edge, bank), mesh.corner(toe, bank)],
        ]);
      }
      if (before) {
        mesh.quad(before.road[0], before.road[1], now.road[1], now.road[0]);
        now.sides.forEach((strips, side) => strips.forEach(([a, b], k) => mesh.quad(before.sides[side][k][0], before.sides[side][k][1], b, a)));
      }
      before = now;
    }
  }

  /** Draws the race seen by `camera` into bytes of red, green and blue. */
  picture(width, height, camera, cars) {
    const raster = this.raster(width, height, camera);
    // What stands in front first: points behind it are then left out.
    this.drawCopies(raster, PROPS, this.props);
    raster.draw(this.roads.corners, this.roads.indices);
    for (const one of cars) this.drawShade(raster, [one], ...shadeOf(rideOf(one.car)));
    this.drawCars(raster, cars);
    raster.draw(this.ground.corners, this.ground.indices);
    return this.develop(raster);
  }
}

/** The eye behind a car, where the page's camera settles. */
export function chase({ car, pos, forward, up, right, speed = 60, burst = 0, air = false }) {
  const camera = new Chase();
  const view = { pos, travel: forward, road: { forward, up, right }, box: rideOf(car) };
  camera.jump(view);
  const state = { speed: clamp(speed / 80, 0, 1), nitro: burst ? 1 : 0, slide: 0, air, sweep: 0, crashed: false };
  for (let i = 0; i < 40; i++) camera.follow(view, state, 0.1, false, true);
  return camera;
}

const GARAGE = { time: 'day', weather: 'clear', sky: '#5d7fa8', horizon: '#c9d3dc', sun: '#fff4e0', ground: '#8a8d92', road: '#3a3d45', line: '#ffffff', glow: '#35e0ff', fog: 0 };

/** One car in a plain bright place, seen from behind and beside, as in the game's garage. `turn` goes round it, in radians. */
export function carPicture(width, height, car, turn = 0.75) {
  const studio = new RoadStudio(GARAGE);
  const view = { pos: [0, 0, 0], baseForward: [0, 0, -1], baseUp: [0, 1, 0], box: rideOf(car) };
  const camera = new Chase();
  camera.circle(view, turn, 7.6, 2.1, 0.27, 10, 0.55);
  const cars = [{ car, pos: view.pos, forward: view.baseForward, up: view.baseUp }];
  const raster = studio.raster(width, height, camera);
  const floor = new Mesh();
  const lit = studio.lit([0, 1, 0]).map((v) => v * 0.16);
  floor.quad(...[[-60, 60], [60, 60], [60, -60], [-60, -60]].map(([x, z]) => floor.corner([x, 0, z], lit)));
  const { corners, indices } = floor.done();
  raster.draw(corners, indices);
  studio.drawShade(raster, cars, ...shadeOf(view.box));
  studio.drawCars(raster, cars);
  return studio.develop(raster);
}
