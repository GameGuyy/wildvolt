// Draws the cars: clear-coated paint that mirrors the sky, dark glass, lamps,
// and wheels that turn, steer and blur.

import { FRAME, changing, light, makeMesh, makePicture, send, startPrograms, useTexture } from '../../../core/page/gl.js';
import { SHAPE_PARTS } from '../../../core/page/shape.js';
import { LAMPS } from './air.js';
import { carShape, lampsOf, paintPicture, wheelShape, wheelsOf } from './carshape.js';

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
uniform vec2 uFinish; // matt, chrome: 0 or 1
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
  mediump vec3 marks = texture(uDetail, vUv).rgb;
  float back = step(.75, vLook.z), shine = vLook.w;
  float lens = 0., hot = 0., glass = 0.;
  vec3 paint = uPaint, base;
  if (vLook.x > .15) {
    if (vLook.x < .4) { // glass between black frames and painted pillars
      glass = smoothstep(.6, .9, marks.r);
      base = paint * smoothstep(.4, .1, marks.r);
      shine = max(glass, 1. - smoothstep(.1, .4, marks.r));
    } else if (vLook.x < .75) base = uTrim + .006;
    else if (vLook.z > .2) { // the nose or the tail
      lens = marks.r;
      hot = marks.r * marks.b;
      base = mix(paint, vec3(.012), max(lens, marks.g));
      base = mix(base, vec3(.62), marks.b * (1. - marks.r));
      base += lens * mix(vec3(.05, .055, .06), vec3(.10, .003, .004), back);
      shine *= 1. - max(marks.g, back * lens) * .9;
    } else {
      paint = mix(paint, uStripe, marks.g);
      base = mix(paint * (1. - marks.r * .85), vec3(.88), marks.b);
      shine *= 1. - marks.r;
    }
    // Paint is deeper where it turns away.
    base *= mix(.62, 1.12, facing);
  } else {
    base = vec3(vLook.y * vLook.y);
    if (vLook.z > .2) { // a round lamp in its ring
      float r = dot(vUv, vUv);
      lens = step(r, .74); hot = smoothstep(.62, .12, r);
      base += .3 * (1. - lens);
    }
  }
  float sun = max(dot(n, uSun.xyz), 0.);
  vec3 c = base * (vLight + uSunCol.rgb * sun) * vShade;

  vec3 r = reflect(-v, n);
  float edge = 1. - facing;
  edge *= edge;
  float strength = (.05 + .20 * edge + .66 * edge * edge) * shine;
  strength = vLook.x < .15 && vLook.y > .5 ? shine * .5 : strength; // bare metal
  // A streak of sky lies across the deck and the roof when they are seen from behind.
  strength += step(.15, vLook.x) * shine * .3 * smoothstep(.07, .02, abs(r.y - .24)) * step(.7, n.y);
  strength += glass * (.09 + .3 * edge + marks.b * .45) + lens * .10;
  // Matt paint mirrors next to nothing, chrome is nearly all mirror.
  float coat = step(.15, vLook.x) * (1. - glass) * (1. - lens);
  strength = mix(mix(strength, strength * .12, uFinish.x * coat), max(strength, .78), uFinish.y * coat);
  shine *= 1. - uFinish.x * coat * .92;
  vec3 seen = mirror(r, 1. - glass);
  c = c * (1. - strength * .6) + seen * strength * mix(.45, 1., vShade) * 1.25;
  float glint = max(dot(r, uSun.xyz), 0.);
  glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  float wide = glint;
  glint *= glint; glint *= glint; glint *= glint; glint *= glint;
  c += uSunCol.rgb * (glint * 3.4 + wide * .16 * base) * shine * vShade;

  // In front the eyes of a lamp shine. At the back a thin line does, and the whole glass when braking.
  vec3 ahead = hot * mix(vec3(.75, .78, .8), vec3(2.6, 2.7, 2.9), uState.y) + lens * uState.y * vec3(.07, .08, .09);
  vec3 behind = hot * vec3(1.7, .045, .025) * (.62 + uState.y * .38 + uSunCol.a * .7) + (lens * vec3(2.6, .10, .05) + hot * vec3(.6, .7, .45)) * uState.x;
  c += mix(ahead, behind, back) * (.55 + .45 * facing);
  // At night the lights of the place run along the edges of the paint.
  c += (base * .22 + (uAmb.rgb + .04) * edge * .9) * (1.1 - base) * uSunCol.a * step(.15, vLook.x) * shine;
  if (uGlow.w != 0.) { // a bar of light passes over a car in the dark: uGlow is then the way ahead, and where the bar is
    float ahead = dot(uEye.xyz - vToEye, uGlow.xyz) + uGlow.w;
    c = c * smoothstep(.5, -.6, ahead) + (base + .22) * 2.2 * exp(-ahead * ahead * 16.) * (.3 + facing);
  }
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

export const startCarPrograms = (gl) => startPrograms(gl, {
  car: [CAR_VERTEX, CAR_FRAGMENT], wheel: [WHEEL_VERTEX, WHEEL_FRAGMENT],
});

const WHEEL_FLOATS = 16;
const MOST_WHEELS = 40;
const WHEEL_PARTS = [[4, 4, 'f'], [5, 4, 'f'], [6, 4, 'f'], [7, 4, 'f']];

const SPOKES = { wedge: 5, coupe: 7, muscle: 5, rally: 6, hyper: 10, buggy: 8 };

/** A stronger colour: bright light would wash paint out. */
export function vivid(c) {
  const grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  return c.map((v) => Math.max(0, grey + (v - grey) * 1.16));
}

/** The player's car with its upgrades. It shares all but its two meshes with the `usual` one, and those are to be freed. */
export const growCar = (gl, usual, car, steps) => ({
  ...usual, near: makeMesh(gl, carShape(car, true, steps).finish(0.78), SHAPE_PARTS), far: makeMesh(gl, carShape(car, false, steps).finish(0.6), SHAPE_PARTS), wheels: wheelsOf(car, steps),
});

/** The meshes and pictures of one car. */
export function makeCar(gl, car, number) {
  const rim = light(car.paint);
  const grey = rim[0] + rim[1] + rim[2] > 1.6 ? 0.09 : 0.36; // dark rims on pale cars
  return {
    near: makeMesh(gl, carShape(car, true).finish(0.78), SHAPE_PARTS),
    far: makeMesh(gl, carShape(car, false).finish(0.6), SHAPE_PARTS),
    picture: makePicture(gl, paintPicture(car, number), { wrap: 'none', sharp: 2 }),
    wheels: wheelsOf(car), spokes: SPOKES[car.body] ?? 5, lamps: lampsOf(car),
    paint: vivid(light(car.paint)), trim: light(car.trim),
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
    gl.uniform2fv(at.uFinish, view.finish);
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
    data[n + 15] = car.spokes + Math.min(view.blur, 1) * 0.9; // two numbers in one
  }
}

/**
 * The glow of the lamps, seen from before or behind the car they belong to. It
 * grows with distance, so that a rival far ahead is still two red lamps.
 */
export function glowCars(effects, garage, views, eye, night) {
  for (let i = 0; i < views.length; i++) {
    const view = views[i];
    if (!view.shown || view.far > 420) continue;
    const { pos, right, up, forward, far } = view;
    const { paint, lamps: { nose, tail } } = garage[view.car];
    const [r, g, b] = view.paint ?? paint;
    // From -1, right behind the car, to 1, right before it.
    const facing = ((eye[0] - pos[0]) * forward[0] + (eye[1] - pos[1]) * forward[1] + (eye[2] - pos[2]) * forward[2]) / Math.max(far, 1);
    const ahead = facing > 0;
    const [x, y, z, wide] = ahead ? nose : tail;
    const seen = Math.min(1, Math.max(0, Math.abs(facing) * 1.7 - 0.35));
    const power = seen * (ahead ? (0.06 + view.lamps * 0.4) * (r + g + b > 1.6 ? 0.3 : 1) : // white paint would drown the lamps
      0.05 + view.lamps * 0.2 + view.brake * 0.6);
    if (power < 0.02) continue;
    const size = (ahead ? 0.2 + view.lamps * 0.16 : 0.13 + view.brake * 0.12) * (1 + night * 0.35) * (1 + far * 0.005);
    const near = 0.3 / Math.max(far, 1); // clear of the body
    // Upright before the eye.
    for (let a = 0; a < 3; a++) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3];
      tall3[a] = right[b] * (pos[c] - eye[c]) - right[c] * (pos[b] - eye[b]);
    }
    const long = Math.hypot(tall3[0], tall3[1], tall3[2]) || 1;
    for (let a = 0; a < 3; a++) tall3[a] /= long;
    for (let side = -1; side < 2; side += 2) {
      for (let a = 0; a < 3; a++) {
        const lamp = pos[a] + right[a] * x * side + up[a] * y + forward[a] * z;
        at3[a] = lamp + (eye[a] - lamp) * near;
      }
      if (ahead) effects.glow(at3, right, tall3, wide, size, 0.85 * power, 0.9 * power, power);
      else effects.glow(at3, right, tall3, wide, size, power, 0.05 * power + view.brake * power * 0.12, 0.03 * power + view.brake * power * 0.06);
    }
  }
}
const at3 = [0, 0, 0];
const tall3 = [0, 0, 0];
