// Draws people and animals (core/models) in the light of the look: the full drawing for who is near, and a plain one
// without any picture for a crowd and for slow phones. Also where they stand, and where a thing in the hand goes.

import { Builder } from '../models/build.mjs';
import { MOST_JOINTS } from '../models/rig.mjs';
import { FRAME, makeMesh, smoothing, startPrograms, useTexture } from './gl.js';
import { LEVELS } from './quality.js';

/** How a corner is laid out, for `describe`: place, normal, colour with the light that reaches it, material, joints and their weights. */
const MODEL_PARTS = [[0, 3, 'f'], [1, 4, 'b'], [2, 4, 'B'], [3, 4, 'B'], [4, 4, 'n'], [5, 4, 'B']];
const ROW = 32; // bytes for each corner
const NOISE_AT = 8; // the picture's place, behind those of PICTURE_PLACES

const VERTEX = `${FRAME}
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aColour;
layout(location=3) in vec4 aMaterial; // kind and wear, shine, metal, glow
layout(location=4) in uvec4 aJoints;
layout(location=5) in vec4 aWeights;
uniform vec4 uJoints[${MOST_JOINTS * 3}]; // each joint as three rows
uniform mat4 uPlace; // where its right, up and ahead go, and its place
void bend(out vec3 p, out vec3 n) {
  mat3x4 m = mat3x4(0.);
  for (int i = 0; i < 4; i++) {
    int j = int(aJoints[i]) * 3;
    m += aWeights[i] * mat3x4(uJoints[j], uJoints[j + 1], uJoints[j + 2]);
  }
  p = (uPlace * vec4(vec4(aAt, 1.) * m, 1.)).xyz;
  n = vec4(aNormal.xyz, 0.) * m;
  mat3 o = mat3(uPlace);
  n = normalize(o * (n / vec3(dot(o[0], o[0]), dot(o[1], o[1]), dot(o[2], o[2])))); // right for one that is squashed too
}
// kind, wear, shine, metal
vec4 stuff() {
  float packed = floor(aMaterial.x * 255. + .5);
  return vec4(mod(packed, 16.), floor(packed / 16.) / 15., aMaterial.yz);
}
`;

// The light on a point, the same for both drawings. `k` is kind, wear, shine and metal; `own` how far light wraps round it, light from behind, height over the ground.
const LIGHT = `
uniform vec4 uTint; // colour that multiplies everything, and how far everything becomes that colour
// The world that shiny things mirror: a bright sky, a paler horizon, dark ground and one soft window.
vec3 mirrored(vec3 r, float rough) {
  float blur = .06 + rough * .7;
  vec3 c = mix(uGnd.rgb * .55, uAmb.rgb * 1.15, smoothstep(-blur, blur * 1.2, r.y));
  c += uAmb.rgb * .9 * smoothstep(.5 + rough * .3, .0, abs(r.y - .12)) * (1. - rough * .6);
  float window = smoothstep(.32 - rough * .5, .5 + rough * .4, r.y) * smoothstep(.75, .35, abs(dot(r.xz, normalize(vec2(uSun.z, -uSun.x))) - .1));
  return c + uSunCol.rgb * .55 * window * (1. - rough * .7);
}
vec3 lightOn(vec3 base, vec3 n, vec3 v, float open, vec4 k, float glow, vec3 own) {
  float facing = clamp(dot(n, v), 0., 1.);
  float edge = 1. - facing;
  edge *= edge;
  float sun = dot(n, uSun.xyz);
  vec3 lit = mix(uGnd.rgb, uAmb.rgb, n.y * .5 + .5) * open + uSunCol.rgb * max((sun + own.x) / (1. + own.x), 0.) * mix(.55, 1., open);
  // Blood under the skin warms the edge of the shadow.
  if (k.x == 1.) lit += uSunCol.rgb * vec3(.2, .045, .02) * smoothstep(-.35, .15, sun) * smoothstep(.55, .05, sun) * open;
  lit += uSunCol.rgb * own.y * max(-sun, 0.) * vec3(.7, 1., .25);
  // A little light from beside the eye, so that no face is lost in the dark, and the warm light of lamps.
  lit += (uAmb.rgb * .28 * facing + vec3(1., .74, .45) * uHaze.w * .13 * exp(-max(own.z, 0.) * .22)) * open;
  vec3 c = base * lit * (1. - k.w * .82);
  vec3 r = reflect(-v, n);
  vec3 tone = mix(vec3(1.), base * 1.25, k.w);
  c += mirrored(r, 1. - k.z) * mix((.035 + .5 * edge * edge) * k.z * k.z * 1.6, .62 + .38 * edge, k.w) * tone * mix(.35, 1., open);
  c += uSunCol.rgb * pow(max(dot(r, uSun.xyz), 0.), mix(6., 190., k.z * k.z)) * (k.z * k.z * 1.5 + .02) * tone * open * step(0., sun + .2);
  // A cool rim lifts the outline off the background.
  c += uAmb.rgb * edge * edge * (k.x == 7. || k.x == 14. ? .07 : .2 + .15 * n.y) * open * (1. - k.w * .5) * mix(vec3(1.), base * 2., .5);
  if (glow > 0.) c = mix(c, base * (1.6 + 1.2 * facing) + .12 * glow * base, glow);
  return mix(c * uTint.rgb, uTint.rgb, uTint.a);
}`;

const FULL_VERTEX = `${VERTEX}
out vec3 vPlace;
out vec4 vNormal; // and the glow
out vec4 vToEye; // and the height over the ground
out mediump vec3 vOwn;
out mediump vec4 vColour, vHaze;
flat out mediump vec4 vStuff;
void main() {
  vec3 p, n;
  bend(p, n);
  vNormal = vec4(n, aMaterial.w);
  vToEye = vec4(uEye.xyz - p, p.y - uPlace[3].y);
  vPlace = aAt;
  vOwn = aNormal.xyz;
  vColour = aColour;
  vStuff = stuff();
  vHaze = hazeAt(p);
  gl_Position = uView * vec4(p, 1.);
}`;

/** `more` holds the kinds of surface of families that are not ready. */
const fullFragment = (more) => `${FRAME}${LIGHT}
uniform mediump sampler2D uNoise; // smooth height, its two slopes, fine grain
in vec3 vPlace;
in vec4 vNormal, vToEye;
in mediump vec3 vOwn;
in mediump vec4 vColour, vHaze;
flat in mediump vec4 vStuff;
out mediump vec4 outColor;
// The noise laid on the surface from the three sides at once, and for what is fine or faint, from one side aslant.
vec4 onto(vec3 p, vec3 w) { return texture(uNoise, p.zy) * w.x + texture(uNoise, p.xz) * w.y + texture(uNoise, p.xy) * w.z; }
vec4 over(vec3 p) { return texture(uNoise, vec2(p.x + p.z * .62, p.y + p.z * .47)); }
void main() {
  vec4 k = vStuff;
  int kind = int(k.x);
  float open = vColour.a;
  vec3 base = vColour.rgb * vColour.rgb;
  vec3 v = normalize(vToEye.xyz);
  vec3 n = normalize(vNormal.xyz);
  vec3 w = vOwn * vOwn;
  w *= w;
  w /= w.x + w.y + w.z + 1e-4;
  vec4 broad = over(vPlace * 1.7);
  vec2 slope = vec2(0.);
  float wrap = .12, back = 0.;
  if (kind == 2) { // cloth: soft folds and a fine weave
    slope = (onto(vPlace * 1.9, w).yz - .5) * .34;
    base *= .93 + .14 * over(vPlace * 34.).a;
    wrap = .22;
  } else if (kind == 3) { // leather
    vec4 grain = onto(vPlace * 9., w);
    slope = (grain.yz - .5) * .34 + (broad.yz - .5) * .35;
    base *= .84 + .32 * grain.x;
  } else if (kind == 1) { // skin
    wrap = .34;
    base *= .97 + .06 * over(vPlace * 7.).x;
  } else if (kind == 7) { // hair: fine streaks
    vec4 strand = onto(vPlace * vec3(24., 2.4, 24.), w);
    slope = (strand.yz - .5) * vec2(.95, .2);
    base *= .66 + .68 * strand.x;
    wrap = .25;
  } else if (kind == 14) { // the coat of an animal: short tufts that lie back and down
    vec3 lie = vec3(vPlace.x, dot(vPlace.yz, vec2(.86, -.5)), dot(vPlace.yz, vec2(.5, .86))) * vec3(15., 15., 4.2);
    vec4 tuft = onto(lie, w);
    vec4 fine = onto(lie * 2.7, w);
    slope = (tuft.yz - .5) * .42 + (fine.yz - .5) * .35;
    base *= .74 + .26 * tuft.x + .28 * fine.x;
    wrap = .28;
  } else if (kind == 4) { // metal
    float line = onto(vPlace * vec3(3., 26., 3.), w).x;
    slope = vec2(0., line - .5) * .1;
    k.z *= .86 + .28 * line;
  }${more}
  // Wear: dirt and scratches where the noise says so, more of it low down in the folds.
  if (k.y > 0.) {
    float grime = smoothstep(1.02 - k.y * .62, 1.25 - k.y * .45, broad.x * 1.1 + (1. - open) * .75 + over(vPlace * 11.).x * .28);
    base = mix(base, base * vec3(.42, .36, .29) + vec3(.012, .008, .004), grime * min(1., k.y * 1.9));
    k.zw *= 1. - grime * k.y * vec2(.8, .7);
  }
  vec3 side = normalize(cross(abs(n.y) > .95 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), n));
  n = normalize(n + side * slope.x + cross(n, side) * slope.y);
  outColor = vec4(show(mix(lightOn(base, n, v, open, k, vNormal.w, vec3(wrap, back, vToEye.w)), vHaze.rgb, vHaze.a)), 1.);
}`;

const PLAIN_VERTEX = `${VERTEX}${LIGHT}
out mediump vec4 vColour;
void main() {
  vec3 p, n;
  bend(p, n);
  vec4 haze = hazeAt(p);
  vec4 k = stuff();
  float wrap = k.x == 1. ? .34 : k.x == 2. ? .22 : k.x == 7. || k.x == 14. ? .27 : .12;
  k.z *= .8; // a small light on few corners would jump about
  vColour = vec4(mix(lightOn(aColour.rgb * aColour.rgb, n, normalize(uEye.xyz - p), aColour.a, k, aMaterial.w, vec3(wrap, 0., p.y - uPlace[3].y)), haze.rgb, haze.a), 1.);
  gl_Position = uView * vec4(p, 1.);
}`;
const PLAIN_FRAGMENT = `${FRAME}
in mediump vec4 vColour;
out mediump vec4 outColor;
void main() { outColor = vec4(show(vColour.rgb), 1.); }`;

/** The two programs that `Cast.draw` draws with: `model` and `modelPlain`. */
export const startModelPrograms = (gl, more = '') => {
  const ready = startPrograms(gl, { model: [FULL_VERTEX, fullFragment(more)], modelPlain: [PLAIN_VERTEX, PLAIN_FRAGMENT] });
  return () => {
    const made = ready();
    gl.useProgram(made.model.program);
    gl.uniform1i(made.model.at.uNoise, NOISE_AT);
    return made;
  };
};

/** A picture of noise that repeats without a seam: smooth height, its slopes across and up, fine grain. */
function makeNoise() {
  const n = 256;
  const height = new Float32Array(n * n);
  let state = 7;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  for (const [cells, amount] of [[4, 0.42], [8, 0.27], [16, 0.17], [32, 0.09], [64, 0.05]]) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const wide = n / cells;
    for (let y = 0; y < n; y++) {
      const j = Math.floor(y / wide);
      const t = y / wide - j;
      const b = t * t * (3 - 2 * t);
      for (let x = 0; x < n; x++) {
        const i = Math.floor(x / wide);
        const s = x / wide - i;
        const a = s * s * (3 - 2 * s);
        const [low, up, next] = [j * cells, ((j + 1) % cells) * cells, (i + 1) % cells];
        height[x + y * n] += amount * ((grid[low + i] * (1 - a) + grid[low + next] * a) * (1 - b) + (grid[up + i] * (1 - a) + grid[up + next] * a) * b);
      }
    }
  }
  const pixels = new Uint8Array(n * n * 4);
  const get = (x, y) => height[((x + n) % n) + ((y + n) % n) * n];
  const byte = (v) => Math.max(0, Math.min(255, v + 128));
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      pixels.set([byte((get(x, y) - 0.5) * 420), byte((get(x + 2, y) - get(x - 2, y)) * 1500), byte((get(x, y + 2) - get(x, y - 2)) * 1500), random() * 255], (x + y * n) * 4);
    }
  }
  return pixels;
}

/** The corners of a built mesh as one row of bytes, as MODEL_PARTS says. */
function packed({ positions, normals, colours, materials, joints, weights, indices }) {
  const count = positions.length / 3;
  const vertices = new Uint8Array(count * ROW);
  const places = new Float32Array(vertices.buffer);
  const signed = new Int8Array(vertices.buffer);
  for (let i = 0; i < count; i++) {
    for (let k = 0; k < 3; k++) places[i * 8 + k] = positions[i * 3 + k];
    for (let k = 0; k < 4; k++) {
      const [from, to] = [i * 4 + k, i * ROW + 12 + k];
      signed[to] = normals[from];
      vertices[to + 4] = colours[from];
      vertices[to + 8] = materials[from];
      vertices[to + 12] = joints[from];
      vertices[to + 16] = weights[from];
    }
  }
  return { vertices, indices };
}

const nextFrame = () => new Promise((go) => { requestAnimationFrame(go); });

/**
 * The people and animals of a page. It builds them in steps, keeps what it built, and sends it to the graphics chip again
 * after a lost picture. One Cast lives as long as the page; call `prepare` in the stage's `prepare`.
 */
export class Cast {
  constructor() {
    this.gl = null;
    this.figures = new Map(); // by the promise that Builder gave, so that equal models share one
    this.waiting = 0; // who cannot go on without a model
    this.breathe = nextFrame;
    this.builder = new Builder({ piece: 5, pause: () => (this.waiting ? this.breathe() : nextFrame()) });
  }

  /** Sends all there is to a new or a restored picture. Builds nothing. */
  prepare(gl) {
    this.gl = gl;
    this.pixels ??= makeNoise();
    this.noise = gl.createTexture();
    useTexture(gl, NOISE_AT, this.noise);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, 256, 256, 0, gl.RGBA, gl.UNSIGNED_BYTE, this.pixels);
    smoothing(gl, gl.TEXTURE_2D);
    for (const figure of this.figures.values()) this.send(figure);
  }

  send(figure) { figure.meshes = figure.levels.map(({ mesh }) => makeMesh(this.gl, packed(mesh), MODEL_PARTS)); }

  /**
   * Builds a model of the game, or finds it: { rig, levels, meshes }, with `rig` for a Mover and `levels[0]` for
   * `slideHeight`. With `breathe`, which is what `life.breathe` gives, it goes as fast as it can: for the one that the
   * player waits for. Without it, it takes a little of every frame, behind the menu.
   */
  async add(model, breathe) {
    if (breathe) { this.breathe = breathe; this.waiting++; }
    try {
      const work = this.builder.next(model);
      const levels = await work;
      if (!this.figures.has(work)) {
        const figure = { rig: levels[0].rig, levels, meshes: null };
        this.figures.set(work, figure);
        if (this.gl) this.send(figure);
      }
      return this.figures.get(work);
    } finally { if (breathe) this.waiting--; }
  }

  /** The same for several, one after the other, so that a hero who is asked for meanwhile waits for one of them at most. */
  async addAll(models) {
    const made = [];
    for (const model of models) made.push(await this.add(model));
    return made;
  }

  /**
   * Draws a figure where the matrix `place` puts it (see `stand`), in the pose of `mover`. `eye` is the camera's, `level`
   * that of quality.js: who is far away or on a slow phone is drawn with fewer triangles and without fine grain. `tint` is
   * a colour that multiplies, and from 0 to 1 how far everything turns into that colour, for a flash.
   */
  draw(programs, figure, place, mover, eye, level, stats, tint = PLAIN_TINT) {
    const { gl } = this;
    const near = LEVELS[level].detail * 0.4;
    const away = Math.hypot(place[12] - eye[0], place[13] - eye[1], place[14] - eye[2]);
    const crowd = away > near;
    const { program, at } = crowd || level > 2 ? programs.modelPlain : programs.model;
    const mesh = figure.meshes[crowd ? 1 : 0];
    gl.useProgram(program);
    if (at.uNoise) useTexture(gl, NOISE_AT, this.noise);
    gl.uniformMatrix4fv(at.uPlace, false, place);
    gl.uniform4fv(at.uTint, tint);
    gl.uniform4fv(at.uJoints, mover.joints, 0, figure.rig.count * 12);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
    stats.calls++; stats.triangles += mesh.count / 3;
  }
}
const PLAIN_TINT = [1, 1, 1, 0];

// ---- Where they stand ----

/**
 * Writes where a figure stands into the 16 numbers `to`: its place, and turns in radians, each as far round as you like.
 * `turn` 0 looks along -z and more of it turns to the right, `nod` tips it forward, `lean` to its left. They go about a point
 * `about` metres over its feet: about the middle of the body for a somersault. `squash` below 1 makes it lower and wider,
 * above 1 taller and thinner, with as much in it as before.
 */
export function stand(to, [x, y, z], { turn = 0, nod = 0, lean = 0, size = 1, squash = 1, about = 0 } = {}) {
  const [c, s, cn, sn, cl, sl] = [Math.cos(turn), Math.sin(turn), Math.cos(nod), Math.sin(nod), Math.cos(lean), Math.sin(lean)];
  const ahead = [s * cn, -sn, -c * cn];
  const over = [s * sn, cn, -c * sn];
  const side = [c, 0, s];
  const [high, wide] = [size * squash, size / Math.sqrt(squash)];
  for (let i = 0; i < 3; i++) {
    to[i] = (side[i] * cl + over[i] * sl) * wide;
    to[4 + i] = (over[i] * cl - side[i] * sl) * high;
    to[8 + i] = ahead[i] * wide;
    to[12 + i] = [x, y + about * high, z][i] - to[4 + i] * about;
  }
  to[3] = to[7] = to[11] = 0; to[15] = 1;
  return to;
}

const spot = new Float32Array(12);
/**
 * Writes where a thing goes that is held at a named point of a figure, such as `hand_right`, for `drawShape` of lit.js.
 * `place` is where the figure stands and `mover` its pose. The thing's own right, up and ahead lie along those of the point.
 */
export function atPoint(to, place, mover, name, size = 1) {
  if (!mover.point(name, spot)) throw new Error(`This model has no point called "${name}".`);
  for (let c = 0; c < 4; c++) {
    const [a, b, d] = [spot[c * 3], spot[c * 3 + 1], spot[c * 3 + 2]];
    for (let k = 0; k < 3; k++) to[c * 4 + k] = c < 3 ? (place[k] * a + place[4 + k] * b + place[8 + k] * d) * size : place[k] * a + place[4 + k] * b + place[8 + k] * d + place[12 + k];
    to[c * 4 + 3] = c < 3 ? 0 : 1;
  }
  return to;
}
