// Draws the cars: clear-coated paint that mirrors the sky, dark glass, lamps,
// and wheels that turn, steer and blur.

import { FRAME, changing, light, makeMesh, makePicture, send, startPrograms, useTexture } from '../../../core/page/gl.js';
import { SHAPE_PARTS } from '../../../core/page/shape.js';
import { LAMPS } from './air.js';
import { carShape, paintPicture, wheelShape, wheelsOf } from './carshape.js';

const MIRROR = `
uniform mediump sampler2D uReflect;
// The sky picture has straight up in the middle and the horizon at its edge.
vec3 mirror(vec3 r, float blur) {
  vec2 at = r.xz / (1. + max(r.y, 0.));
  vec3 c = textureLod(uReflect, at * .497 / max(1., length(at)) + .5, blur).rgb;
  c = c * c * 2.;
  return mix(c, uGnd.rgb * .8 + c * .12, smoothstep(.03, -.22, r.y));
}`;

const CAR_VERTEX = `${FRAME}${LAMPS}
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aLook;
layout(location=3) in vec2 aUv;
uniform vec3 uRight, uUp, uForward, uPos;
uniform float uAlong;
out vec3 vNormal, vToEye;
out mediump vec4 vLook, vHaze;
out mediump vec2 vUv;
out mediump vec3 vLight;
out mediump float vShade;
void main() {
  vec3 p = uPos + uRight * aAt.x + uUp * aAt.y + uForward * aAt.z;
  vec3 n = uRight * aNormal.x + uUp * aNormal.y + uForward * aNormal.z;
  vNormal = n;
  vToEye = uEye.xyz - p;
  vLook = aLook;
  vUv = aUv;
  vHaze = hazeAt(p);
  // Less light reaches the lower body and what faces down.
  vShade = mix(.30, 1., smoothstep(.02, .62, aAt.y)) * mix(.55, 1., smoothstep(-.9, .1, aNormal.y));
  float lamp = lampAt(uAlong + aAt.z * 1.3);
  vLight = mix(uGnd.rgb, uAmb.rgb, n.y * .5 + .5) + vec3(1., .80, .55) * lamp * max(n.y * .8 + .3, .06);
  gl_Position = uView * vec4(p, 1.);
}`;

const CAR_FRAGMENT = `${FRAME}${MIRROR}
uniform mediump sampler2D uDetail;
uniform vec3 uPaint, uTrim, uStripe;
uniform vec4 uState; // brake, front lamps, heat of the exhaust, white flash
in vec3 vNormal, vToEye;
in mediump vec4 vLook, vHaze;
in mediump vec2 vUv;
in mediump vec3 vLight;
in mediump float vShade;
out mediump vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vToEye);
  float facing = max(dot(n, v), 0.);
  float painted = step(.75, vLook.x);
  vec3 marks = texture(uDetail, vUv).rgb * painted;
  // Paint is deeper where it turns away.
  vec3 paint = mix(uPaint, uStripe, marks.g);
  paint = mix(paint, vec3(.88), marks.b);
  paint *= mix(.62, 1.12, facing);
  vec3 base = painted > .5 ? paint : vLook.x > .25 ? uTrim + .006 : vec3(vLook.y * vLook.y);
  base *= 1. - marks.r * .82;
  float sun = max(dot(n, uSun.xyz), 0.);
  vec3 c = base * (vLight + uSunCol.rgb * sun) * vShade;

  vec3 r = reflect(-v, n);
  float edge = 1. - facing;
  edge *= edge;
  float shine = vLook.w * (1. - marks.r);
  float strength = (.075 + .20 * edge + .62 * edge * edge) * shine;
  strength = vLook.x < .25 && vLook.y > .5 ? shine * .55 : strength; // bare metal
  vec3 seen = mirror(r, 1.);
  c = c * (1. - strength * .6) + seen * strength * mix(.45, 1., vShade) * 1.25;
  float glint = max(dot(r, uSun.xyz), 0.);
  glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  float wide = glint;
  glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  c += uSunCol.rgb * (glint * 3.4 + wide * .16 * base) * shine * vShade;

  // Lamps.
  float back = step(.75, vLook.z);
  float front = step(.2, vLook.z) - back;
  c += front * mix(vec3(.25), vec3(2.2, 2.3, 2.5), uState.y) * (.35 + .65 * facing);
  float hot = .55 + uState.y * .35 + uState.x * 2.4;
  c += back * (vec3(1.7, .03, .02) * hot + vec3(.0, .09, .03) * max(hot - .8, 0.)) * (.5 + .5 * facing);
  c = mix(c, vec3(1.6), uState.w);
  outColor = vec4(show(mix(c, vHaze.rgb, vHaze.a)), 1.);
}`;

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
out vec2 vFace;
void main() {
  vec3 ahead = cross(aUp.xyz, aAxle.xyz);
  float c = cos(aAxle.w), s = sin(aAxle.w);
  vec3 q = vec3(aAt.x, aAt.y * c - aAt.z * s, aAt.y * s + aAt.z * c);
  vec3 m = vec3(aNormal.x, aNormal.y * c - aNormal.z * s, aNormal.y * s + aNormal.z * c);
  vec3 p = aPos.xyz + aAxle.xyz * q.x * aPos.w + (aUp.xyz * q.y + ahead * q.z) * aUp.w;
  vNormal = aAxle.xyz * m.x + aUp.xyz * m.y + ahead * m.z;
  vToEye = uEye.xyz - p;
  vFace = aAt.yz;
  vLook = aLook.xy;
  vTint = aTint;
  vHaze = hazeAt(p);
  vLight = mix(uGnd.rgb, uAmb.rgb, vNormal.y * .5 + .5) * mix(.35, 1., smoothstep(-1., .6, q.y));
  gl_Position = uView * vec4(p, 1.);
}`;

const WHEEL_FRAGMENT = `${FRAME}${MIRROR}
in vec3 vNormal, vToEye;
in mediump vec4 vHaze, vTint;
in mediump vec3 vLight;
in mediump vec2 vLook;
in vec2 vFace;
out mediump vec4 outColor;
void main() {
  vec3 n = normalize(vNormal);
  vec3 v = normalize(vToEye);
  vec3 lit = vLight + uSunCol.rgb * max(dot(n, uSun.xyz), 0.);
  vec3 c = vec3(.012) * lit;
  if (vLook.x > .5) {
    // Five double spokes, smeared into a disc when the wheel spins.
    float r = length(vFace);
    float a = atan(vFace.y, vFace.x) * 5.;
    float spoke = smoothstep(.05, .30, cos(a) - .15 + r * .1) * (1. - smoothstep(.80, .98, cos(a)) * step(.28, r));
    spoke = mix(spoke, .42, vTint.a);
    float rim = max(smoothstep(.60, .64, r), smoothstep(.24, .20, r));
    float metal = max(spoke, rim);
    vec3 disc = vec3(.05, .05, .055) * (.6 + .4 * step(r, .52));
    c = mix(disc, vTint.rgb, metal) * lit;
    c += mirror(reflect(-v, n), 2.5) * metal * .22;
  }
  outColor = vec4(show(mix(c, vHaze.rgb, vHaze.a)), 1.);
}`;

export const startCarPrograms = (gl) => startPrograms(gl, {
  car: [CAR_VERTEX, CAR_FRAGMENT], wheel: [WHEEL_VERTEX, WHEEL_FRAGMENT],
});

const WHEEL_FLOATS = 16;
const MOST_WHEELS = 40;
const WHEEL_PARTS = [[4, 4, 'f'], [5, 4, 'f'], [6, 4, 'f'], [7, 4, 'f']];

/** The meshes and pictures of one car. */
export function makeCar(gl, car, number) {
  const rim = light(car.paint);
  const grey = rim[0] + rim[1] + rim[2] > 1.6 ? 0.12 : 0.55; // dark rims on pale cars
  return {
    near: makeMesh(gl, carShape(car, true).finish(0.78), SHAPE_PARTS),
    far: makeMesh(gl, carShape(car, false).finish(0.6), SHAPE_PARTS),
    picture: makePicture(gl, paintPicture(car, number), { wrap: 'none', sharp: 2 }),
    wheels: wheelsOf(car),
    paint: light(car.paint), trim: light(car.trim),
    stripe: car.stripe && car.stripe !== 'none' ? light(car.stripe) : null,
    rim: [grey, grey, grey * 1.04],
  };
}

export function makeWheels(gl) {
  const both = [true, false].map((near) => {
    const moving = changing(gl, MOST_WHEELS * WHEEL_FLOATS);
    return { ...moving, mesh: makeMesh(gl, wheelShape(near).finish(near ? 0.8 : 0.5), SHAPE_PARTS, { buffer: moving.buffer, parts: WHEEL_PARTS }), count: 0 };
  });
  return { near: both[0], far: both[1] };
}

/**
 * Draws every car in `views` whose `shown` is true. A view holds pos, right,
 * up, forward (the body), base right, up and forward (the wheels), and how the
 * car is doing. `detail` is how far away the full model is still used.
 */
export function drawCars(gl, programs, garage, wheels, views, detail, stats) {
  const { program, at } = programs.car;
  gl.useProgram(program);
  wheels.near.count = 0;
  wheels.far.count = 0;
  for (let i = 0; i < views.length; i++) {
    const view = views[i];
    if (!view.shown) continue;
    const car = garage[view.car];
    const near = view.far < detail;
    const mesh = near ? car.near : car.far;
    useTexture(gl, 6, car.picture);
    gl.uniform3fv(at.uRight, view.right);
    gl.uniform3fv(at.uUp, view.up);
    gl.uniform3fv(at.uForward, view.forward);
    gl.uniform3fv(at.uPos, view.pos);
    gl.uniform1f(at.uAlong, view.s);
    const paint = view.paint ?? car.paint;
    gl.uniform3fv(at.uPaint, paint);
    gl.uniform3fv(at.uTrim, car.trim);
    gl.uniform3fv(at.uStripe, car.stripe ?? paint);
    gl.uniform4f(at.uState, view.brake, view.lamps, view.nitro, view.flash);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
    stats.calls++;
    stats.triangles += mesh.count / 3;
    if (view.far < detail * 6) addWheels(near ? wheels.near : wheels.far, car, view);
  }
  gl.useProgram(programs.wheel.program);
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

function addWheels(kind, car, view) {
  const { data } = kind;
  const { pos, baseRight: r, baseUp: u, baseForward: f } = view;
  for (let k = 0; k < car.wheels.length && kind.count < MOST_WHEELS; k++) {
    const w = car.wheels[k];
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
      data[n + 12 + i] = car.rim[i];
    }
    data[n + 3] = w.wide;
    data[n + 7] = (view.spin / w.radius) * side;
    data[n + 11] = w.radius;
    data[n + 15] = view.blur;
  }
}
