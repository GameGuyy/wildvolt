// Puts props beside the road and draws the ones in sight.

import { FRAME, changing, clamp, inSight, makeMesh, random, send, soft, startPrograms } from './gl.js';
import { SHAPE_PARTS } from './shape.js';
import { PAIR, PROPS } from './props.js';
import { LAMP_GAP } from './sky.js';

const PROP_VERTEX = `${FRAME}
const float PAIR = ${PAIR};
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aLook;
layout(location=3) in vec2 aUv;
layout(location=4) in vec4 aPos; // place, heading
layout(location=5) in vec4 aSize; // three sizes, slope ahead
layout(location=6) in vec4 aTint; // colour, a number of its own
out mediump vec3 vColour;
out mediump vec4 vGlow, vHaze;
out vec3 vUv;
void main() {
  int code = int(aLook.a * 255. + .5);
  int layer = code >> 3;
  int shine = code & 3;
  float moves = floor((aUv.x + 50.) / 100.);
  vec2 uv = vec2(aUv.x - moves * 100., aUv.y);
  if (layer == 1 || layer == 2) uv *= vec2(max(1., aSize.x), max(1., aSize.y)) / 28. + step(aSize.y, 1.5) * .9643;
  if (moves > 2.5) uv.y -= uEye.w * 1.6;
  uv += layer == 1 || layer == 2 ? floor(aTint.w * 8.) / 8. : 0.;
  vUv = vec3(uv, float(layer));

  vec3 p = aAt * aSize.xyz;
  if (moves > .5 && moves < 2.5) p.xz += vec2(sin(uEye.w * 1.7 + aTint.w * 40. + p.y * .35), cos(uEye.w * 1.3 + aTint.w * 60.)) * p.y * .012 * moves * moves;
  float c = cos(aPos.w), s = sin(aPos.w);
  float cs = cos(aSize.w), sn = sin(aSize.w);
  vec3 right = vec3(c, 0., s);
  vec3 ahead = vec3(s * cs, sn, -c * cs);
  vec3 up = vec3(-s * sn, cs, c * sn);
  vec3 n = normalize(right * aNormal.x + up * aNormal.y + ahead * aNormal.z);
  vec3 own = aLook.rgb * aLook.rgb * ((code & 4) != 0 ? aTint.rgb : vec3(1.));
  if (layer == 3) { // people: they sit, and a wave of raised arms runs along the stand when a car is near
    float near = step(64., aTint.w);
    float cheer = floor(aTint.w) / 64. - near;
    float self = fract(aLook.r * 61. + aLook.g * 37. + fract(aTint.w) * 3.);
    // Each pair turns to the eye; the far rows are one sheet and cannot.
    float edge = fract(uv.x * 8.) < .5 ? 1. : -1.;
    float wave = sin(uEye.w * 4. - (p.z - edge * PAIR) * near * .359 + self);
    p.y += cheer * (max(wave, 0.) * .28 + sin(uEye.w * (7. + self * 3.)) * .04);
    p.z += sin(uEye.w * (1.2 + self) + self * 40.) * .06 * fract(uv.y * 4.); // they lean from side to side
    uv.y += step(.45, cheer * (.65 + .5 * wave)) * .5;
    vec2 to = vec2(dot(uEye.xyz - aPos.xyz, right), dot(uEye.xyz - aPos.xyz, ahead)) - vec2(p.x, p.z - edge * PAIR);
    to = normalize(vec2(min(to.x, -.45 * abs(to.y)), to.y));
    p.xz += (vec2(to.y, -to.x) - vec2(0., 1.)) * edge * PAIR * near;
    vUv = vec3(uv, 3.);
    n = normalize(up * .86 - right * .5); // as their seats
    own = vec3(1.);
  }
  vec3 world = aPos.xyz + right * p.x + up * p.y + ahead * p.z;
  if (moves > .5 && moves < 2.5) n = normalize(n + vec3(0., .55, 0.));

  vec3 lit = mix(uGnd.rgb, uAmb.rgb, n.y * .5 + .5) + uSunCol.rgb * max(dot(n, uSun.xyz), 0.);
  // Darker near the ground, warmer near the lamps.
  lit *= mix(.55, 1., smoothstep(-.4, 1.6, p.y));
  lit += vec3(1., .74, .45) * uHaze.w * .13 * exp(-max(p.y, 0.) * .22);
  own = mix(own, vec3(.86, .9, .96), uLine.a * smoothstep(.35, .8, n.y) * step(-.2, p.y) * .92);
  vColour = own * lit;
  float dark = uSunCol.a;
  vGlow = vec4(0.);
  if (shine == 1) vGlow.rgb = vec3(1., .86, .66) * dark * 1.7;
  if (shine == 2) vGlow.rgb = vec3(mix(.35, 2.1, dark));
  if (shine == 3) vGlow = vec4(own * mix(.55, 3.2, dark), 1.);
  if (layer == 3) vGlow = vec4(mix(vec3(.35), aTint.rgb * .35 + .28, dark), -.3 * smoothstep(15., 45., distance(world, uEye.xyz)));
  vHaze = hazeAt(world);
  gl_Position = uView * vec4(world, 1.);
}`;

const PROP_FRAGMENT = `${FRAME}
uniform mediump sampler2DArray uWalls;
in mediump vec3 vColour;
in mediump vec4 vGlow, vHaze;
in vec3 vUv;
out mediump vec4 outColor;
void main() {
  mediump vec4 t = texture(uWalls, vUv);
  vec3 own = mix(t.rgb * t.rgb, vec3(.04, .045, .06), max(-vGlow.a, 0.)); // a crowd grows pale with distance
  vec3 c = own * (vColour + vGlow.rgb * max(t.a, vGlow.a));
  outColor = vec4(show(mix(c, vHaze.rgb, vHaze.a)), 1.);
}`;

export const startPropPrograms = (gl) => startPrograms(gl, { prop: [PROP_VERTEX, PROP_FRAGMENT] });

export const PLACE_FLOATS = 12; // numbers for each prop, as the shader reads them
export const PLACE_PARTS = [[4, 4, 'f'], [5, 4, 'f'], [6, 4, 'f']];
const GROUP = 40; // metres of road whose props are tested together
const MOST = 340; // of one kind on the screen

// ---- Where everything stands ----

const vary = (c, rnd, k) => { const v = 1 - k + rnd() * 2 * k; return c.map((x) => x * v); };
const pick = (list, rnd) => list[Math.floor(rnd() * list.length)];

/**
 * Lists the props of a track: { palm: Float32Array, ... , groups }.
 * `land` gives the height of the ground and how far the nearest road is.
 */
export function placeProps(track, look, air, land, seed) {
  const rnd = random(seed);
  const lists = Object.fromEntries(Object.keys(PROPS).map((name) => [name, []]));
  const glow = air.glow;
  const green = {
    palms: [[0.10, 0.22, 0.05], [0.16, 0.27, 0.06], [0.08, 0.19, 0.06]],
    pines: [[0.035, 0.10, 0.055], [0.05, 0.13, 0.06], [0.03, 0.085, 0.05]],
    trees: [[0.12, 0.22, 0.05], [0.20, 0.25, 0.06], [0.28, 0.20, 0.05]],
  };
  const stone = air.ground.map((v) => v * 0.62 + 0.035);
  const paints = [[0.62, 0.12, 0.07], [0.08, 0.24, 0.42], [0.75, 0.42, 0.06], [0.10, 0.34, 0.24], [0.55, 0.55, 0.52]];

  // A place beside the road: metres on, metres out from its edge, on one side.
  const beside = (road, s, side, out) => {
    const i = Math.min(road.count - 1, Math.max(0, Math.round(s / road.step))) % road.count;
    const x = side * (road.width[i] / 2 + out);
    return {
      i, s,
      x: road.pos[i * 3] + road.right[i * 3] * x,
      y: road.pos[i * 3 + 1] + road.right[i * 3 + 1] * x,
      z: road.pos[i * 3 + 2] + road.right[i * 3 + 2] * x,
      heading: Math.atan2(road.forward[i * 3], -road.forward[i * 3 + 2]),
      slope: Math.asin(clamp(road.forward[i * 3 + 1], -1, 1)),
      width: road.width[i],
    };
  };
  const add = (name, at, { size = [1, 1, 1], turn = 0, tint = [1, 1, 1], y = at.y, slope = 0 } = {}) => {
    lists[name].push([at.s, at.x, y, at.z, at.heading + turn, size[0], size[1], size[2], slope, tint[0], tint[1], tint[2], rnd()]);
  };
  // On open ground, if no road is in the way.
  const stands = (name, at, needs, options) => {
    if (land.roadAt(at.x, at.z) < needs) return false;
    const y = land.heightAt(at.x, at.z);
    if (land.water !== null && y < land.water + 0.4) return false;
    add(name, at, { ...options, y: y - (options.sink ?? 0) });
    return true;
  };
  const scatter = (road, from, to, sides, every, [near, far], put) => {
    for (const side of sides) {
      for (let s = from + rnd() * every; s < to; s += every * (0.6 + rnd() * 0.8)) put(beside(road, s, side, near + rnd() ** 1.5 * (far - near)), side);
    }
  };
  const even = (from, to, every, put) => {
    const n = Math.max(1, Math.round((to - from) / every));
    for (let k = 0; k < n; k++) put(from + ((k + 0.5) * (to - from)) / n);
  };

  const FURNISH = {
    palms(road, from, to, sides) {
      scatter(road, from, to, sides, 13, [4, 8], (at) => { const k = 0.85 + rnd() * 0.5; stands('palm', at, 3.5, { size: [k, k, k], turn: rnd() * 7, tint: vary(pick(green.palms, rnd), rnd, 0.2) }); });
      scatter(road, from, to, sides, 9, [10, 48], (at) => { const k = 0.8 + rnd() * 0.7; stands('palm', at, 8, { size: [k, k, k], turn: rnd() * 7, tint: vary(pick(green.palms, rnd), rnd, 0.2) }); });
    },
    pines(road, from, to, sides) {
      scatter(road, from, to, sides, 8, [4, 11], (at) => { const k = 0.8 + rnd() * 0.6; stands('pine', at, 3.5, { size: [k, k * (0.9 + rnd() * 0.4), k], turn: rnd() * 7, tint: vary(pick(green.pines, rnd), rnd, 0.25) }); });
      scatter(road, from, to, sides, 4, [12, 80], (at) => { const k = 0.9 + rnd(); stands('pine', at, 10, { size: [k, k * (0.9 + rnd() * 0.4), k], turn: rnd() * 7, tint: vary(pick(green.pines, rnd), rnd, 0.25) }); });
    },
    fields(road, from, to, sides) {
      scatter(road, from, to, sides, 24, [6, 40], (at) => stands('bale', at, 4, { turn: rnd() * 7, size: [1, 1, 1] }));
      scatter(road, from, to, sides, 26, [9, 70], (at) => { const k = 0.9 + rnd() * 0.9; stands('tree', at, 7, { size: [k, k, k], turn: rnd() * 7, tint: vary(pick(green.trees, rnd), rnd, 0.2) }); });
      scatter(road, from, to, sides, 130, [24, 46], (at) => stands('barn', at, 18, { turn: rnd() * 0.6 - 0.3 + (rnd() < 0.5 ? 1.57 : 0), tint: pick([[0.36, 0.06, 0.04], [0.5, 0.46, 0.4]], rnd), sink: 0.6 }));
    },
    rocks(road, from, to, sides) {
      scatter(road, from, to, sides, 11, [3, 26], (at) => { const k = 0.5 + rnd() ** 2 * 2.2; stands('rock', at, 3 + k * 1.6, { size: [k, k * (0.7 + rnd() * 0.6), k], turn: rnd() * 7, tint: vary(stone, rnd, 0.18), sink: 0.3 }); });
      scatter(road, from, to, sides, 46, [22, 120], (at) => { const k = 1.1 + rnd() * 2.4; stands('spire', at, 12 + k * 3, { size: [k * (0.8 + rnd() * 0.8), k, k], turn: rnd() * 7, tint: vary(stone, rnd, 0.15), sink: 1 }); });
    },
    towers(road, from, to, sides) {
      const tower = (at, wide, high, needs) => stands(rnd() < 0.55 ? 'office' : 'glass', at, needs, {
        size: [wide * (0.8 + rnd() * 0.5), high, wide * (0.8 + rnd() * 0.5)], tint: vary(pick([[0.72, 0.68, 0.62], [0.5, 0.52, 0.58], [0.62, 0.46, 0.38], [0.8, 0.82, 0.85]], rnd), rnd, 0.15), sink: 1.5,
      });
      scatter(road, from, to, sides, 30, [17, 22], (at) => tower(at, 20, 18 + rnd() ** 2 * 60, 16));
      scatter(road, from, to, sides, 40, [48, 110], (at) => tower(at, 30, 40 + rnd() ** 2 * 100, 30));
    },
    neon(road, from, to, sides) {
      scatter(road, from, to, sides, 19, [8.5, 10], (at, side) => stands('neonHouse', at, 8, { size: [1, 0.8 + rnd() * 0.65, 1], turn: side > 0 ? 0 : Math.PI, tint: vary([0.4, 0.4, 0.5], rnd, 0.4), sink: 0.5 }));
      FURNISH.towers(road, from, to, sides);
    },
    cranes(road, from, to, sides) {
      scatter(road, from, to, sides, 105, [24, 30], (at, side) => stands('crane', at, 16, { turn: side > 0 ? 0 : Math.PI, tint: vary(pick(paints, rnd), rnd, 0.1), sink: 0.3 }));
      for (const side of sides) {
        for (let s = from + 6; s < to - 6; s += rnd() < 0.2 ? 18 : 7.2) {
          const row = beside(road, s, side, 6.5);
          const high = 1 + Math.floor(rnd() * 3);
          if (land.roadAt(row.x, row.z) < 5) continue;
          const y = land.heightAt(row.x, row.z) - 0.2;
          for (let k = 0; k < high; k++) add('container', row, { y: y + k * 2.6, tint: vary(pick(paints, rnd), rnd, 0.2), turn: (rnd() - 0.5) * 0.08 });
          if (rnd() < 0.5) { const back = beside(road, s, side, 11); stands('container', back, 9, { tint: vary(pick(paints, rnd), rnd, 0.2), turn: 1.57, sink: 0.2 }); }
        }
      }
    },
    stands(road, from, to, sides) {
      for (const side of sides) {
        even(from + 4, to - 4, 17.5, (s) => {
          const at = beside(road, s, side, 6.6);
          const bend = track.curve ? Math.abs(road.curve[at.i]) : 0;
          if (bend < 0.004) stands('stand', at, 5, { turn: side > 0 ? 0 : Math.PI, tint: glow.map((v) => v * 0.7 + 0.03), sink: 0.2 });
        });
      }
    },
    arches(road, from, to) {
      even(from, to, 34, (s) => over('arch', road, { s }, vary(glow, rnd, 0.15)));
    },
    tunnel(road, from, to) {
      even(from, to, 4, (s) => over('tunnel', road, { s }, stone));
    },
    bridge(road, from, to) {
      even(from, to, 52, (s) => over('pylon', road, { s }, vary([0.5, 0.16, 0.08], rnd, 0.05)));
    },
    none(road, from, to, sides) {
      scatter(road, from, to, sides, 40, [8, 60], (at) => { const k = 0.9 + rnd() * 0.8; stands(air.snow ? 'pine' : 'tree', at, 7, { size: [k, k, k], turn: rnd() * 7, tint: vary(pick(air.snow ? green.pines : green.trees, rnd), rnd, 0.2) }); });
    },
  };
  // Stretched over the road, and following its slope.
  const over = (name, road, at, tint) => {
    const middle = beside(road, at.s, 0, 0);
    if (road !== track && land.overlap(road, middle.i)) return;
    add(name, middle, { size: [middle.width / 2 + 0.5, 1, 1], tint, slope: middle.slope });
  };

  // Stretches that name nothing still get a few trees.
  const stretch = (road) => {
    const sorted = [...road.scenery].sort((a, b) => a.from - b.from);
    let done = 0;
    for (const { from, to, kind, side } of sorted) {
      if (from > done + 5) FURNISH.none(road, done, from, [-1, 1]);
      FURNISH[kind]?.(road, from, to, side === 'left' ? [-1] : side === 'right' ? [1] : [-1, 1]);
      done = Math.max(done, to);
    }
    if (done < road.length - 5) FURNISH.none(road, done, road.length, [-1, 1]);
  };
  stretch(track);
  const inTunnel = (s) => track.scenery.some((r) => r.kind === 'tunnel' && s > r.from - 6 && s < r.to + 6);
  for (const { path, from } of track.forks) {
    const before = Object.fromEntries(Object.entries(lists).map(([name, list]) => [name, list.length]));
    for (const { from: a, to: b, kind } of path.scenery) if (['arches', 'tunnel', 'bridge'].includes(kind)) FURNISH[kind](path, a, b, [-1, 1]);
    for (const [name, list] of Object.entries(lists)) for (let k = before[name]; k < list.length; k++) list[k][0] += from;
  }

  // Lamps in step with the pools of light on the road.
  if (air.lamps > 0) {
    const gap = track.length / Math.round(track.length / LAMP_GAP);
    for (let k = 0; k * gap < track.length; k++) {
      if (inTunnel(k * gap)) continue;
      const side = k % 2 ? 1 : -1;
      const at = beside(track, k * gap, side, 1.5);
      if (land.roadAt(at.x, at.z) > 1) add('lamp', at, { turn: side > 0 ? 0 : Math.PI });
    }
  }
  // Small things close to the road make speed felt.
  const plant = air.snow ? [0.5, 0.56, 0.62] : air.ground.map((v, i) => v * [1.3, 1.45, 1.1][i] + 0.01);
  const paved = land.city;
  scatter(track, 0, track.length, [-1, 1], paved ? 16 : 6, [2, 9], (at) => {
    if (paved) return;
    const k = 0.6 + rnd() * 0.8;
    stands('tuft', at, 1.6, { size: [k, k, k], turn: rnd() * 7, tint: vary(plant, rnd, 0.3) });
  });
  for (const side of [-1, 1]) {
    for (let s = 6; s < track.length; s += 12) {
      const at = beside(track, s, side, 0.65);
      const wall = side > 0 ? track.wallRight : track.wallLeft;
      if (wall[at.i] < at.width / 2 + 0.05) add('post', at, { y: at.y + 0.78, tint: side > 0 ? [1, 0.16, 0.06] : glow });
    }
  }
  // Signs before the bends, on the outside.
  for (let i = 30; i < track.count - 10; i += 12) {
    const bend = track.curve[(i + 20) % track.count];
    if (Math.abs(bend) < 0.006 || Math.abs(track.curve[i]) > 0.004) continue;
    const at = beside(track, i * track.step, bend > 0 ? -1 : 1, 6.5);
    if (!inTunnel(at.s)) stands(rnd() < 0.5 ? 'board' : 'otherBoard', at, 5, { turn: bend > 0 ? -0.18 : 0.18 });
    i += 40;
  }
  // Legs under roads that stand high above the ground.
  for (const road of [track, ...track.forks.map((f) => f.path)]) {
    for (let i = 6; i < road.count; i += 12) {
      const at = beside(road, i * road.step, 0, 0);
      const drop = at.y - land.heightAt(at.x, at.z);
      if (drop > 5) add('pier', at, { y: at.y - 0.8, size: [at.width * 0.7, drop + 4, 1.8] });
    }
  }
  over('gate', track, { s: 0.01 }, glow);
  if (!track.loop) over('gate', track, { s: track.finish }, glow);

  const groups = Math.ceil(track.length / GROUP);
  const packed = {};
  for (const [name, list] of Object.entries(lists)) {
    if (!list.length) continue;
    const group = (item) => clamp(Math.floor(item[0] / GROUP), 0, groups - 1);
    list.sort((a, b) => group(a) - group(b));
    const starts = new Uint16Array(groups + 1);
    for (const item of list) starts[group(item) + 1]++;
    for (let i = 0; i < groups; i++) starts[i + 1] += starts[i];
    packed[name] = { starts, places: new Float32Array(list.flatMap((item) => item.slice(1))) };
  }
  // A ball round each stretch of road, wide enough for what stands beside it.
  const balls = new Float32Array(groups * 4);
  for (let i = 0; i < groups; i++) {
    const at = beside(track, Math.min(track.length, (i + 0.5) * GROUP), 0, 0);
    balls.set([at.x, at.y, at.z, 0], i * 4);
  }
  return { packed, groups, balls };
}

// ---- Drawing ----

/** Meshes for the kinds that a track uses; kept in `kept` between tracks. */
export function propMeshes(gl, kept, names) {
  for (const name of names) {
    if (kept[name]) continue;
    const [near, far, crease, change, end] = PROPS[name];
    const levels = near === far ? [near] : [near, far];
    kept[name] = {
      change, end,
      levels: levels.map((make) => {
        const moving = changing(gl, MOST * PLACE_FLOATS);
        return { ...moving, count: 0, mesh: makeMesh(gl, make().finish(crease), SHAPE_PARTS, { buffer: moving.buffer, parts: PLACE_PARTS }) };
      }),
    };
  }
  return kept;
}

/** How loudly people at a place cheer, from 0 to 1: louder the nearer the nearest car is. */
function cheerAt(x, y, z, cars) {
  let nearest = 1e9;
  for (let i = 0; i < cars.length; i++) {
    const { pos } = cars[i];
    nearest = Math.min(nearest, (pos[0] - x) ** 2 + (pos[1] - y) ** 2 + (pos[2] - z) ** 2);
  }
  return clamp(1.25 - Math.sqrt(nearest) / 56, 0.12, 0.98);
}

/** `reach` shortens how far props are drawn, from 1 down. People cheer when one of `cars` is near. */
export function drawProps(gl, program, kept, placed, view, eye, reach, cars, stats) {
  gl.useProgram(program);
  const { packed, groups, balls } = placed;
  for (const name in packed) {
    const kind = kept[name];
    const { starts, places } = packed[name];
    const end = kind.end * reach;
    const change = kind.change * Math.max(0.5, reach);
    for (const level of kind.levels) level.count = 0;
    for (let g = 0; g < groups; g++) {
      if (starts[g] === starts[g + 1]) continue;
      const dx = balls[g * 4] - eye[0];
      const dz = balls[g * 4 + 2] - eye[2];
      const far = Math.sqrt(dx * dx + dz * dz);
      if (far > end + 100 || !inSight(view, balls, g * 4, 10, kind.end > 700 ? 130 : 95)) continue;
      for (let k = starts[g]; k < starts[g + 1]; k++) {
        const from = k * PLACE_FLOATS;
        const x = places[from] - eye[0];
        const z = places[from + 2] - eye[2];
        const away = Math.sqrt(x * x + z * z);
        if (away > end) continue;
        const level = kind.levels[away > change ? kind.levels.length - 1 : 0];
        if (level.count >= MOST) continue;
        const to = level.count++ * PLACE_FLOATS;
        const { data } = level;
        for (let i = 0; i < PLACE_FLOATS; i++) data[to + i] = places[from + i];
        data[to + 5] *= soft(end, end * 0.86, away); // grows out of the haze
        // One number for three things: its own, how loud it is, and whether its people turn to the eye.
        if (name === 'stand') data[to + 11] += Math.floor(cheerAt(data[to], data[to + 1], data[to + 2], cars) * 64) + (away > change ? 0 : 64);
      }
    }
    for (const level of kind.levels) {
      if (!level.count) continue;
      send(gl, level, level.count * PLACE_FLOATS);
      gl.bindVertexArray(level.mesh.vao);
      gl.drawElementsInstanced(gl.TRIANGLES, level.mesh.count, level.mesh.type, 0, level.count);
      stats.calls++;
      stats.triangles += (level.mesh.count / 3) * level.count;
    }
  }
}

