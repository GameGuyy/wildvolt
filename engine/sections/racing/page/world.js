// The road, its walls, the ground and the water: made for one track, drawn in
// a few long runs.

import { FRAME, inSight, makeMesh, startPrograms } from '../../../core/page/gl.js';
import { SHAPE_PARTS, Shape } from '../../../core/page/shape.js';
import { RUNS, skin } from '../../../core/page/lit.js';
import { LAYER } from './art.js';
import { LAMP_GAP, LAMPS } from './air.js';
import { BOOST_LENGTH, BOOST_WIDTH, frameAt, newFrame, rampHeight } from '../rules/track.mjs';

const MIRROR_UP = `
uniform mediump sampler2D uReflect;
vec3 mirrorUp(vec3 r, float blur) {
  vec2 at = r.xz / (1. + max(r.y, 0.));
  vec3 c = textureLod(uReflect, at * .497 / max(1., length(at)) + .5, blur).rgb;
  return c * c * 2.;
}`;

const ROAD_VERTEX = `${FRAME}
layout(location=0) in vec3 aAt;
layout(location=1) in vec3 aRoad; // metres to the right, metres along, half the width
layout(location=2) in vec4 aUp;
out vec3 vRoad, vWorld;
out mediump vec4 vHaze;
out mediump vec3 vLight, vUp;
void main() {
  vRoad = aRoad;
  vWorld = aAt;
  vUp = aUp.xyz;
  vHaze = hazeAt(aAt);
  vLight = uAmb.rgb + uSunCol.rgb * max(dot(aUp.xyz, uSun.xyz), 0.);
  gl_Position = uView * vec4(aAt, 1.);
}`;

const ROAD_FRAGMENT = `${FRAME}${LAMPS}${MIRROR_UP}
uniform mediump sampler2D uOwnArt;
uniform mediump vec3 uRoad;
in vec3 vRoad, vWorld;
in mediump vec4 vHaze;
in mediump vec3 vLight, vUp;
out mediump vec4 outColor;
void main() {
  mediump vec4 t = texture(uOwnArt, vec2(vRoad.x / vRoad.z * .5 + .5, vRoad.y / 24.));
  vec3 v = uEye.xyz - vWorld;
  float far = length(v);
  v /= far;
  // Close to the car the stones smear into lines as speed grows.
  float tone = mix(t.r, t.a, uAmb.w * smoothstep(75., 12., far)) * 1.25;
  vec3 light = vLight;
  float across = vRoad.x / vRoad.z;
  light += vec3(1., .78, .50) * lampAt(vRoad.y) * (1.05 - across * across * .55);
  // The bright band on the wall shines on the road beside it.
  float beside = across * across;
  light += uGlow.rgb * (beside * beside * beside * 1.5 + .10) * uSunCol.a;
  vec3 c = uRoad * tone * tone * light;
  c = mix(c, uLine.rgb * (light * .85 + uSunCol.a * .22), t.g);
  float wet = uSun.w * mix(.35, 1., t.b);
  if (wet > .01) {
    vec3 r = reflect(-v, normalize(vUp + vec3(t.r - .55, 0., t.a - .55) * .10));
    float edge = 1. - max(dot(v, vUp), 0.);
    edge *= edge;
    c *= 1. - .45 * wet;
    c += min(mirrorUp(r, 2.), vec3(.62, .58, .54)) * (edge * edge * .85 + .03 + .05 * uSunCol.a) * wet;
  }
  float snow = uLine.a * smoothstep(.62, 1.05, abs(across) + (t.b - .5) * .35 + (t.r - .55) * .3);
  c = mix(c, vec3(.80, .85, .92) * light, snow * .85);
  outColor = vec4(show(mix(c, vHaze.rgb, vHaze.a)), 1.);
}`;

const GROUND_VERTEX = `${FRAME}
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
out vec3 vWorld;
out mediump vec4 vHaze;
out mediump vec4 vLight; // and how near the road is
void main() {
  vWorld = aAt;
  vHaze = hazeAt(aAt);
  vec3 n = normalize(aNormal.xyz);
  vLight = vec4(mix(uGnd.rgb, uAmb.rgb, n.y * .5 + .5) + uSunCol.rgb * max(dot(n, uSun.xyz), 0.), aNormal.w);
  gl_Position = uView * vec4(aAt, 1.);
}`;

const GROUND_FRAGMENT = `${FRAME}
uniform mediump sampler2D uGroundArt;
uniform vec4 uGround; // colour, whether it is paved
uniform float uShore; // height of the water, or far below
in vec3 vWorld;
in mediump vec4 vHaze, vLight;
out mediump vec4 outColor;
void main() {
  mediump vec4 fine = texture(uGroundArt, vWorld.xz * .085);
  mediump vec4 wide = texture(uGroundArt, vWorld.xz * .0065);
  vec3 base = uGround.rgb * vec3(.84, .77, .84);
  vec3 c = base * mix(.62, 1.3, wide.a);
  c = mix(c, base * vec3(.62, .74, .50) + vec3(.006), wide.g * .65 * (1. - uGround.a));
  c *= .62 + fine.r * .76;
  c = mix(c, c * vec3(.38, .46, .34), fine.b * fine.g * (1. - uGround.a));
  c = mix(c, base * vec3(1.25, 1.12, 1.) * (.75 + fine.r * .4), vLight.a * .45);
  if (uGround.a > .5) { // paving in large squares
    vec2 q = abs(fract(vWorld.xz / 9.) - .5);
    c *= 1. - .35 * smoothstep(.485, .495, max(q.x, q.y)) * (1. - vHaze.a);
  }
  float sand = smoothstep(3.4, 1.2, vWorld.y - uShore + fine.g);
  c = mix(c, vec3(.50, .37, .21) * (.7 + fine.r * .5) * mix(.45, 1., smoothstep(-.1, .7, vWorld.y - uShore)), sand);
  c = mix(c, vec3(.80, .85, .93) * (.88 + fine.r * .16), uLine.a * (.72 + .28 * wide.g));
  c *= vLight.rgb;
  outColor = vec4(show(mix(c, vHaze.rgb, vHaze.a)), 1.);
}`;

const WATER_VERTEX = `${FRAME}
layout(location=0) in vec3 aAt;
out vec3 vWorld;
void main() { vWorld = aAt; gl_Position = uView * vec4(aAt, 1.); }`;

const WATER_FRAGMENT = `${FRAME}${MIRROR_UP}
uniform mediump sampler2D uGroundArt;
in vec3 vWorld;
out mediump vec4 outColor;
void main() {
  vec3 v = uEye.xyz - vWorld;
  float far = length(v);
  v /= far;
  vec2 a = texture(uGroundArt, vWorld.xz * .011 + uEye.w * vec2(.006, .004)).ag;
  vec2 b = texture(uGroundArt, vWorld.zx * .031 - uEye.w * vec2(.009, .005)).ga;
  vec3 n = normalize(vec3((a + b - 1.) * .16 * vec2(1., 1.), 1.).xzy);
  vec3 r = reflect(-v, n);
  r.y = abs(r.y);
  float edge = 1. - max(dot(v, n), 0.);
  edge *= edge;
  vec3 c = mix(uSky.rgb * .16 + vec3(.0, .012, .016), mirrorUp(r, 1.) * .85, .08 + .80 * edge * edge);
  float glint = max(dot(r, uSun.xyz), 0.);
  glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  c += uSunCol.rgb * (glint * glint * glint * glint * 1.6 + glint * .12);
  vec4 haze = hazeAt(vWorld);
  outColor = vec4(show(mix(c, haze.rgb, haze.a)), 1.);
}`;

export const startWorldPrograms = (gl) => startPrograms(gl, {
  road: [ROAD_VERTEX, ROAD_FRAGMENT], ground: [GROUND_VERTEX, GROUND_FRAGMENT], water: [WATER_VERTEX, WATER_FRAGMENT],
});

const ROAD_PARTS = [[0, 3, 'f'], [1, 3, 'f'], [2, 4, 'b']];
const CHUNK = 16; // samples drawn or skipped together
const SKIP = 4; // samples to a step in the distance

/** Indices for a sheet of `count` rows by chunk, first close and then coarse. */
function sheetIndices(count, wide, quads) {
  const chunks = Math.ceil((count - 1) / CHUNK);
  const starts = [new Uint32Array(chunks + 1), new Uint32Array(chunks + 1)];
  const indices = [];
  [1, SKIP].forEach((step, level) => {
    for (let c = 0; c < chunks; c++) {
      starts[level][c] = indices.length;
      const end = Math.min(count - 1, (c + 1) * CHUNK);
      for (let i = c * CHUNK; i < end; i += step) {
        const next = Math.min(end, i + step);
        for (const j of quads) {
          const [a, b] = [i * wide + j, next * wide + j];
          indices.push(a, a + 1, b, b, a + 1, b + 1);
        }
      }
    }
    starts[level][chunks] = indices.length;
  });
  return { indices: new Uint32Array(indices), starts, chunks };
}

/** Everything that is fixed for a road: surface, walls, and a ball round each chunk. */
function buildRoad(track, land, alone) {
  const rows = track.count + (track.loop ? 1 : 0); // a loop ends on its first point again
  const tile = track.length / (Math.max(1, Math.round(track.length / 24)) * 24);
  const surface = new ArrayBuffer(rows * 3 * 28);
  const sf = new Float32Array(surface);
  const sb = new Int8Array(surface);
  const wide = 20;
  const sides = new ArrayBuffer(rows * wide * 28);
  const wf = new Float32Array(sides);
  const wb = new Int8Array(sides);
  const wu = new Uint8Array(sides);
  const P = (i, x, y) => [0, 1, 2].map((a) => track.pos[i * 3 + a] + track.right[i * 3 + a] * x + track.up[i * 3 + a] * y);
  const looks = {
    kerb: skin([1, 1, 1], { layer: LAYER.barrier }), wall: skin([1, 1, 1], { layer: LAYER.barrier, shine: 'windows' }),
    turn: skin([1, 1, 1], { layer: LAYER.arrows, shine: 'sign' }), top: skin([0.72, 0.72, 0.7]),
    bank: skin([1, 1, 1], { tint: true }), deck: skin([0.5, 0.5, 0.53]),
  };
  const byteLooks = Object.fromEntries(Object.entries(looks).map(([k, l]) => [k, l.slice(0, 4).map((v) => Math.round(v * 255))]));
  const bridge = (s) => track.scenery.some((r) => r.kind === 'bridge' && s > r.from && s < r.to);
  for (let row = 0; row < rows; row++) {
    const i = row % track.count;
    const s = row * track.step;
    const half = track.width[i] / 2;
    const up = [track.up[i * 3], track.up[i * 3 + 1], track.up[i * 3 + 2]];
    const right = [track.right[i * 3], track.right[i * 3 + 1], track.right[i * 3 + 2]];
    [-1, 0, 1].forEach((side, k) => {
      const n = (row * 3 + k) * 7;
      sf.set(P(i, side * half, alone ? 0 : -0.03), n);
      sf.set([side * half, s / tile, half], n + 3);
      sb.set(up.map((v) => v * 127), n * 4 + 24);
    });
    const bend = track.curve[i];
    const high = track.pos[i * 3 + 1] - land.heightAt(track.pos[i * 3], track.pos[i * 3 + 2]) > 5 || bridge(s);
    for (const side of [-1, 1]) {
      const walled = (side > 0 ? track.wallRight : track.wallLeft)[i] < half + 0.05;
      const tall = walled ? 0.95 : 0.02;
      const edge = P(i, side * (half + 0.95), -0.25);
      let toe;
      if (high) toe = P(i, side * (half + 0.95), -1.7);
      else {
        const drop = Math.max(0, edge[1] - land.heightAt(edge[0], edge[2]));
        toe = P(i, side * (half + 1.4 + Math.min(9, drop * 1.5)), 0);
        toe[1] = Math.min(edge[1] - 0.05, land.heightAt(toe[0], toe[2]) - 0.25);
      }
      const outerTurn = Math.abs(bend) > 0.0065 && bend * side < 0 && walled;
      const along = s / 16;
      const flat = right.map((v) => v * side);
      const inward = flat.map((v) => -v);
      const u = outerTurn ? (v) => [v, (s * side * -1) / 2.2] : (v) => [along * -side, v];
      const face = outerTurn ? byteLooks.turn : byteLooks.wall;
      const strips = [
        [P(i, side * half, 0.0), up, byteLooks.kerb, [along * 2, 0.98]], [P(i, side * (half + 0.55), 0.03), up, byteLooks.kerb, [along * 2, 0.83]],
        [P(i, side * (half + 0.55), 0.0), inward, face, u(outerTurn ? 0.0 : 0.02)], [P(i, side * (half + 0.5), tall), inward, face, u(outerTurn ? 1 : 0.8)],
        [P(i, side * (half + 0.5), tall), up, byteLooks.top, [0, along]], [P(i, side * (half + 0.88), tall), up, byteLooks.top, [0.1, along]],
        [P(i, side * (half + 0.88), tall), flat, byteLooks.deck, [0, along]], [edge, flat, byteLooks.deck, [0.1, along]],
        [edge, high ? flat : [up[0] + flat[0] * 0.5, 0.86, up[2] + flat[2] * 0.5], high ? byteLooks.deck : byteLooks.bank, [0, along]], [toe, high ? flat : [flat[0] * 0.5, 0.86, flat[2] * 0.5], high ? byteLooks.deck : byteLooks.bank, [0.4, along]],
      ];
      // Points go from left to right, so the left side is turned round.
      if (side < 0) strips.reverse();
      strips.forEach(([p, normal, look, uv], k) => {
        const n = (row * wide + (side < 0 ? 0 : 10) + k) * 7;
        // Turned to the way props are stored: z ahead.
        wf.set([p[0], p[1], -p[2]], n);
        wb.set([normal[0] * 127, normal[1] * 127, -normal[2] * 127, 0], n * 4 + 12);
        wu.set(look, n * 4 + 16);
        wf.set(uv, n + 5);
      });
    }
  }
  const road = sheetIndices(rows, 3, [0, 1]);
  const wall = sheetIndices(rows, wide, [0, 2, 4, 6, 8, 10, 12, 14, 16, 18]);
  const balls = new Float32Array(road.chunks * 4);
  for (let c = 0; c < road.chunks; c++) {
    const [a, b] = [c * CHUNK, Math.min(rows - 1, (c + 1) * CHUNK)];
    const m = Math.floor((a + b) / 2) % track.count;
    balls.set([track.pos[m * 3], track.pos[m * 3 + 1], track.pos[m * 3 + 2], ((b - a) * track.step) / 2 + track.width[m]], c * 4);
  }
  return {
    tile, balls, chunks: road.chunks, roadStarts: road.starts, wallStarts: wall.starts,
    surface: { vertices: new Uint8Array(surface), indices: road.indices },
    walls: { vertices: new Uint8Array(sides), indices: wall.indices },
  };
}

/** Ramps and boost pads, which lie on the road. */
function buildExtras(track) {
  const shape = new Shape();
  const at = newFrame();
  const arrows = { layer: LAYER.arrows, shine: 'sign' };
  const [slope, pad] = [skin([1, 1, 1], arrows), skin([1, 1, 1], { ...arrows, moves: RUNS })];
  const steel = skin([0.3, 0.31, 0.36], { layer: LAYER.metal });
  const edge = skin([0.95, 0.95, 0.95]);
  const point = (road, s, x, y) => {
    frameAt(road, s, x, at);
    return [at.pos[0] + at.up[0] * y, at.pos[1] + at.up[1] * y, -(at.pos[2] + at.up[2] * y)];
  };
  const pads = (road) => {
    for (const { s, x } of road.boosts) {
      const steps = 4;
      for (let i = 0; i < steps; i++) {
        const [a, b] = [i, i + 1].map((k) => s + (k / steps - 0.5) * BOOST_LENGTH);
        const [l, r] = [x - BOOST_WIDTH / 2, x + BOOST_WIDTH / 2];
        const v = (k) => (k / steps) * 2;
        shape.quad(point(road, a, l, 0.05), point(road, a, r, 0.05), point(road, b, r, 0.05), point(road, b, l, 0.05), pad, [0, v(i), 1, v(i), 1, v(i + 1), 0, v(i + 1)]);
      }
    }
  };
  pads(track);
  for (const fork of track.forks) pads(fork.path);
  for (const ramp of track.ramps) {
    const steps = 10;
    for (let i = 0; i < steps; i++) {
      const [a, b] = [i, i + 1].map((k) => ramp.from + (k / steps) * (ramp.to - ramp.from) * 0.9995);
      const [ya, yb] = [rampHeight(track, a) + 0.03, rampHeight(track, b) + 0.03];
      const half = track.width[Math.floor(a / track.step) % track.count] / 2 + 0.3;
      const lanes = 4;
      for (let k = 0; k < lanes; k++) {
        const [l, r] = [k, k + 1].map((n) => -half + (n / lanes) * half * 2);
        const v = (n) => (n / steps) * 4;
        const look = k === 0 || k === lanes - 1 ? steel : slope;
        shape.quad(point(track, a, l, ya), point(track, a, r, ya), point(track, b, r, yb), point(track, b, l, yb), look, [0, v(i), 1, v(i), 1, v(i + 1), 0, v(i + 1)]);
      }
    }
    // The drop at the end, with a bright lip.
    const s = ramp.to - 0.01;
    const top = rampHeight(track, s) + 0.03;
    const half = track.width[Math.floor(s / track.step) % track.count] / 2 + 0.3;
    shape.quad(point(track, s, half, -0.2), point(track, s, -half, -0.2), point(track, s, -half, top), point(track, s, half, top), steel, [0, 0, 6, 0, 6, 1, 0, 1]);
    shape.quad(point(track, s - 0.5, -half, top), point(track, s - 0.5, half, top), point(track, s, half, top + 0.02), point(track, s, -half, top + 0.02), edge);
  }
  return shape.marks.length ? shape.finish(0.9, 16) : null;
}

/** Builds the fixed parts of a track in steps, so that a progress bar can move. */
export function makeWorld(gl, track, land, ground) {
  const roads = [track, ...track.forks.map((f) => f.path)].map((road, i) => {
    const built = buildRoad(road, land, i === 0);
    return {
      ...built,
      surface: makeMesh(gl, built.surface, ROAD_PARTS),
      walls: makeMesh(gl, built.walls, SHAPE_PARTS),
      from: i ? track.forks[i - 1].from : 0,
    };
  });
  const extras = buildExtras(track);
  const { water } = land;
  const reach = 4000;
  const flat = [[-1, -1], [1, -1], [-1, 1], [1, 1]].flatMap(([a, b]) => [land.ox + a * reach, water ?? 0, land.oz + b * reach]);
  const parts = {
    roads, water, tile: roads[0].tile,
    lampGap: track.length / Math.round(track.length / LAMP_GAP) / roads[0].tile,
    ground: { mesh: makeMesh(gl, ground, [[0, 3, 'f'], [1, 4, 'b']]), blocks: ground.blocks },
    extras: extras && makeMesh(gl, extras, SHAPE_PARTS),
    sea: water === null ? null : makeMesh(gl, { vertices: new Float32Array(flat), indices: new Uint16Array([0, 2, 1, 1, 2, 3]) }, [[0, 3, 'f']]),
  };
  parts.free = () => {
    for (const road of roads) { road.surface.free(); road.walls.free(); }
    parts.ground.mesh.free();
    parts.extras?.free();
    parts.sea?.free();
  };
  return parts;
}

const CLOSE = 130; // metres within which every sample of the road is used

/** Draws neighbouring chunks in sight as one run. */
function drawRuns(gl, mesh, starts, road, view, eye, reach, stats) {
  gl.bindVertexArray(mesh.vao);
  let level = -1;
  let first = 0;
  const { balls, chunks } = road;
  for (let c = 0; c <= chunks; c++) {
    let now = -1;
    if (c < chunks) {
      const n = c * 4;
      const x = balls[n] - eye[0]; const y = balls[n + 1] - eye[1]; const z = balls[n + 2] - eye[2];
      const far = Math.sqrt(x * x + y * y + z * z);
      if (far < reach && inSight(view, balls, n, 0, balls[n + 3])) now = far < CLOSE ? 0 : 1;
    }
    if (now === level) continue;
    if (level >= 0) {
      const from = starts[level][first];
      const count = starts[level][c] - from;
      gl.drawElements(gl.TRIANGLES, count, mesh.type, from * 4);
      stats.calls++;
      stats.triangles += count / 3;
    }
    level = now;
    first = c;
  }
}

/** Tells the program of copies that places are already where they belong. */
function inPlace(gl, tint) {
  gl.vertexAttrib4f(4, 0, 0, 0, 0);
  gl.vertexAttrib4f(5, 1, 1, 1, 0);
  gl.vertexAttrib4f(6, tint[0], tint[1], tint[2], 0);
}

export function drawRoads(gl, programs, world, air, view, eye, reach, stats) {
  gl.useProgram(programs.road.program);
  gl.uniform3fv(programs.road.at.uRoad, air.road);
  gl.enable(gl.POLYGON_OFFSET_FILL);
  for (let i = 0; i < world.roads.length; i++) {
    const road = world.roads[i];
    gl.polygonOffset(i ? 1 : 0, i ? 2 : 0); // the main road lies on top where both meet
    drawRuns(gl, road.surface, road.roadStarts, road, view, eye, reach, stats);
  }
  gl.disable(gl.POLYGON_OFFSET_FILL);
  gl.useProgram(programs.copies.program);
  inPlace(gl, air.ground);
  for (let i = 0; i < world.roads.length; i++) drawRuns(gl, world.roads[i].walls, world.roads[i].wallStarts, world.roads[i], view, eye, reach, stats);
  if (world.extras) {
    gl.bindVertexArray(world.extras.vao);
    gl.drawElements(gl.TRIANGLES, world.extras.count, world.extras.type, 0);
    stats.calls++;
    stats.triangles += world.extras.count / 3;
  }
}

export function drawGround(gl, programs, world, air, paved, view, stats) {
  const { program, at } = programs.ground;
  gl.useProgram(program);
  gl.uniform4f(at.uGround, air.ground[0], air.ground[1], air.ground[2], paved ? 1 : 0);
  gl.uniform1f(at.uShore, world.water ?? -9999);
  gl.bindVertexArray(world.ground.mesh.vao);
  const { blocks, mesh } = world.ground;
  let from = 0;
  let count = 0;
  for (let i = 0; i <= blocks.length; i += 6) {
    const seen = i < blocks.length && inSight(view, blocks, i + 2, 0, blocks[i + 5]);
    if (seen) { if (!count) from = blocks[i]; count += blocks[i + 1]; continue; }
    if (!count) continue;
    gl.drawElements(gl.TRIANGLES, count, mesh.type, from * 2);
    stats.calls++;
    stats.triangles += count / 3;
    count = 0;
  }
  if (!world.sea) return;
  gl.useProgram(programs.water.program);
  gl.bindVertexArray(world.sea.vao);
  gl.drawElements(gl.TRIANGLES, 6, world.sea.type, 0);
  stats.calls++;
  stats.triangles += 2;
}
