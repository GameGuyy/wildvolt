// Wheels, for every vehicle that has some: they turn, steer and blur. All of a race are drawn in two calls.

import { FRAME, changing, makeMesh, send } from '../../../core/page/gl.js';
import { SHAPE_PARTS, Shape } from '../../../core/page/shape.js';
import { MIRROR } from './paint.js';

const WHEEL_VERTEX = `${FRAME}
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aLook;
layout(location=4) in vec4 aPos; // middle, half width
layout(location=5) in vec4 aAxle; // direction, turn
layout(location=6) in vec4 aUp; // direction, radius
layout(location=7) in vec4 aTint; // colour of the rim, blur
out vec3 vNormal, vToEye;
out mediump vec4 vHaze, vTint;
out mediump vec3 vLight;
out mediump vec2 vLook;
out vec3 vFace;
void main() {
  vec3 ahead = cross(aUp.xyz, aAxle.xyz);
  float c = cos(aAxle.w), s = sin(aAxle.w);
  vec3 q = vec3(aAt.x, aAt.y * c - aAt.z * s, aAt.y * s + aAt.z * c);
  vec3 m = vec3(aNormal.x, aNormal.y * c - aNormal.z * s, aNormal.y * s + aNormal.z * c);
  vec3 p = aPos.xyz + aAxle.xyz * q.x * aPos.w + (aUp.xyz * q.y + ahead * q.z) * aUp.w;
  vNormal = aAxle.xyz * m.x + aUp.xyz * m.y + ahead * m.z;
  vToEye = uEye.xyz - p;
  vFace = vec3(aAt.yz, floor(aTint.a));
  vLook = aLook.xy;
  vTint = vec4(aTint.rgb, fract(aTint.a) * 1.1);
  vHaze = hazeAt(p);
  vLight = mix(uGnd.rgb, uAmb.rgb, vNormal.y * .5 + .5) * mix(.35, 1., smoothstep(-1., .6, q.y));
  gl_Position = uView * vec4(p, 1.);
}`;

const WHEEL_FRAGMENT = `${FRAME}${MIRROR}
in vec3 vNormal, vToEye;
in mediump vec4 vHaze, vTint;
in mediump vec3 vLight;
in mediump vec2 vLook;
in vec3 vFace;
out mediump vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vToEye);
  vec3 lit = vLight + uSunCol.rgb * max(dot(n, uSun.xyz), 0.);
  float r = length(vFace.xy);
  float soft = fwidth(r) + .012;
  // The tyre: a raised ring on its side.
  vec3 c = vec3(.011 + .016 * smoothstep(.03, .0, abs(r - .86))) * lit;
  if (vLook.x > .5) {
    // Spokes over a brake disc, smeared together when the wheel spins.
    float part = 6.2832 / vFace.z;
    float a = abs(mod(atan(vFace.y, vFace.x), part) - part * .5) * r;
    float wide = .045 + .035 * r;
    float fork = abs(a - max(r - .25, 0.) * .16);
    float spoke = smoothstep(wide + soft, wide - soft, fork);
    float round = 1. - fork / wide * .55;
    spoke = mix(spoke, .38, vTint.a);
    round = mix(round, .75, vTint.a);
    float rim = max(smoothstep(.585, .585 + soft, r), smoothstep(.17 + soft, .17, r));
    float metal = max(spoke, rim);
    float lip = smoothstep(.05, .0, abs(r - .66)) + smoothstep(.05, .0, abs(r - .15));
    vec3 disc = mix(vec3(.014), vec3(.12, .115, .11), step(r, .47) * step(.2, r));
    c = mix(disc * lit * .7, vTint.rgb * lit * (mix(round, 1., rim) * .75 + lip * .5), metal);
    c += mirror(reflect(-v, n), 2.5) * metal * (.10 + .22 * lip);
  }
  outColor = vec4(show(mix(c, vHaze.rgb, vHaze.a)), 1.);
}`;

export const WHEEL_SHADERS = [WHEEL_VERTEX, WHEEL_FRAGMENT];

const WHEEL_FLOATS = 16;
const WHEEL_PARTS = [[4, 4, 'f'], [5, 4, 'f'], [6, 4, 'f'], [7, 4, 'f']];

/** One wheel, a metre in radius and half a metre to each side, to be scaled. */
export function wheelShape(near) {
  const TYRE = [0, 0.12, 0, 0];
  const RIM = [1, 0.6, 0, 1];
  const profile = near
    ? [[0.7, 0], [0.64, 0.22], [0.84, 0.62], [0.9, 0.7], [1, 0.76], [0.98, 0.93], [0.8, 1], [-0.86, 1], [-1, 0.88], [-0.9, 0]]
    : [[0.7, 0], [0.9, 0.72], [0.95, 1], [-0.95, 1], [-0.9, 0]];
  const sides = near ? 18 : 10;
  const shape = new Shape();
  const rows = [];
  for (let i = 0; i <= sides; i++) {
    const a = (i / sides) * Math.PI * 2;
    rows.push(profile.map(([x, r]) => [x, Math.cos(a) * r, Math.sin(a) * r]));
  }
  shape.grid(rows, (_, j) => {
    const r = Math.max(profile[j][1], profile[j + 1][1]);
    return r <= 0.721 ? RIM : TYRE;
  });
  return shape;
}

/** Room for `most` wheels near and as many far away. */
export function makeWheels(gl, most) {
  const both = [true, false].map((near) => {
    const moving = changing(gl, most * WHEEL_FLOATS);
    return { ...moving, mesh: makeMesh(gl, wheelShape(near).finish(near ? 0.8 : 0.5), SHAPE_PARTS, { buffer: moving.buffer, parts: WHEEL_PARTS }), most, count: 0 };
  });
  return { near: both[0], far: both[1] };
}

/** Adds the wheels of one vehicle to those near or far. A wheel is { x, z, radius, wide, front, rim, spokes }: `wide` is half of it. */
export function addWheels(kind, own, view) {
  const { data } = kind;
  const { pos, baseRight: r, baseUp: u, baseForward: f } = view;
  for (let k = 0; k < own.length && kind.count < kind.most; k++) {
    const w = own[k];
    const n = kind.count++ * WHEEL_FLOATS;
    const turn = w.front ? view.steer * 0.42 : 0;
    const c = Math.cos(turn);
    const s = Math.sin(turn);
    // Wheels drop out of their arches in the air and tuck in on landing.
    const y = w.radius - view.drop;
    // The outer face is the +x side, so left wheels are turned round.
    const side = w.x < 0 ? -1 : 1;
    for (let i = 0; i < 3; i++) {
      data[n + i] = pos[i] + r[i] * w.x + u[i] * y + f[i] * w.z;
      data[n + 4 + i] = (r[i] * c - f[i] * s) * side;
      data[n + 8 + i] = u[i];
      data[n + 12 + i] = w.rim[i];
    }
    data[n + 3] = w.wide;
    data[n + 7] = (view.spin / w.radius) * side;
    data[n + 11] = w.radius;
    data[n + 15] = w.spokes + Math.min(view.blur, 1) * 0.9; // two numbers in one
  }
}

/** Draws all that were added. */
export function drawWheels(gl, { program }, wheels, stats) {
  gl.useProgram(program);
  for (let far = 0; far < 2; far++) {
    const kind = far ? wheels.far : wheels.near;
    if (!kind.count) continue;
    send(gl, kind, kind.count * WHEEL_FLOATS);
    gl.bindVertexArray(kind.mesh.vao);
    gl.drawElementsInstanced(gl.TRIANGLES, kind.mesh.count, kind.mesh.type, 0, kind.count);
    stats.calls++;
    stats.triangles += (kind.mesh.count / 3) * kind.count;
  }
}
