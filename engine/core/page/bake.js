// Pictures that the graphics chip draws once: the sky, what mirrors show, and the ground.
// A section draws its own the same way: a fragment shader that starts with BAKE_HEAD, and `bake`.

import { smoothing } from './gl.js';

const NOISE = `
float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
// Smooth noise that repeats every \`size\` steps.
float noise(vec2 p, vec2 size) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  vec2 a = mod(i, size), b = mod(i + 1., size);
  return mix(mix(hash(a), hash(vec2(b.x, a.y)), f.x), mix(hash(vec2(a.x, b.y)), hash(b), f.x), f.y);
}
float layers(vec2 p, vec2 size) {
  float sum = 0., k = .5;
  for (int i = 0; i < 5; i++) { sum += noise(p, size) * k; p = p * 2. + 7.; size *= 2.; k *= .5; }
  return sum;
}
`;

export const BAKE_VERTEX = `#version 300 es
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
  gl_Position = vec4(vAt * 2. - 1., 0., 1.);
}`;

/** Gives `vAt` (0 to 1 across and up), `outColor`, and the noise above. */
export const BAKE_HEAD = `#version 300 es
precision highp float;
in vec2 vAt;
out vec4 outColor;
${NOISE}`;

// The sky as a colour for each direction. Light amounts, not screen values.
const SKY = `
uniform vec3 uTop, uHorizon, uSunCol, uSunAt;
uniform vec4 uAir; // clouds, thickness of the air, night, spare
const float ROUND = 6.2831853;
vec3 skyAt(vec3 d, float detail) {
  float up = max(d.y, 0.);
  float sun = max(dot(d, uSunAt), 0.);
  float low = exp(-up * mix(5.5, 2.4, uAir.y));
  vec3 c = mix(uTop, uHorizon, low * .97);
  // Overhead is deeper than the colour given for the sky.
  c *= mix(1., .72, up * up);
  c += uSunCol * (pow(sun, 7.) * .22 * low + pow(sun, 42.) * .30) * mix(1., .35, uAir.z);
  if (uAir.z > .5) {
    vec2 q = vec2(atan(d.x, -d.z) / ROUND * 420., asin(up) * 95.);
    float star = hash(floor(q));
    vec2 f = fract(q) - .5;
    c += vec3(.9, .95, 1.) * step(.985, star) * smoothstep(.42, .0, length(f)) * (.25 + 2. * fract(star * 91.)) * smoothstep(.06, .4, up) * detail * (1. - uAir.x);
  }
  // The sun or moon itself.
  float disc = mix(.99962, .99986, uAir.z);
  c += uSunCol * smoothstep(disc - .00025, disc, sun) * 6. * (1. - uAir.x * .9);
  // Flat clouds seen from below.
  vec2 p = d.xz / (up + .13) * .75;
  float n = layers(p + 20., vec2(4096.));
  float shape = n + (layers(p * 3.1 + 5., vec2(4096.)) - .48) * .28;
  float cover = mix(.63, .30, uAir.x);
  float cloud = smoothstep(cover, cover + .20, shape) * smoothstep(.015, .16, up);
  float thick = smoothstep(cover + .05, cover + .38, shape);
  vec3 lit = mix(uHorizon * .75 + uTop * .35, uSunCol, .34 + .5 * pow(sun, 3.)) * mix(1.15, .20, uAir.z);
  vec3 shade = mix(uTop, uHorizon, .42) * mix(.72, .42, uAir.x) * mix(1., .5, uAir.z);
  vec3 tone = mix(lit, shade, thick * mix(.75, .95, uAir.x));
  return mix(c, tone, cloud * mix(.72, .92, uAir.x));
}`;

const SKY_FRAGMENT = `${BAKE_HEAD}${SKY}
void main() {
  // Most of the picture is spent near the horizon.
  float rise = vAt.y * vAt.y * ROUND * .25;
  float turn = vAt.x * ROUND;
  vec3 d = vec3(sin(turn) * cos(rise), sin(rise), -cos(turn) * cos(rise));
  vec3 c = skyAt(d, 1.);
  c *= .92; // the same curve as show() in gl.js
  c = sqrt(clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.));
  outColor = vec4(c + (hash(gl_FragCoord.xy) - .5) / 160., 1.);
}`;

// What paint and wet roads mirror: straight up in the middle, the horizon at
// the edge. A dark line of things stands on the horizon.
const REFLECT_FRAGMENT = `${BAKE_HEAD}${SKY}
uniform float uCity;
void main() {
  vec2 p = vAt * 2. - 1.;
  float r = length(p);
  float up = max((1. - r * r) / (1. + r * r), 0.);
  vec3 d = normalize(vec3(p * (1. + up), up).xzy);
  vec3 c = skyAt(d, 0.);
  float turn = atan(d.x, -d.z) / ROUND;
  float line = mix(layers(vec2(turn * 14. + 40., 3.), vec2(4096.)) * .30, floor(noise(vec2(turn * 46. + 80., 1.), vec2(4096.)) * 5.) * .075, uCity);
  float block = smoothstep(line + .02, line - .02, up);
  vec3 dark = mix(uHorizon, uTop, .5) * .16;
  dark += uCity * uAir.z * vec3(.8, .6, .35) * step(.72, hash(floor(vec2(turn * 220., up * 46.)))) * .8;
  c = mix(c, dark, block);
  outColor = vec4(sqrt(clamp(c * .5, 0., 1.)), 1.);
}`;

// Red: fine grain. Green: patches. Blue: tufts and stones. Alpha: broad change.
const GROUND_FRAGMENT = `${BAKE_HEAD}
void main() {
  float grain = noise(vAt * 128., vec2(128.)) * .5 + noise(vAt * 256. + 5., vec2(256.)) * .5;
  float blotch = layers(vAt * 6., vec2(6.));
  float tuft = pow(noise(vAt * 44. + 3., vec2(44.)), 3.) + pow(noise(vAt * 90. + 1., vec2(90.)), 4.) * .7;
  float broad = layers(vAt * 3. + 17., vec2(3.));
  outColor = vec4(grain, smoothstep(.28, .72, blotch), clamp(tuft, 0., 1.), smoothstep(.3, .7, broad));
}`;

/** The programs of these pictures, for `startPrograms`. */
export const BAKED = {
  sky: [BAKE_VERTEX, SKY_FRAGMENT],
  reflect: [BAKE_VERTEX, REFLECT_FRAGMENT],
  ground: [BAKE_VERTEX, GROUND_FRAGMENT],
};

/** Draws a picture with the graphics chip. `set` gives the program its numbers. */
export function bake(gl, made, width, height, options, set = () => {}) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, width, height, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const frame = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
  gl.viewport(0, 0, width, height);
  gl.disable(gl.DEPTH_TEST);
  gl.disable(gl.BLEND);
  gl.disable(gl.CULL_FACE);
  gl.bindVertexArray(null);
  gl.useProgram(made.program);
  set(made.at);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  gl.deleteFramebuffer(frame);
  smoothing(gl, gl.TEXTURE_2D, options);
  return texture;
}

/** `made` holds the ready programs of BAKED. */
export const groundPicture = (gl, made) => bake(gl, made.ground, 512, 512, { sharp: 2 });

function setAir(gl, at, air) {
  gl.uniform3fv(at.uTop, air.top);
  gl.uniform3fv(at.uHorizon, air.horizon);
  gl.uniform3fv(at.uSunCol, air.sunColour);
  gl.uniform3fv(at.uSunAt, air.sunAt);
  gl.uniform4fv(at.uAir, air.air);
}

export const skyPicture = (gl, made, air) => bake(gl, made.sky, 1024, 512, { wrap: 'across', mips: false }, (at) => setAir(gl, at, air));
export const reflectPicture = (gl, made, air, city) => bake(gl, made.reflect, 128, 128, { wrap: 'none' }, (at) => {
  setAir(gl, at, air);
  gl.uniform1f(at.uCity, city ? 1 : 0);
});
