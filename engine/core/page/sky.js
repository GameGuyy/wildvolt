// The air of a look: its light, its sky, and the far scenery round the horizon.

import { FRAME, light, makeMesh, mix, startPrograms } from './gl.js';

const scale = (c, k) => c.map((v) => v * k);
const blend = (a, b, t) => a.map((v, i) => mix(v, b[i], t));
const plus = (a, b, k = 1) => a.map((v, i) => v + b[i] * k);

/**
 * Turns the words of a look into amounts of light. A look has time (day, dusk, night), weather (clear, rain, dust, snow),
 * fog from 0 to 1, and the colours sky, horizon, sun, ground and glow.
 */
export function airOf(look) {
  const { time, weather } = look;
  const top = light(look.sky);
  const horizon = light(look.horizon);
  const sun = light(look.sun);
  const ground = light(look.ground);
  const night = time === 'night';
  const dusk = time === 'dusk';
  const [height, turn] = night ? [0.62, 0.5] : dusk ? [0.13, 0.22] : [0.72, 0.62];
  const sunAt = [Math.sin(turn) * Math.cos(height), Math.sin(height), -Math.cos(turn) * Math.cos(height)];
  const clouds = { rain: 0.92, snow: 0.7, dust: 0.25, clear: dusk ? 0.42 : night ? 0.2 : 0.3 }[weather] ?? 0.3;
  const veil = { rain: 0.42, snow: 0.62, dust: 0.85, clear: 1 }[weather] ?? 1;
  const power = (night ? 0.2 : dusk ? 1.9 : 2.5) * (dusk ? Math.max(veil, 0.6) : veil);
  const sky = blend(top, horizon, dusk ? 0.42 : 0.5);
  const ambient = night ? plus([0.05, 0.055, 0.08], sky, 0.75) : plus(scale(sky, dusk ? 0.85 : 0.72), [1, 1, 1], dusk ? 0.05 : 0.14);
  const haze = blend(top, horizon, 0.97);
  return {
    top, horizon, sunAt, ground,
    sunColour: scale(sun, night ? 0.5 : dusk ? 1.5 : 1.4),
    direct: scale(sun, power),
    ambient,
    bounce: plus(scale(ground, night ? 0.12 : 0.30), ambient, 0.20),
    haze, hazeSun: plus(haze, sun, night ? 0.05 : dusk ? 0.34 * veil : 0.22 * veil),
    air: [clouds, weather === 'dust' ? 1 : look.fog, night ? 1 : 0, 0],
    thick: mix(0.00075, 0.0036, look.fog ** 1.2) * (weather === 'clear' ? 0.85 : 1.1),
    night: night ? 1 : dusk ? 0.45 : 0,
    wet: weather === 'rain' ? 1 : night && weather === 'clear' ? 0.55 : 0,
    lamps: night ? 1.5 : dusk ? 0.55 : weather === 'rain' ? 0.25 : 0,
    snow: weather === 'snow' ? 1 : 0,
    glow: light(look.glow),
  };
}

function put(out, at, c, w) { out[at] = c[0]; out[at + 1] = c[1]; out[at + 2] = c[2]; out[at + 3] = w; }

/** Fills the numbers every shader reads. `one`, `two`, `air.third` and `air.line`, a colour, are the section's own: see FRAME. */
export function fillFrame(out, view, eye, time, air, one = 0, two = 1) {
  out.set(view, 0);
  put(out, 16, eye, time);
  put(out, 20, air.sunAt, air.wet);
  put(out, 24, air.direct, air.night);
  put(out, 28, air.ambient, one);
  put(out, 32, air.bounce, air.thick);
  put(out, 36, air.haze, air.lamps);
  put(out, 40, air.hazeSun, two);
  put(out, 44, air.glow, air.third ?? 0);
  put(out, 48, air.line ?? air.glow, air.snow);
  put(out, 52, air.top, 0);
}

const DOME_VERTEX = `${FRAME}
layout(location=0) in vec3 aAt;
layout(location=1) in vec2 aUv;
out vec2 vUv;
void main() {
  vUv = aUv;
  gl_Position = uView * vec4(uEye.xyz + aAt * 400., 1.);
  gl_Position.z = gl_Position.w;
}`;
const DOME_FRAGMENT = `#version 300 es
precision highp float;
uniform mediump sampler2D uSkyArt;
in vec2 vUv;
out mediump vec4 outColor;
void main() { outColor = vec4(texture(uSkyArt, vUv).rgb, 1.); }`;

const FAR_VERTEX = `${FRAME}
layout(location=0) in vec3 aAt;
layout(location=1) in vec2 aUv;
out vec2 vUv;
out mediump vec4 vHaze;
out mediump float vNear;
void main() {
  // The nearer strip slides a little as the player moves.
  vNear = aUv.y < .496 ? 1. : 0.;
  vec3 p = aAt;
  p.xz += uEye.xz * mix(.93, .80, vNear);
  p.y += uEye.y * .75;
  vUv = aUv;
  vHaze = hazeAt(uEye.xyz + normalize(p - uEye.xyz) * 100.);
  gl_Position = uView * vec4(p, 1.);
  gl_Position.z = gl_Position.w;
}`;
const FAR_FRAGMENT = `${FRAME}
uniform mediump sampler2D uFar;
uniform vec3 uTone;
in vec2 vUv;
in mediump vec4 vHaze;
in mediump float vNear;
out mediump vec4 outColor;
void main() {
  vec4 t = texture(uFar, vUv);
  vec3 c = uTone * t.r * t.r * (uAmb.rgb * 1.3 + uSunCol.rgb * .45);
  c = mix(c, vHaze.rgb, mix(.72, .46, vNear) + uLine.a * .1);
  c += vec3(1., .72, .38) * t.g * (uSunCol.a * 1.1);
  outColor = vec4(show(c) * t.a, t.a);
}`;

export const startSkyPrograms = (gl) => startPrograms(gl, { dome: [DOME_VERTEX, DOME_FRAGMENT], far: [FAR_VERTEX, FAR_FRAGMENT] });

function sheet(rows) {
  const vertices = [];
  const indices = [];
  const wide = rows[0].length;
  rows.forEach((row, i) => row.forEach((point, j) => {
    vertices.push(...point);
    if (!i || !j) return;
    const n = i * wide + j;
    indices.push(n - wide - 1, n - 1, n, n - wide - 1, n, n - wide);
  }));
  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}

export function makeSkyShapes(gl) {
  const parts = [[0, 3, 'f'], [1, 2, 'f']];
  const steps = 32;
  const dome = [];
  for (const t of [-0.35, 0, 0.18, 0.32, 0.46, 0.6, 0.76, 1]) {
    const rise = t < 0 ? t : t * t * Math.PI / 2;
    dome.push(Array.from({ length: steps + 1 }, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      return [Math.sin(a) * Math.cos(rise), Math.sin(rise), -Math.cos(a) * Math.cos(rise), i / steps, Math.max(0.002, t)];
    }));
  }
  const far = [];
  for (const near of [0, 1]) {
    const radius = near ? 820 : 1000;
    const high = near ? 200 : 260;
    const [v0, v1] = near ? [0.004, 0.488] : [0.504, 0.988];
    far.push(sheet([[-26, v0], [high - 26, v1]].map(([y, v]) => Array.from({ length: steps + 1 }, (_, i) => {
      const a = (i / steps) * Math.PI * 2;
      return [Math.sin(a) * radius, y, -Math.cos(a) * radius, (i / steps) * 3 + near * 0.3, v];
    }))));
  }
  return { dome: makeMesh(gl, sheet(dome), parts), far: far.map((s) => makeMesh(gl, s, parts)) };
}

/** Drawn after everything solid, so only the open part of the screen is filled. */
export function drawSky(gl, programs, shapes, tone, layers, stats) {
  gl.disable(gl.CULL_FACE);
  gl.depthMask(false);
  gl.depthFunc(gl.LEQUAL);
  gl.useProgram(programs.dome.program);
  gl.bindVertexArray(shapes.dome.vao);
  gl.drawElements(gl.TRIANGLES, shapes.dome.count, shapes.dome.type, 0);
  gl.enable(gl.BLEND);
  gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
  gl.useProgram(programs.far.program);
  gl.uniform3fv(programs.far.at.uTone, tone);
  for (let i = 0; i < layers; i++) {
    const mesh = shapes.far[i];
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
    stats.triangles += mesh.count / 3;
  }
  stats.calls += 1 + layers;
  stats.triangles += shapes.dome.count / 3;
  gl.disable(gl.BLEND);
  gl.depthMask(true);
  gl.enable(gl.CULL_FACE);
}
