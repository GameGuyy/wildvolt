// What moves and glows: shadows, lamps on the road, tyre marks, smoke, sparks,
// flames, rain, snow, and the air rushing past.

import { FRAME, changing, clamp, describe, makeMesh, send, startPrograms } from './gl.js';

const SPOT_VERTEX = `${FRAME}
layout(location=0) in vec4 aPos; // middle, kind
layout(location=1) in vec4 aSide; // half its width, as a direction
layout(location=2) in vec4 aAhead; // half its length, as a direction
layout(location=3) in vec4 aTint;
out mediump vec2 vAt;
out mediump vec4 vTint;
out mediump float vKind;
void main() {
  vec2 at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec3 p = aPos.xyz + aSide.xyz * at.x + aAhead.xyz * at.y;
  vAt = at;
  vKind = aPos.w;
  vTint = aTint * (1. - hazeAt(p).a);
  gl_Position = uView * vec4(p, 1.);
  gl_Position.z -= .0022 * min(gl_Position.w, 20.);
}`;
const SPOT_FRAGMENT = `#version 300 es
precision highp float;
in mediump vec2 vAt;
in mediump vec4 vTint;
in mediump float vKind;
out mediump vec4 outColor;
void main() {
  float k;
  if (vKind < .5) { // the shade under a car
    vec2 q = max(abs(vAt) - vec2(.52, .72), 0.) / vec2(.48, .28);
    k = max(1. - dot(q, q), 0.);
    k *= k;
  } else if (vKind < 1.5) { // light thrown forward
    float y = vAt.y * .5 + .5;
    float wide = .16 + y * .84;
    float x = vAt.x / wide;
    k = max(1. - x * x, 0.) * smoothstep(0., .22, y) * (1. - y) * (1. - y) * 1.6;
  } else if (vKind < 2.5) { // a round glow
    k = max(1. - dot(vAt, vAt), 0.);
    k *= k;
  } else { // a lamp: a bright middle in a wide soft light, longer than high
    float far = length(vec2(max(abs(vAt.x) - vKind + 3., 0.) / (4. - vKind), vAt.y));
    k = max(1. - far, 0.);
    k = k * k * (.55 + k * k);
  }
  outColor = vTint * k;
}`;

const MARK_VERTEX = `${FRAME}
layout(location=0) in vec4 aFrom; // place, half width
layout(location=1) in vec4 aTo; // place, when it was made
layout(location=2) in vec4 aSide; // direction, strength
out mediump float vDark;
out mediump float vAcross;
void main() {
  float e = float(gl_VertexID >> 1), side = float(gl_VertexID & 1) * 2. - 1.;
  vec3 p = mix(aFrom.xyz, aTo.xyz, e) + aSide.xyz * side * aFrom.w;
  vAcross = side;
  vDark = aSide.w * clamp(1. - (uEye.w - aTo.w) / 14., 0., 1.) * (1. - hazeAt(p).a);
  gl_Position = uView * vec4(p, 1.);
  gl_Position.z -= .0014 * min(gl_Position.w, 20.);
}`;
const MARK_FRAGMENT = `#version 300 es
precision mediump float;
in float vDark, vAcross;
out vec4 outColor;
void main() { outColor = vec4(0., 0., 0., vDark * (1. - vAcross * vAcross * .7)); }`;

const PUFF_VERTEX = `${FRAME}
layout(location=0) in vec4 aPos; // place, size
layout(location=1) in vec4 aTint; // colour, how much it hides
layout(location=2) in vec4 aMove; // a streak's direction and length, kind
out mediump vec2 vAt;
out mediump vec4 vTint;
out mediump float vKind;
void main() {
  vec2 at = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2. - 1.;
  vec3 to = aPos.xyz - uEye.xyz;
  vec3 p;
  if (aMove.w > .5) { // stretched along its way
    vec3 side = normalize(cross(aMove.xyz, to)) * aPos.w;
    p = aPos.xyz + side * at.x + aMove.xyz * at.y;
  } else {
    vec3 right = normalize(cross(to, vec3(0., 1., 0.)));
    vec3 up = normalize(cross(right, to));
    p = aPos.xyz + (right * at.x + up * at.y) * aPos.w;
  }
  vAt = at;
  vKind = aMove.w;
  vec4 haze = hazeAt(p);
  // Smoke is lit like the rest of the world; fire is not.
  vec3 lit = uAmb.rgb + uSunCol.rgb * .45 + uGnd.rgb * .3 + vec3(1., .8, .5) * uHaze.w * .10;
  float close = aMove.w > .5 ? 1. : smoothstep(1.5, 5.5, length(to)); // never a wall before the eye
  vTint = close * vec4(aTint.a > .001 ? show(mix(aTint.rgb * lit, haze.rgb, haze.a)) * aTint.a : aTint.rgb * (1. - haze.a), aTint.a);
  gl_Position = uView * vec4(p, 1.);
  // One that cannot be seen becomes a point outside the picture, or it would still fill its square.
  if (close * max(aTint.a, max(aTint.r, max(aTint.g, aTint.b))) < .004 || (aTint.a > 0. && close * aTint.a < .004)) gl_Position = vec4(2., 2., 2., 1.);
}`;
const PUFF_FRAGMENT = `#version 300 es
precision highp float;
in mediump vec2 vAt;
in mediump vec4 vTint;
in mediump float vKind;
out mediump vec4 outColor;
void main() {
  float r = dot(vAt, vAt);
  float k = max(1. - r, 0.);
  if (vKind < .5) k = k * k * (3. - 2. * k); // smoke
  else if (vKind < 1.5) { // spark: a hot round head with a glow, and a tail that thins out behind it
    float y = max(vAt.y - .45, -(vAt.y - .45) * .38) / .55;
    float head = max(1. - vAt.x * vAt.x - y * y, 0.);
    k = head * head;
    outColor = vec4(vTint.rgb * k * 1.3 + dot(vTint.rgb, vec3(.33)) * k * k * k * 1.1, 0.);
    return;
  }
  else { // flame, hot in the middle and thin at its end
    float y = vAt.y * .5 + .5;
    float x = abs(vAt.x) / (.12 + .88 * sqrt(y) * (1.2 - y * .35));
    k = max(1. - x * x, 0.) * smoothstep(0., .5, y) * (1.6 - y * .5);
    outColor = vec4(vTint.rgb * k + vec3(.9, .9, 1.) * smoothstep(.55, 1., k * y) * .8, 0.);
    return;
  }
  outColor = vTint * k;
}`;

// Rain, snow, dust and rushing air. Each drop has its own number and is kept
// within a box that moves with the player.
const AIR_VERTEX = `${FRAME}
uniform vec3 uBox, uDrift, uTrail; // size of the box, way fallen, streak of one drop
uniform vec4 uDrop; // width, brightness, kind, share of the streaks hidden near the middle
uniform vec3 uAhead;
out mediump vec3 vAt; // across, along, 1 for a flake
out mediump float vLit;
float hash(float n) { return fract(sin(n) * 43758.5453); }
void main() {
  float id = float(gl_InstanceID);
  vec3 seed = vec3(hash(id + 1.), hash(id * 1.7 + 9.), hash(id * 2.3 + 17.));
  vec3 middle = uEye.xyz + uAhead * uBox.z * .42;
  vec3 p = middle + (fract(seed + (uDrift - middle) / uBox) - .5) * uBox;
  float e = float(gl_VertexID >> 1), side = float(gl_VertexID & 1) * 2. - 1.;
  vec3 to = p - uEye.xyz;
  float far = length(to);
  vec3 trail = uTrail;
  vec3 across = cross(trail, to);
  float turn = length(across);
  vec3 wide = turn > .0001 ? across / turn : vec3(1., 0., 0.);
  if (uDrop.z > .5) { trail += vec3(0., uDrop.x * 2., 0.); }
  p += trail * (e - .5) + wide * side * uDrop.x * (.6 + seed.x * .8);
  vAt = vec3(side, e * 2. - 1., uDrop.z);
  // Leave the middle of the view clear.
  float off = length(to - uAhead * dot(to, uAhead));
  vLit = uDrop.y * smoothstep(.8, 2.5 + uDrop.z * 3., far) * mix(1., smoothstep(2., 7., off), uDrop.w) * (1. - smoothstep(.36, .5, abs(dot(p - middle, uAhead)) / uBox.z));
  gl_Position = uView * vec4(p, 1.);
}`;
const AIR_FRAGMENT = `#version 300 es
precision mediump float;
uniform vec3 uTone;
in vec3 vAt;
in float vLit;
out vec4 outColor;
void main() { float k = max(1. - vAt.x * vAt.x - vAt.y * vAt.y * vAt.z, 0.) * vLit; outColor = vec4(uTone * k, k * .5); }`;

// Glow round lamps and signs, and their long mirror images on a wet road.
const SHINE_VERTEX = `${FRAME}
layout(location=4) in vec4 aPos;
layout(location=5) in vec4 aSize;
layout(location=6) in vec4 aTint;
uniform vec4 uAt; // where the light is on its prop, size of the glow
uniform vec4 uTone; // colour, 1 when each prop has its own
uniform float uFloor; // height of the road where the player is
out mediump vec2 vAt;
out mediump vec3 vTint;
void main() {
  int n = gl_VertexID % 6;
  vec2 at = vec2(n == 1 || n == 2 || n == 4 ? 1. : -1., n == 2 || n == 4 || n == 5 ? 1. : -1.);
  float c = cos(aPos.w), s = sin(aPos.w);
  vec3 light = aPos.xyz + vec3(c, 0., s) * uAt.x + vec3(0., uAt.y * aSize.y, 0.);
  vec3 to = light - uEye.xyz;
  float far = length(to);
  vec3 right = normalize(vec3(-to.z, 0., to.x));
  vec3 p;
  float k;
  if (gl_VertexID < 6) {
    p = light + (right * at.x + vec3(0., 1., 0.) * at.y) * uAt.w;
    k = .55;
  } else {
    // On the ground between the light and the player, longer when far away.
    vec3 back = -normalize(vec3(to.x, 0., to.z));
    float reach = far * uAt.y * aSize.y / max(uAt.y * aSize.y + uEye.y - aPos.y, 1.);
    float middle = min(reach, far * .62);
    float road = mix(aPos.y + .6, uFloor + .10, smoothstep(160., 60., far)); // signs stand lower than the road
    p = vec3(light.x, mix(aPos.y + .10, road, uTone.w), light.z) + back * (middle + at.y * middle * .55) + right * at.x * (.35 + uAt.w * mix(.32, .22, uTone.w));
    k = uSun.w * mix(.40, .62, uTone.w) * smoothstep(12., 46., far);
  }
  vec3 own = .55 + .45 * cos(6.283 * (floor(aTint.w * 5.) / 5. + vec3(0., .33, .67)));
  vTint = mix(uTone.rgb, own * own * 1.3, uTone.w) * k * uSunCol.a * (1. - hazeAt(p).a) * step(4., far);
  vAt = at;
  gl_Position = uView * vec4(p, 1.);
  if (gl_VertexID >= 6) gl_Position.z -= .0016 * min(gl_Position.w, 30.);
}`;
const SHINE_FRAGMENT = `#version 300 es
precision mediump float;
in vec2 vAt;
in vec3 vTint;
out vec4 outColor;
void main() { float k = max(1. - dot(vAt, vAt), 0.); outColor = vec4(vTint * k * k * k, 0.); }`;

export const startEffectPrograms = (gl) => startPrograms(gl, {
  spot: [SPOT_VERTEX, SPOT_FRAGMENT], mark: [MARK_VERTEX, MARK_FRAGMENT], puff: [PUFF_VERTEX, PUFF_FRAGMENT],
  air: [AIR_VERTEX, AIR_FRAGMENT], shine: [SHINE_VERTEX, SHINE_FRAGMENT],
});

const SPOTS = 40;
const MARKS = 360;
const PUFFS = 260;
const LAMPS = 24;
const FLAMES = 32;
const FOURS = (n) => Array.from({ length: n }, (_, i) => [i, 4, 'f']);

function squares(gl, most, parts) {
  const moving = changing(gl, most * parts * 4);
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  gl.bindBuffer(gl.ARRAY_BUFFER, moving.buffer);
  describe(gl, FOURS(parts), true);
  gl.bindVertexArray(null);
  return { ...moving, vao, count: 0, size: parts * 4 };
}

/** Holds everything that comes and goes. Nothing is made while racing. */
export class Effects {
  constructor(gl) {
    this.remake(gl);
    this.life = new Float32Array(PUFFS * 14); // place 3, move 3, size, growth, age, span, colour 3, hides
    this.kinds = new Uint8Array(PUFFS);
    this.next = 0;
    this.nextMark = 0;
    this.made = 0; // pieces of tyre mark so far
    this.quiet = 0; // seconds since the last one
    this.drift = new Float32Array(3);
    this.rush = new Float32Array(3);
    this.fresh = 0;
  }

  /** Makes the buffers again after the picture was lost. */
  remake(gl) {
    this.spots = squares(gl, SPOTS + LAMPS, 4);
    this.marks = squares(gl, MARKS, 3);
    this.puffs = squares(gl, PUFFS + FLAMES, 3);
    this.empty = makeMesh(gl, { vertices: new Float32Array(3), indices: new Uint16Array(3) }, [[0, 3, 'f']]);
    this.fresh = 0;
    this.lamps = 0;
  }

  clear() {
    this.life.fill(0);
    this.marks.data.fill(0);
    this.fresh = MARKS;
    this.nextMark = this.made = 0;
  }

  begin() { this.spots.count = 0; this.puffs.count = 0; }

  /** A dark or bright shape on the ground. `side` and `ahead` are unit directions. */
  spot(kind, pos, up, lift, shift, side, wide, ahead, long, r, g, b, a) {
    const s = this.spots;
    if (s.count >= SPOTS) return;
    const n = s.count++ * 16;
    const d = s.data;
    for (let i = 0; i < 3; i++) {
      d[n + i] = pos[i] + up[i] * lift + ahead[i] * shift;
      d[n + 4 + i] = side[i] * wide;
      d[n + 8 + i] = ahead[i] * long;
    }
    d[n + 3] = kind; d[n + 12] = r; d[n + 13] = g; d[n + 14] = b; d[n + 15] = a;
  }

  /** One short piece of tyre mark. */
  mark(from, to, side, wide, dark, time) {
    const d = this.marks.data;
    const n = this.nextMark * 12;
    this.nextMark = (this.nextMark + 1) % MARKS;
    for (let i = 0; i < 3; i++) { d[n + i] = from[i]; d[n + 4 + i] = to[i]; d[n + 8 + i] = side[i]; }
    d[n + 3] = wide; d[n + 7] = time; d[n + 11] = dark;
    this.fresh++;
    this.made = Math.min(MARKS, this.made + 1);
    this.quiet = 0;
  }

  /** Kind 0 is smoke or dust, 1 a spark. Colours that hide nothing glow. */
  puff(kind, x, y, z, vx, vy, vz, size, growth, span, r, g, b, hides) {
    const n = this.next * 14;
    this.kinds[this.next] = kind;
    this.next = (this.next + 1) % PUFFS;
    const l = this.life;
    l[n] = x; l[n + 1] = y; l[n + 2] = z; l[n + 3] = vx; l[n + 4] = vy; l[n + 5] = vz;
    l[n + 6] = size; l[n + 7] = growth; l[n + 8] = 0.0001; l[n + 9] = span; l[n + 10] = r; l[n + 11] = g; l[n + 12] = b; l[n + 13] = hides;
  }

  /** A flame from (x, y, z) that ends `long` metres back along `ahead`. */
  flame(x, y, z, ahead, long, wide, r, g, b) {
    const p = this.puffs;
    if (p.count >= PUFFS + FLAMES) return;
    const n = p.count++ * 12;
    const d = p.data;
    const h = long / 2;
    d[n] = x - ahead[0] * h; d[n + 1] = y - ahead[1] * h; d[n + 2] = z - ahead[2] * h; d[n + 3] = wide;
    d[n + 4] = r; d[n + 5] = g; d[n + 6] = b; d[n + 7] = 0;
    d[n + 8] = ahead[0] * h; d[n + 9] = ahead[1] * h; d[n + 10] = ahead[2] * h; d[n + 11] = 2;
  }

  /**
   * The light round a lamp half `wide` metres wide, reaching `size` metres
   * beyond it. `right` and `up` are the way it lies. Lasts for one picture, and
   * is drawn with the spots, so it costs no call of its own.
   */
  glow(at, right, up, wide, size, r, g, b) {
    const s = this.spots;
    if (this.lamps >= LAMPS) return;
    const n = (s.count + this.lamps++) * 16;
    const d = s.data;
    const long = wide + size;
    for (let i = 0; i < 3; i++) { d[n + i] = at[i]; d[n + 4 + i] = right[i] * long; d[n + 8 + i] = up[i] * size; }
    d[n + 3] = 3 + (wide / long) * 0.99;
    d[n + 12] = r; d[n + 13] = g; d[n + 14] = b; d[n + 15] = 0;
  }

  update(dt) {
    this.quiet += dt;
    const l = this.life;
    const p = this.puffs;
    const d = p.data;
    for (let i = 0; i < PUFFS; i++) {
      const o = i * 14;
      if (l[o + 8] <= 0) continue;
      l[o + 8] += dt;
      const age = l[o + 8] / l[o + 9];
      if (age >= 1) { l[o + 8] = 0; continue; }
      const spark = this.kinds[i] === 1;
      const slow = 1 - Math.min(1, dt * (spark ? 0.8 : 2.4));
      l[o + 3] *= slow; l[o + 5] *= slow;
      l[o + 4] = spark ? l[o + 4] - 15 * dt : l[o + 4] * slow + 0.6 * dt;
      l[o] += l[o + 3] * dt; l[o + 1] += l[o + 4] * dt; l[o + 2] += l[o + 5] * dt;
      if (p.count >= PUFFS) continue;
      const n = p.count++ * 12;
      const fade = spark ? 1 - age * age : Math.min(1, age * 7) * (1 - age) * (1 - age * 0.4);
      d[n] = l[o]; d[n + 1] = l[o + 1]; d[n + 2] = l[o + 2]; d[n + 3] = spark ? l[o + 6] * 1.6 : l[o + 6] + l[o + 7] * Math.sqrt(age);
      const glow = l[o + 13] > 0 ? 1 : fade;
      d[n + 4] = l[o + 10] * glow; d[n + 5] = l[o + 11] * glow; d[n + 6] = l[o + 12] * glow; d[n + 7] = l[o + 13] * fade;
      if (spark) { // never shorter than it is wide
        const long = 0.024 + (l[o + 6] * 2.4) / (Math.hypot(l[o + 3], l[o + 4], l[o + 5]) + 0.01);
        for (let k = 0; k < 3; k++) d[n + 8 + k] = l[o + 3 + k] * long;
      }
      d[n + 11] = spark ? 1 : 0;
    }
  }

  // ---- Drawing: each of these is one call ----

  drawGround(gl, programs, stats) {
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.depthMask(false);
    gl.disable(gl.CULL_FACE);
    const m = this.marks;
    if (this.fresh) { send(gl, m, m.data.length); this.fresh = 0; }
    if (this.quiet < 14) this.square(gl, programs.mark, m, this.made, stats); // they are gone after that
    const spots = this.spots.count + this.lamps;
    this.lamps = 0;
    send(gl, this.spots, spots * 16);
    this.square(gl, programs.spot, this.spots, spots, stats);
  }

  drawPuffs(gl, programs, stats) {
    if (!this.puffs.count) return;
    send(gl, this.puffs, this.puffs.count * 12);
    this.square(gl, programs.puff, this.puffs, this.puffs.count, stats);
  }

  square(gl, program, buffer, count, stats) {
    if (!count) return;
    gl.useProgram(program.program);
    gl.bindVertexArray(buffer.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    stats.calls++;
    stats.triangles += count * 2;
  }

  /** `at` is where the light sits on the prop, and the size of its glow. */
  drawShine(gl, programs, kind, at, tone, own, floor, stats) {
    if (!kind) return;
    gl.useProgram(programs.shine.program);
    gl.uniform4fv(programs.shine.at.uAt, at);
    gl.uniform1f(programs.shine.at.uFloor, floor);
    gl.uniform4f(programs.shine.at.uTone, tone[0], tone[1], tone[2], own ? 1 : 0);
    for (const level of kind.levels) {
      if (!level.count) continue;
      gl.bindVertexArray(level.mesh.vao);
      gl.drawArraysInstanced(gl.TRIANGLES, 0, 12, level.count);
      stats.calls++;
      stats.triangles += level.count * 4;
    }
  }

  /** Weather, and the streaks of air that show speed. `velocity` is the player's. */
  drawAir(gl, programs, weather, ahead, velocity, dt, rush, share, light, stats) {
    const { program, at } = programs.air;
    gl.useProgram(program);
    gl.bindVertexArray(this.empty.vao);
    gl.uniform3fv(at.uAhead, ahead);
    const kind = WEATHER[weather];
    if (kind && share > 0) {
      for (let i = 0; i < 3; i++) this.drift[i] += kind.fall[i] * dt;
      this.drops(gl, at, kind, Math.round(kind.count * share), this.drift, kind.bright * clamp(light, 0.3, 1), velocity, stats);
    }
    if (rush > 0.02) this.drops(gl, at, RUSH, RUSH.count, this.rush, rush * RUSH.bright, velocity, stats);
  }

  drops(gl, at, kind, count, drift, bright, velocity, stats) {
    const { box, fall, stretch, tone } = kind;
    gl.uniform3f(at.uBox, box[0], box[1], box[2]);
    gl.uniform3fv(at.uDrift, drift);
    gl.uniform3f(at.uTrail, (fall[0] - velocity[0]) * stretch, (fall[1] - velocity[1]) * stretch, (fall[2] - velocity[2]) * stretch);
    gl.uniform4f(at.uDrop, kind.wide, bright, kind.flake ? 1 : 0, kind.clear);
    gl.uniform3f(at.uTone, tone[0], tone[1], tone[2]);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, count);
    stats.calls++;
    stats.triangles += count * 2;
  }
}

const RUSH = { count: 70, box: [26, 14, 50], fall: [0, 0, 0], stretch: 0.045, wide: 0.014, bright: 0.55, flake: false, clear: 1, tone: [1, 1, 1] };
const WEATHER = {
  rain: { count: 420, box: [26, 14, 34], fall: [1.5, -22, 0], stretch: 0.021, wide: 0.011, bright: 0.42, flake: false, clear: 0.15, tone: [0.8, 0.88, 1] },
  snow: { count: 380, box: [30, 16, 34], fall: [2.2, -3.4, 0.8], stretch: 0.0032, wide: 0.05, bright: 1.0, flake: true, clear: 0.15, tone: [1, 1, 1] },
  dust: { count: 160, box: [40, 9, 44], fall: [9, 0.4, 3], stretch: 0.012, wide: 0.03, bright: 0.30, flake: true, clear: 0.4, tone: [1, 0.86, 0.62] },
};
