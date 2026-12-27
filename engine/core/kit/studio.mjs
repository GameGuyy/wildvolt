// The studio for pictures without a browser: the light, the sky and the haze of the page, worked out in plain JavaScript.
// A section extends `Studio` with the things that stand in its places. Clouds, fine grain and mirrors are simpler here.
import { clamp, crossInto, light, mix, normalise, random, soft } from '../page/gl.js';
import { CORNER, Raster } from './raster.mjs';

/** The kind of surface of a shadow. Kind 0 shows its colour as it is; the others are the section's own. */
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
   * The light of one point of a surface, written into `out` from `at`. A section paints its own kinds and leaves the rest
   * to this. `r`, `g`, `b` is the colour in its light, `far` how far away it is.
   */
  shade(out, at, kind, u, v, r, g, b, glow) {
    if (kind === SHADE) {
      const k = 1 - glow;
      out[at] *= k; out[at + 1] *= k; out[at + 2] *= k;
    } else { out[at] = r; out[at + 1] = g; out[at + 2] = b; }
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
