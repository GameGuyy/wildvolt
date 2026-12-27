// The studio for pictures without a browser: the light, the sky and the haze of the page, worked out in plain JavaScript.
// A section extends `Studio` with the things that stand in its places. Clouds, fine grain and mirrors are simpler here.
import { clamp, crossInto, light, mix, normalise, random, soft } from '../page/gl.js';
import { COPY_FLOATS } from '../page/copies.js';
import { COVERED, LAYER, STORMY, WINDY } from '../page/lit.js';
import { CORNER, Raster } from './raster.mjs';

/** The kind of surface of a shadow. */
export const SHADE = 24;

/** The page's curve from light to screen. */
const show = (c) => {
  const k = c * 0.92;
  return 255 * Math.sqrt(clamp((k * (2.51 * k + 0.03)) / (k * (2.43 * k + 0.59) + 0.14), 0, 1));
};

export const noise = (x, y) => {
  const i = Math.floor(x), j = Math.floor(y);
  const u = x - i, v = y - j;
  const at = (a, b) => { const h = Math.imul(Math.imul(a, 374761393) ^ Math.imul(b, 668265263), 1274126177); return ((h ^ (h >>> 15)) >>> 0) / 4294967296; };
  const p = u * u * (3 - 2 * u), q = v * v * (3 - 2 * v);
  return mix(mix(at(i, j), at(i + 1, j), p), mix(at(i, j + 1), at(i + 1, j + 1), p), q);
};
export const part = (v) => v - Math.floor(v);

/** Grows a list of corners and triangles. */
export class Mesh {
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
export function shapeOf(key, make, crease) {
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
        moves: signed[n + 15],
        look: [looks[n + 16] / 255, looks[n + 17] / 255, looks[n + 18] / 255, looks[n + 19]],
        u: floats[i * 7 + 5], v: floats[i * 7 + 6],
      });
    }
    meshes.set(key, { corners, indices });
  }
  return meshes.get(key);
}

/** A steady number from 0 to 1 for a cell of a pattern. */
export const hashOf = (a, b) => { const h = Math.imul(Math.imul(a + 1, 73856093) ^ Math.imul(b + 1, 19349663), 1274126177); return ((h ^ (h >>> 13)) >>> 0) / 4294967296; };

/** The outline of the far scenery all round, the nearer line first. */
export function makeRidges(kind, seed) {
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

/** The light of a look, and what every picture is made with. `air` is what `airOf` (core/page/sky.js) gives. */
export class Studio {
  constructor(look, air) {
    this.look = look;
    this.air = air;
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

  /** The soft shadow on the ground under each of `things`, { pos, forward, up, height }, `wide` and `long` from its middle. */
  drawShade(raster, things, wide, long) {
    const mesh = new Mesh();
    for (const { pos, forward, up, height = 0 } of things) {
      if (height > 7) continue;
      const right = crossInto([0, 0, 0], forward, up);
      const rings = [[0.45, 0.8 * (1 - height / 7)], [1, 0]].map(([size, dark]) => Array.from({ length: 13 }, (_, i) => {
        const a = (i / 12) * Math.PI * 2;
        return mesh.corner([0, 1, 2].map((k) => pos[k] + right[k] * Math.cos(a) * wide * size + forward[k] * Math.sin(a) * long * size + up[k] * (0.05 - height)), [0, 0, 0], 0, 0, dark, SHADE);
      }));
      for (let i = 0; i < 12; i++) mesh.quad(rings[0][i], rings[0][i + 1], rings[1][i + 1], rings[1][i]);
      for (let i = 1; i < 11; i++) mesh.indices.push(rings[0][0], rings[0][i], rings[0][i + 1]);
    }
    const { corners, indices } = mesh.done();
    raster.draw(corners, indices);
  }

  /**
   * The light of one point of a surface, written into `out` from `at`. Kinds are the layers of lit.js, whose patterns
   * fade with distance, where they would only flicker. A section paints its own kinds and leaves the rest to this.
   * `r`, `g`, `b` is the colour in its light, `far` how far away it is.
   */
  shade(out, at, kind, u, v, r, g, b, glow, far) {
    if (kind === SHADE) {
      const k = 1 - glow;
      out[at] *= k; out[at + 1] *= k; out[at + 2] *= k;
      return;
    }
    const { accent } = this;
    let p = 1, q = 1, s = 1, shine = 0; // the pattern's colour, and how much of it shines
    if (kind === LAYER.office || kind === LAYER.glass) {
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
    }
    this.paint(out, at, p, q, s, shine, r, g, b, glow);
  }

  /** Writes a pattern's colour in its light. `glow` above 0 is the warm light of windows, and below 0 that of signs. */
  paint(out, at, p, q, s, shine, r, g, b, glow) {
    const warm = glow > 0 ? glow * shine : 0;
    const white = glow < 0 ? -glow * shine : 0;
    out[at] = p * (r + warm + white); out[at + 1] = q * (g + warm * 0.86 + white); out[at + 2] = s * (b + warm * 0.66 + white);
  }

  /** Draws the near shape of a kind (core/page/scenery.js) where the matrix `place` puts it, as `drawShape` of lit.js does. */
  drawShape(raster, [near, , crease], place, tint, floor = place[13]) {
    const [size, right, up, ahead] = [[], [], [], []];
    [right, up, ahead].forEach((axis, i) => {
      size.push(Math.hypot(place[i * 4], place[i * 4 + 1], place[i * 4 + 2]));
      for (let k = 0; k < 3; k++) axis.push(place[i * 4 + k] / size[i]);
    });
    this.put(raster, shapeOf(near, near, crease), [place[12], place[13], place[14]], size, right, up, ahead, tint, 1, floor);
  }

  /** Draws every copy near enough to see, as `drawCopies` of copies.js does. `packed`: { name: what packCopies gave }. */
  drawCopies(raster, kinds, packed) {
    const { eye, forward } = raster.camera;
    const wide = raster.width / raster.height;
    for (const [name, { places }] of Object.entries(packed)) {
      const [near, far, crease, change, end] = kinds[name];
      for (let n = 0; n < places.length; n += COPY_FLOATS) {
        const [x, y, z, heading, sx, sy, sz, slope, ...tint] = places.subarray(n, n + COPY_FLOATS);
        const [dx, dy, dz] = [x - eye[0], y - eye[1], z - eye[2]];
        const away = Math.hypot(dx, dz);
        if (away > end) continue;
        const ahead = dx * forward[0] + dy * forward[1] + dz * forward[2];
        const size = 14 + sx + sy + sz;
        if (ahead < -size || away > size + ahead * Math.hypot(1, wide * raster.camera.wide) + size) continue;
        const make = away > change ? far : near;
        const [c, s, cs, sn] = [Math.cos(heading), Math.sin(heading), Math.cos(slope), Math.sin(slope)];
        this.put(raster, shapeOf(make, make, crease), [x, y, z], [sx, sy, sz], [c, 0, s], [-s * sn, cs, c * sn], [s * cs, sn, -c * cs], tint, soft(end, end * 0.86, away));
      }
    }
  }

  /** Puts a shape into the picture with the light of lit.js. `grown` lets it rise out of the haze; `floor` is the height of the ground, if not its own 0. */
  put(raster, { corners, indices }, [x, y, z], [sx, sy, sz], right, up, ahead, [tr, tg, tb, own], grown = 1, floor = null) {
    const { air } = this;
    const turned = (a, b, d) => [0, 1, 2].map((k) => right[k] * a + up[k] * b + ahead[k] * d);
    const out = new Float32Array(corners.length * CORNER);
    corners.forEach(({ at, normal, moves, look, u, v }, i) => {
      const [px, py, pz] = [at[0] * sx, at[1] * sy * grown, at[2] * sz];
      const [wx, wy, wz] = turned(px, py, pz);
      const facing = turned(...normal);
      const code = Math.round(look[3]);
      const [layer, shine] = [code >> 3, code & 3];
      if (moves === WINDY || moves === STORMY) { facing[1] += 0.55; normalise(facing); }
      const lit = this.lit(facing);
      const high = floor === null ? py : y + wy - floor;
      const foot = mix(0.55, 1, soft(-0.4, 1.6, high));
      const lamp = air.lamps * 0.13 * Math.exp(-Math.max(high, 0) * 0.22);
      const tint = code & 4 ? [tr, tg, tb] : [1, 1, 1];
      const snow = moves === COVERED ? 0 : air.snow * soft(0.35, 0.8, facing[1]) * (high > -0.2 ? 0.92 : 0);
      const n = i * CORNER;
      out[n] = x + wx; out[n + 1] = y + wy; out[n + 2] = z + wz;
      for (let k = 0; k < 3; k++) {
        const base = mix(look[k] * look[k] * tint[k], [0.86, 0.9, 0.96][k], snow);
        out[n + 3 + k] = base * (lit[k] * foot + [1, 0.74, 0.45][k] * lamp + (shine === 3 ? mix(0.55, 3.2, air.night) : 0));
      }
      let [pu, pv] = [u, v];
      if (layer === LAYER.office || layer === LAYER.glass) {
        const step = sy <= 1.5 ? 0.9643 : 0;
        const shift = Math.floor(own * 8) / 8;
        pu = pu * (Math.max(1, sx) / 28 + step) + shift;
        pv = pv * (Math.max(1, sy) / 28 + step) + shift;
      }
      out[n + 6] = pu; out[n + 7] = pv;
      out[n + 8] = shine === 1 ? air.night * 1.7 : shine === 2 ? -mix(0.35, 2.1, air.night) : 0;
      out[n + 9] = layer;
    });
    raster.draw(out, indices, indices.length, true);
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
