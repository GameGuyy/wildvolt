// Pictures of a race as the phone shows it: the same land, scenery, cars and light, drawn in plain JavaScript.
// Clouds, fine grain, mirrors and most smoke are left out.
import { LAYER } from '../page/art.js';
import { Chase } from '../page/chase.js';
import { carShape, pipesOf, wheelShape, wheelsOf } from '../page/carshape.js';
import { clamp, crossInto, hashText, light, mix, normalise, random, soft } from '../../../core/page/gl.js';
import { buildLand, landMesh, placeOf } from '../page/land.js';
import { PROPS } from '../page/props.js';
import { placeProps } from '../page/scenery.js';
import { COPY_FLOATS } from '../../../core/page/copies.js';
import { LAMP_GAP, roadAir } from '../page/air.js';
import { BOOST_LENGTH, BOOST_WIDTH, frameAt, newFrame, rampHeight } from '../rules/track.mjs';
import { CORNER, Raster } from '../../../core/kit/raster.mjs';

/** Kinds of surface beyond the layers of the page's own art. */
const ROAD = 20, GROUND = 21, PAVING = 22, WATER = 23, SHADE = 24, PAINT = 25, BRIGHT = 26;

/** The page's curve from light to screen. */
const show = (c) => {
  const k = c * 0.92;
  return 255 * Math.sqrt(clamp((k * (2.51 * k + 0.03)) / (k * (2.43 * k + 0.59) + 0.14), 0, 1));
};

const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y);
  const u = x - i, v = y - j;
  const at = (a, b) => { const h = Math.imul(Math.imul(a, 374761393) ^ Math.imul(b, 668265263), 1274126177); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v);
  return mix(mix(at(i, j), at(i + 1, j), p), mix(at(i, j + 1), at(i + 1, j + 1), p), q);
};
const part = (v) => v - Math.floor(v);

/** Grows a list of corners and triangles. */
class Mesh {
  constructor() { this.corners = []; this.indices = []; }

  corner(place, colour, u = 0, v = 0, glow = 0, kind = 0) {
    this.corners.push(place[0], place[1], place[2], colour[0], colour[1], colour[2], u, v, glow, kind);
    return this.corners.length / CORNER - 1;
  }

  quad(a, b, c, d) { this.indices.push(a, b, c, a, c, d); }

  done() { return { corners: new Float32Array(this.corners), indices: new Uint32Array(this.indices) }; }
}

const meshes = new Map();
/** A finished shape of the page as plain numbers. */
function shapeOf(key, make, crease) {
  if (!meshes.has(key)) {
    const { vertices, indices } = make().finish(crease);
    const { buffer, byteOffset, byteLength } = vertices;
    const count = byteLength / 28;
    const floats = new Float32Array(buffer, byteOffset, count * 7);
    const signed = new Int8Array(buffer, byteOffset, byteLength);
    const looks = new Uint8Array(buffer, byteOffset, byteLength);
    const corners = [];
    for (let i = 0; i < count; i++) {
      const n = i * 28;
      corners.push({
        at: [floats[i * 7], floats[i * 7 + 1], floats[i * 7 + 2]],
        normal: normalise([signed[n + 12], signed[n + 13], signed[n + 14]]),
        look: [looks[n + 16] / 255, looks[n + 17] / 255, looks[n + 18] / 255, looks[n + 19]],
        u: floats[i * 7 + 5], v: floats[i * 7 + 6],
      });
    }
    meshes.set(key, { corners, indices });
  }
  return meshes.get(key);
}

/** The light of a look, and cars standing in it. */
class Studio {
  constructor(look) {
    this.look = look;
    this.air = roadAir(look);
    this.accent = light(look.glow);
    this.ridges = [];
    this.farTone = [0, 0, 0];
  }

  /** The light that falls on a surface facing `n`. */
  lit(n) {
    const { ambient, bounce, direct, sunAt } = this.air;
    const up = n[1] * 0.5 + 0.5;
    const sun = Math.max(0, n[0] * sunAt[0] + n[1] * sunAt[1] + n[2] * sunAt[2]);
    return [0, 1, 2].map((i) => mix(bounce[i], ambient[i], up) + direct[i] * sun);
  }

  /** `cars`: { car, paint, pos, forward, up, steer, burst, height }[]. */
  drawCars(raster, cars, close = 45) {
    const { eye } = raster.camera;
    const { air } = this;
    for (const one of cars) {
      const { car, pos } = one;
      const away = Math.hypot(pos[0] - eye[0], pos[1] - eye[1], pos[2] - eye[2]);
      if (away > 900) continue;
      const near = away < close;
      const forward = normalise([...one.forward]);
      const right = normalise(crossInto([0, 0, 0], forward, one.up));
      const up = crossInto([0, 0, 0], right, forward);
      const spot = ([x, y, z]) => [0, 1, 2].map((i) => pos[i] + right[i] * x + up[i] * y + forward[i] * z);
      const paint = light(one.paint ?? car.paint);
      const trim = light(car.trim);
      const stripe = car.stripe && car.stripe !== 'none' ? 1 : 0;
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
      const shape = shapeOf(`car ${near} ${car.body} ${car.height} ${car.spoiler} ${car.name}`, () => carShape(car, near), near ? 0.78 : 0.6);
      const out = new Float32Array(shape.corners.length * CORNER);
      shape.corners.forEach(({ at, normal, look, u, v }, i) => {
        const place = spot(at);
        const facingOut = [0, 1, 2].map((k) => right[k] * normal[0] + up[k] * normal[1] + forward[k] * normal[2]);
        const lit = this.lit(facingOut);
        const { facing, sky, strength } = mirrored(facingOut, place);
        const painted = look[0] > 0.75;
        const shine = (look[3] / 255) * (look[0] < 0.25 && look[1] > 0.5 ? 0.55 : strength);
        const shade = mix(0.3, 1, soft(0.02, 0.62, at[1])) * mix(0.55, 1, soft(-0.9, 0.1, normal[1]));
        const deep = painted ? mix(0.62, 1.12, facing) : 1;
        const base = painted ? paint : look[0] > 0.25 ? trim : [look[1] ** 2, look[1] ** 2, look[1] ** 2];
        const lamp = look[2] > 0.75 ? [1.7 * (one.braking ? 2 : 0.8), 0.04, 0.03] : look[2] > 0.2 ? [1, 1.05, 1.15].map((k) => k * mix(0.35, 2, air.night)) : [0, 0, 0];
        const n = i * CORNER;
        out.set(place, n);
        for (let k = 0; k < 3; k++) out[n + 3 + k] = base[k] * deep * lit[k] * shade * (1 - shine * 0.6) + sky[k] * shine * shade * 1.25 + lamp[k];
        out[n + 6] = u; out[n + 7] = v;
        out[n + 8] = lit[1] * shade;
        out[n + 9] = painted && stripe ? PAINT : 0;
      });
      this.stripe = stripe ? { colour: light(car.stripe), body: car.body } : null;
      raster.draw(out, shape.indices, shape.indices.length, true);

      const wheel = shapeOf(`wheel ${near}`, () => wheelShape(near), near ? 0.8 : 0.5);
      for (const w of away < close * 6 ? wheelsOf(car) : []) {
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
      if (one.burst) this.drawFlames(raster, car, spot, one.burst);
    }
  }

  drawFlames(raster, car, spot, burst) {
    const mesh = new Mesh();
    const long = 0.9 + burst * 0.5;
    for (const [x, y, z] of pipesOf(car)) {
      for (const [dx, dy] of [[0.07, 0], [0, 0.07]]) {
        const c = [[-1, 0], [1, 0], [0.1, 1], [-0.1, 1]].map(([side, t]) => mesh.corner(spot([x + dx * side, y + dy * side, z - long * t]), t ? [0.1, 0.4, 2] : [1.4, 2.4, 4], 0, 0, 0, BRIGHT));
        mesh.quad(...c);
      }
    }
    const { corners, indices } = mesh.done();
    raster.draw(corners, indices);
  }

  drawShade(raster, cars) {
    const mesh = new Mesh();
    for (const { pos, forward, up, height = 0 } of cars) {
      if (height > 7) continue;
      const right = crossInto([0, 0, 0], forward, up);
      const rings = [[0.45, 0.8 * (1 - height / 7)], [1, 0]].map(([size, dark]) => Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return mesh.corner([0, 1, 2].map((k) => pos[k] + right[k] * Math.cos(a) * 1.4 * size + forward[k] * Math.sin(a) * 2.8 * size + up[k] * (0.05 - height)), [0, 0, 0], 0, 0, dark, SHADE);
      }));
      for (let i = 0; i < 12; i++) mesh.quad(rings[0][i], rings[0][i + 1], rings[1][i + 1], rings[1][i]);
      for (let i = 1; i < 11; i++) mesh.indices.push(rings[0][0], rings[0][i], rings[0][i + 1]);
    }
    const { corners, indices } = mesh.done();
    raster.draw(corners, indices);
  }

  /** The light of one point. Patterns fade with distance, where they would only flicker. */
  shade(out, at, kind, u, v, r, g, b, glow, far) {
    const { air, accent } = this;
    let p = 1, q = 1, s = 1, shine = 0; // the pattern's colour, and how much of it shines
    if (kind === LAYER.plain || kind === BRIGHT) { /* as it is */ } else if (kind === ROAD) {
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
    } else if (kind === SHADE) {
      const k = 1 - glow;
      out[at] *= k; out[at + 1] *= k; out[at + 2] *= k;
      return;
    } else if (kind === PAINT) {
      if (this.onStripe(u, v)) { const { colour } = this.stripe; out[at] = colour[0] * glow + r * 0.12; out[at + 1] = colour[1] * glow + g * 0.12; out[at + 2] = colour[2] * glow + b * 0.12; return; }
    } else if (kind === LAYER.office || kind === LAYER.glass) {
      const n = 8, m = kind === LAYER.office ? 8 : 16;
      const i = Math.floor(u * n), j = Math.floor(v * m);
      const x = part(u * n), y = part(v * m);
      const lights = kind === LAYER.office ? hashOf(i & 7, j & 7) < 0.42 : hashOf(3, j & 15) < 0.3;
      const pane = kind === LAYER.office ? x > 0.19 && x < 0.81 && y > 0.2 && y < 0.8 : y > 0.2 && x > 0.08;
      const clear = clamp(1.6 - far / 260, 0, 1); // windows melt together far away
      const wall = kind === LAYER.office ? 0.62 : 0.12, dark = kind === LAYER.office ? 0.05 : 0.24;
      const near = pane ? (lights ? 0.6 : dark) : wall;
      p = mix(kind === LAYER.office ? 0.4 : 0.24, near, clear);
      q = p * (kind === LAYER.glass ? 1.35 : 1); s = p * (kind === LAYER.glass ? 1.8 : 0.96);
      shine = mix(0.16, pane && lights ? 0.9 : 0, clear);
    } else if (kind === LAYER.crowd) {
      const [i, j] = [Math.floor(u * 22), Math.floor(v * 8)];
      const h = hashOf(i & 63, j & 63);
      if (part(v * 8) < 0.2) p = q = s = 0.1;
      else if (h < 0.12) p = q = s = 0.03;
      else if (h < 0.45) [p, q, s] = accent;
      else { p = 0.1 + hashOf(i, j + 99) * 0.5; q = 0.1 + hashOf(i + 99, j) * 0.4; s = 0.1 + hashOf(i + 50, j + 50) * 0.5; }
      shine = 0.05;
    } else if (kind === LAYER.barrier) {
      const y = 1 - part(v);
      const kerb = y < 0.19 && Math.floor(part(u) * 4) % 2 === 0;
      if (kerb || (y >= 0.19 && y < 0.35)) { [p, q, s] = accent; shine = y >= 0.19 ? 0.6 : 0; } else p = q = s = y < 0.19 ? 0.9 : y > 0.9 ? 0.3 : 0.7;
    } else if (kind === LAYER.neon) {
      const [i, j] = [Math.floor(u * 2), Math.floor(v * 2)];
      const [x, y] = [part(u * 2), part(v * 2)];
      const line = Math.max(Math.abs(x - 0.5), Math.abs(y - 0.5));
      const sign = (line > 0.38 && line < 0.45) || (Math.abs(x - 0.5) < 0.22 && Math.abs(part(y * 4) - 0.5) < 0.2 && y > 0.2 && y < 0.8);
      const hue = [[0.1, 0.9, 1], [1, 0.12, 0.6], [1, 0.7, 0.1], [0.5, 0.2, 1]][(i & 1) + (j & 1) * 2];
      p = sign ? hue[0] : 0.01; q = sign ? hue[1] : 0.01; s = sign ? hue[2] : 0.02;
      shine = sign ? 0.9 : 0;
    } else if (kind === LAYER.board) {
      const y = 1 - part(v);
      const top = y < 0.5;
      const word = Math.abs(part(y * 2) - 0.38) < 0.17 && u > 0.1 && u < 0.9 && part(u * 9) > 0.22;
      if (word) p = q = s = top ? 0.9 : 0.02;
      else if (top) [p, q, s] = accent;
      else p = q = s = 0.85;
      shine = 0.5;
    } else if (kind === LAYER.metal) {
      p = q = s = far < 60 ? (Math.floor(u * 32) & 1 ? 0.9 : 0.5) : 0.7;
    } else if (kind === LAYER.arrows) {
      const x = Math.abs(part(u) - 0.5) * 2;
      const y = 1 - part(v * 2);
      const on = x < 0.86 && part(y - x * 0.52 + 0.1) < 0.36;
      if (on) [p, q, s] = accent; else p = q = s = 0.012;
      shine = on ? 0.9 : 0.02;
    }
    const warm = glow > 0 ? glow * shine : 0;
    const white = glow < 0 ? -glow * shine : 0;
    out[at] = p * (r + warm + white); out[at + 1] = q * (g + warm * 0.86 + white); out[at + 2] = s * (b + warm * 0.66 + white);
  }

  /** The page's stripes, which it paints on a picture of the car from above (upper half) and from the side. */
  onStripe(u, v) {
    const { body } = this.stripe;
    if (v < 0.5) { // the flash along the side
      const z = u * 5.12 - 2.56;
      const y = v * 3;
      const t = (z + 2.2) / 4.1;
      return t > 0 && t < 1 && y > mix(0.6, 0.41, t) && y < mix(0.78, 0.45, t);
    }
    const x = (v - 0.75) * 4.4;
    if (body === 'muscle' || body === 'coupe') return Math.abs(Math.abs(x) - 0.2) < 0.11;
    if (body === 'rally' || body === 'buggy') return (x > 0.22 && x < 0.62) || (x > 0.07 && x < 0.14);
    const t = u;
    return Math.abs(x) > mix(0.24, 0.05, t) && Math.abs(x) < mix(0.52, 0.12, t);
  }

  /** Adds the sky, the far scenery and the haze, and turns light into bytes. */
  develop({ width, height, depth, light: made, camera, zoom }) {
    const { air, ridges, farTone } = this;
    const { eye, right, up, forward } = camera;
    const out = Buffer.alloc(width * height * 3);
    const [clouds, thickness, night] = air.air;
    const cover = mix(0.63, 0.3, clouds);
    const tone = farTone.map((v, i) => v * 0.45 * (air.ambient[i] * 1.3 + air.direct[i] * 0.45));
    for (let y = 0, at = 0; y < height; y++) {
      for (let x = 0; x < width; x++, at++) {
        const px = (x + 0.5 - width / 2) / zoom, py = (height / 2 - y - 0.5) / zoom;
        const long = Math.sqrt(px * px + py * py + 1);
        const dx = (forward[0] + right[0] * px + up[0] * py) / long;
        const dy = (forward[1] + right[1] * px + up[1] * py) / long;
        const dz = (forward[2] + right[2] * px + up[2] * py) / long;
        const sun = Math.max(0, dx * air.sunAt[0] + dy * air.sunAt[1] + dz * air.sunAt[2]);
        const towards = sun ** 4;
        const c = at * 3;
        if (depth[at] > 0) {
          const t = (long / depth[at]) * air.thick;
          const veil = 1 - Math.exp(-t * Math.sqrt(t));
          for (let i = 0; i < 3; i++) out[c + i] = show(mix(made[c + i], mix(air.haze[i], air.hazeSun[i], towards), veil));
          continue;
        }
        const turn = Math.atan2(dx, -dz) / (Math.PI * 2) + 0.5;
        const slope = dy / Math.sqrt(1 - dy * dy);
        const ridge = ridges.find(({ line, far, base }) => slope < (line[Math.floor(turn * line.length) % line.length] - base - eye[1] * 0.02) / far);
        const rise = Math.max(0, dy);
        const low = Math.exp(-rise * mix(5.5, 2.4, thickness));
        const over = dy > 0.02 ? noise((dx / (rise + 0.13)) * 1.6 + 40, (dz / (rise + 0.13)) * 1.6 + 40) * 0.6 + noise((dx / (rise + 0.13)) * 4.1, (dz / (rise + 0.13)) * 4.1) * 0.4 : 0;
        const cloud = soft(cover, cover + 0.2, over) * soft(0.015, 0.16, dy) * mix(0.72, 0.92, clouds);
        for (let i = 0; i < 3; i++) {
          let v = mix(air.top[i], air.horizon[i], low * 0.97) * mix(1, 0.72, rise * rise);
          v += air.sunColour[i] * ((sun ** 7 * 0.22 * low + sun ** 42 * 0.3) * mix(1, 0.35, night) + (sun > 0.9995 ? 6 * (1 - clouds * 0.9) : 0));
          v = mix(v, mix(air.horizon[i] * 0.75 + air.top[i] * 0.35, air.sunColour[i], 0.34 + 0.5 * sun ** 3) * mix(1.15, 0.2, night) * mix(1, 0.62, clouds), cloud);
          if (ridge) v = mix(tone[i], mix(air.haze[i], air.hazeSun[i], towards), ridge.veil);
          out[c + i] = show(v);
        }
      }
    }
    return out;
  }

  raster(width, height, camera) {
    const raster = new Raster(width, height, (into, at, kind, u, v, r, g, b, glow, far) => this.shade(into.light, at, kind, u, v, r, g, b, glow, far));
    raster.look(camera);
    return raster;
  }
}

/** A track with everything that stands on it. */
export class Scene extends Studio {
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

  /** Every prop near enough to see, as one mesh for each kind and nearness. */
  drawProps(raster) {
    const { eye, forward } = raster.camera;
    const { air } = this;
    const wide = raster.width / raster.height;
    for (const [name, { places }] of Object.entries(this.props)) {
      const [near, far, crease, change, end] = PROPS[name];
      for (let n = 0; n < places.length; n += COPY_FLOATS) {
        const [x, y, z, heading, sx, sy, sz, slope, tr, tg, tb, own] = places.subarray(n, n + COPY_FLOATS);
        const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
        const away = Math.hypot(dx, dz);
        if (away > end) continue;
        const ahead = dx * forward[0] + dy * forward[1] + dz * forward[2];
        const size = 14 + sx + sy + sz;
        if (ahead < -size || away > size + ahead * Math.hypot(1, wide * raster.camera.wide) + size) continue;
        const shape = shapeOf(away > change && near !== far ? `${name} far` : name, away > change ? far : near, crease);
        const grown = soft(end, end * 0.86, away);
        const [c, s, cs, sn] = [Math.cos(heading), Math.sin(heading), Math.cos(slope), Math.sin(slope)];
        const out = new Float32Array(shape.corners.length * CORNER);
        shape.corners.forEach(({ at, normal, look, u, v }, i) => {
          const [px, py, pz] = [at[0] * sx, at[1] * sy * grown, at[2] * sz];
          const turned = (a, b, d) => [c * a - s * sn * b + s * cs * d, cs * b + sn * d, s * a + c * sn * b - c * cs * d];
          const [wx, wy, wz] = turned(px, py, pz);
          const facing = turned(...normal);
          const code = Math.round(look[3]);
          const [layer, shine] = [code >> 3, code & 3];
          const moves = Math.floor((u + 50) / 100);
          if (moves > 0.5 && moves < 2.5) { facing[1] += 0.55; normalise(facing); }
          const lit = this.lit(facing);
          const foot = mix(0.55, 1, soft(-0.4, 1.6, py));
          const lamp = air.lamps * 0.13 * Math.exp(-Math.max(py, 0) * 0.22);
          const tint = code & 4 ? [tr, tg, tb] : [1, 1, 1];
          const snow = air.snow * soft(0.35, 0.8, facing[1]) * (py > -0.2 ? 0.92 : 0);
          const n10 = i * CORNER;
          out[n10] = x + wx; out[n10 + 1] = y + wy; out[n10 + 2] = z + wz;
          for (let k = 0; k < 3; k++) {
            const base = mix(look[k] * look[k] * tint[k], [0.86, 0.9, 0.96][k], snow);
            out[n10 + 3 + k] = base * (lit[k] * foot + [1, 0.74, 0.45][k] * lamp + (shine === 3 ? mix(0.55, 3.2, air.night) : 0));
          }
          let [pu, pv] = [u - moves * 100, v];
          if (layer === LAYER.office || layer === LAYER.glass) {
            const step = sy <= 1.5 ? 0.9643 : 0;
            const shift = Math.floor(own * 8) / 8;
            pu = pu * (Math.max(1, sx) / 28 + step) + shift;
            pv = pv * (Math.max(1, sy) / 28 + step) + shift;
          }
          out[n10 + 6] = pu; out[n10 + 7] = pv;
          out[n10 + 8] = shine === 1 ? air.night * 1.7 : shine === 2 ? -mix(0.35, 2.1, air.night) : 0;
          out[n10 + 9] = layer;
        });
        raster.draw(out, shape.indices, shape.indices.length, true);
      }
    }
  }

  /** Draws the race seen by `camera` into bytes of red, green and blue. */
  picture(width, height, camera, cars) {
    const raster = this.raster(width, height, camera);
    // What stands in front first: points behind it are then left out.
    this.drawProps(raster);
    raster.draw(this.roads.corners, this.roads.indices);
    this.drawShade(raster, cars);
    this.drawCars(raster, cars);
    raster.draw(this.ground.corners, this.ground.indices);
    return this.develop(raster);
  }

}

const hashOf = (a, b) => { const h = Math.imul(Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663), 1274126177); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** The outline of the far scenery all round, the nearer line first. */
function makeRidges(kind, seed) {
  const rnd = random(seed);
  const steps = 2048;
  return [1, 0].map((near) => {
    const waves = Array.from({ length: 9 }, (_, i) => [3 * (i + 1 + Math.floor(rnd() * 2)), rnd() * 7, 1 / (1 + i * 0.8)]);
    const line = new Float32Array(steps);
    let [wide, high] = [0, 0];
    for (let i = 0; i < steps; i++) {
      const a = (i / steps) * Math.PI * 2;
      const here = waves.reduce((sum, [f, p, k]) => sum + (kind === 'peaks' ? 1 - Math.abs(Math.sin(a * f + p)) * 1.5 : Math.sin(a * f + p)) * k, 0);
      let h = 40 + here * (near ? 7 : 13) - near * 12;
      if (kind === 'peaks') h = 52 + here * (near ? 13 : 24) - near * 26;
      if (kind === 'mesas') h = near ? 22 + here * 5 : 30 + Math.round(clamp(here * 1.1 + 0.6, 0, 2)) * 26;
      if (kind === 'city') {
        if (wide-- <= 0) { wide = 5 + Math.floor(rnd() * 12); high = (near ? 24 : 34) + rnd() ** 2 * (near ? 60 : 82) + 8; }
        h = high;
      }
      line[i] = clamp(h, 4, 122) * (near ? 200 : 260) / 128;
    }
    return { line, far: near ? 820 : 1000, base: 26, veil: near ? 0.46 : 0.72 };
  });
}

/** The eye behind a car, where the page's camera settles. */
export function chase({ pos, forward, up, right, speed = 60, burst = 0, air = false }) {
  const camera = new Chase();
  const view = { pos, travel: forward, road: { forward, up, right } };
  camera.jump(view);
  const state = { speed: clamp(speed / 80, 0, 1), nitro: burst ? 1 : 0, slide: 0, air, sweep: 0, crashed: false };
  for (let i = 0; i < 40; i++) camera.follow(view, state, 0.1, false, true);
  return camera;
}

const GARAGE = { time: 'day', weather: 'clear', sky: '#5d7fa8', horizon: '#c9d3dc', sun: '#fff4e0', ground: '#8a8d92', road: '#3a3d45', line: '#ffffff', glow: '#35e0ff', fog: 0 };

/** One car in a plain bright place, seen from behind and beside, as in the game's garage. */
export function carPicture(width, height, car) {
  const studio = new Studio(GARAGE);
  const view = { pos: [0, 0, 0], baseForward: [0, 0, -1], baseUp: [0, 1, 0] };
  const camera = new Chase();
  camera.circle(view, 0.75, 7.6, 2.1, 0.27, 10, 0.55);
  const cars = [{ car, pos: view.pos, forward: view.baseForward, up: view.baseUp }];
  const raster = studio.raster(width, height, camera);
  const floor = new Mesh();
  const lit = studio.lit([0, 1, 0]).map((v) => v * 0.16);
  floor.quad(...[[-60, 60], [60, 60], [60, -60], [-60, -60]].map(([x, z]) => floor.corner([x, 0, z], lit)));
  const { corners, indices } = floor.done();
  raster.draw(corners, indices);
  studio.drawShade(raster, cars);
  studio.drawCars(raster, cars);
  return studio.develop(raster);
}
