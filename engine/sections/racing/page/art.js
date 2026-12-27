// Every picture in the game, made on the phone. Smooth ones are drawn once by
// the graphics chip; ones with words and windows are drawn on small canvases.

import { makePicture, random, smoothing, startPrograms } from '../../../core/page/gl.js';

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

const BAKE_VERTEX = `#version 300 es
out vec2 vAt;
void main() {
  vAt = vec2(gl_VertexID & 1, gl_VertexID >> 1) * 2.;
  gl_Position = vec4(vAt * 2. - 1., 0., 1.);
}`;

const BAKE_HEAD = `#version 300 es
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

// Across: the whole road. Along: 24 metres.
// Red: stones. Green: paint. Blue: where water lies. Alpha: stones smeared by speed.
const ROAD_FRAGMENT = `${BAKE_HEAD}
void main() {
  vec2 m = vec2(vAt.x * 14., vAt.y * 24.);
  float stones = noise(m * 18., vec2(252., 432.)) * .5 + noise(m * 36. + 9., vec2(504., 864.)) * .5;
  float wide = layers(m * vec2(.5, .25), vec2(7., 6.));
  float tone = .72 + (stones - .5) * .52 + (wide - .48) * .55;
  // Wheels polish two bands in each lane.
  float lane = fract(vAt.x * 3.);
  float worn = exp(-pow((lane - .28) * 11., 2.)) + exp(-pow((lane - .72) * 11., 2.));
  tone -= worn * .13;
  // Mended places and cracks filled with tar.
  vec2 squares = vec2(vAt.x * 5., vAt.y * 4.);
  vec2 cell = floor(squares);
  vec2 within = fract(squares);
  float mend = step(.84, hash(cell + 3.)) * step(.08, within.x) * step(within.x, .92) * step(.1, within.y) * step(within.y, .7);
  tone -= mend * .15;
  float bend = (layers(m * vec2(1., .5) + 11., vec2(14., 12.)) - .5) * 1.7;
  float crack = abs(fract(m.x * .285 + bend) - .5);
  tone -= smoothstep(.012, .0, crack) * .30 * step(.46, noise(m * vec2(.5, .25) + 30., vec2(7., 6.)));
  float streak = noise(vec2(m.x * 13., vAt.y * 2.), vec2(182., 2.)) * .6 + noise(vec2(m.x * 30., vAt.y * 3.), vec2(420., 3.)) * .4;
  float smeared = .72 + (streak - .5) * .26 - worn * .13;

  float edge = min(vAt.x, 1. - vAt.x) * 14.;
  float paint = smoothstep(.30, .33, edge) * smoothstep(.53, .50, edge);
  float middle = min(abs(vAt.x - 1. / 3.), abs(vAt.x - 2. / 3.)) * 14.;
  float dash = fract(vAt.y * 2.);
  paint += smoothstep(.095, .07, middle) * smoothstep(.02, .03, dash) * smoothstep(.40, .39, dash);
  paint *= .55 + .45 * smoothstep(.34, .52, stones * .5 + wide * .5 + .06);
  float water = smoothstep(.44, .60, layers(m * vec2(.2857, .1667) + 4., vec2(4., 4.)) + worn * .05);
  outColor = vec4(tone * .8, paint, water, smeared * .8);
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

/** Draws a picture with the graphics chip. */
function bake(gl, made, width, height, options, set = () => {}) {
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

export function startArtPrograms(gl) {
  return startPrograms(gl, {
    sky: [BAKE_VERTEX, SKY_FRAGMENT],
    reflect: [BAKE_VERTEX, REFLECT_FRAGMENT],
    road: [BAKE_VERTEX, ROAD_FRAGMENT],
    ground: [BAKE_VERTEX, GROUND_FRAGMENT],
  });
}

export const roadPicture = (gl, made) => bake(gl, made.road, 512, 1024, { sharp: 4 });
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

// ---- Pictures for walls, buildings and signs: one stack of squares ----

const SIDE = 256;
export const LAYER = { plain: 0, office: 1, glass: 2, crowd: 3, barrier: 4, neon: 5, board: 6, metal: 7, arrows: 8 };
const LAYERS = 9;
const FONT = 'Bahnschrift, "DIN Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';

const css = (r, g, b) => `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})`;

function square() {
  const canvas = document.createElement('canvas');
  canvas.width = SIDE; canvas.height = SIDE;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, SIDE, SIDE);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  return g;
}

function fitText(g, text, x, y, wide, size) {
  g.font = `italic 900 ${size}px ${FONT}`;
  // Measured once: measuring is slow on a phone.
  const px = Math.max(8, Math.floor(size * Math.min(1, wide / (g.measureText(text).width || 1))));
  g.font = `italic 900 ${px}px ${FONT}`;
  g.fillText(text, x, y);
}

/**
 * Each draws colour, and returns how much a place shines by itself.
 * `words` are names from the game, for its own signs.
 */
const PAINTERS = {
  plain(g, rnd) {
    for (let i = 0; i < 900; i++) {
      const v = 0.82 + rnd() * 0.18;
      g.fillStyle = css(v, v, v);
      g.fillRect(rnd() * SIDE, rnd() * SIDE, 10, 10);
    }
    return () => 0;
  },
  office(g, rnd) {
    g.fillStyle = css(0.80, 0.79, 0.78);
    g.fillRect(0, 0, SIDE, SIDE);
    const lit = new Set();
    for (let y = 0; y < 8; y++) {
      for (let x = 0; x < 8; x++) {
        const on = rnd() < 0.42;
        const v = 0.16 + rnd() * 0.14;
        if (on) lit.add(y * 8 + x);
        g.fillStyle = on ? css(0.95, 0.74 + rnd() * 0.2, 0.42 + rnd() * 0.3) : css(v, v * 1.15, v * 1.35);
        g.fillRect(x * 32 + 6, y * 32 + 6, 20, 19);
        g.fillStyle = '#0003';
        g.fillRect(x * 32 + 6, y * 32 + 6, 20, 4);
        g.fillRect(x * 32 + 15, y * 32 + 6, 2, 19);
      }
      g.fillStyle = '#0002';
      g.fillRect(0, y * 32 + 28, SIDE, 3);
    }
    return (x, y) => ((x & 31) > 5 && (x & 31) < 26 && (y & 31) > 5 && (y & 31) < 25 && lit.has((y >> 5) * 8 + (x >> 5)) ? 0.9 : 0);
  },
  glass(g, rnd) {
    const fill = g.createLinearGradient(0, 0, SIDE, SIDE);
    fill.addColorStop(0, css(0.62, 0.74, 0.86));
    fill.addColorStop(0.5, css(0.34, 0.46, 0.60));
    fill.addColorStop(1, css(0.55, 0.68, 0.80));
    g.fillStyle = fill;
    g.fillRect(0, 0, SIDE, SIDE);
    const lit = Array.from({ length: 16 }, () => (rnd() < 0.3 ? 0.55 + rnd() * 0.45 : rnd() < 0.3 ? 0.18 : 0));
    for (let y = 0; y < 16; y++) {
      if (lit[y] > 0.5) { g.fillStyle = css(0.75, 0.9, 1); g.globalAlpha = 0.5; g.fillRect(0, y * 16 + 3, SIDE, 10); g.globalAlpha = 1; }
      g.fillStyle = css(0.16, 0.2, 0.26);
      g.fillRect(0, y * 16, SIDE, 3);
    }
    g.fillStyle = css(0.2, 0.25, 0.32);
    for (let x = 0; x < 8; x++) g.fillRect(x * 32, 0, 2, SIDE);
    return (x, y) => ((y & 15) > 3 && (y & 15) < 13 && (x & 31) > 2 ? lit[y >> 4] : 0);
  },
  crowd(g, rnd, words, accent) {
    g.fillStyle = css(0.16, 0.16, 0.2);
    g.fillRect(0, 0, SIDE, SIDE);
    for (let y = 0; y < 8; y++) {
      g.fillStyle = css(0.34, 0.34, 0.38);
      g.fillRect(0, y * 32 + 27, SIDE, 5);
      for (let x = 0; x < 22; x++) {
        if (rnd() < 0.12) continue;
        const px = x * 11.6 + rnd() * 5;
        const py = y * 32 + 8 + rnd() * 5;
        g.fillStyle = rnd() < 0.4 ? accent : `hsl(${rnd() * 360 | 0} ${30 + rnd() * 60 | 0}% ${35 + rnd() * 45 | 0}%)`;
        g.fillRect(px, py + 5, 9, 15);
        if (rnd() < 0.3) g.fillRect(px + (rnd() < 0.5 ? -1 : 8), py - 4, 3, 12);
        g.fillStyle = css(...[[0.9, 0.7, 0.55], [0.6, 0.42, 0.3], [0.38, 0.25, 0.18]][rnd() * 3 | 0]);
        g.fillRect(px + 2, py - 2, 6, 7);
      }
    }
    return () => 0.05;
  },
  barrier(g, rnd, words, accent) {
    g.fillStyle = css(0.86, 0.86, 0.84);
    g.fillRect(0, 0, SIDE, SIDE);
    for (let i = 0; i < 260; i++) { // scrapes along the wall
      const v = 0.62 + rnd() * 0.3;
      g.globalAlpha = 0.25;
      g.fillStyle = css(v, v, v);
      g.fillRect(rnd() * SIDE, rnd() * SIDE, 4 + rnd() * 50, 2 + rnd() * 4);
    }
    g.globalAlpha = 1;
    // From the top: kerb stripes, a glowing band, the wall, its dirty foot.
    for (let i = 0; i < 4; i++) { g.fillStyle = i & 1 ? '#f4f1ea' : accent; g.fillRect(i * 64, 0, 64, 48); }
    g.fillStyle = accent;
    g.fillRect(0, 48, SIDE, 40);
    g.fillStyle = '#20242c';
    words.slice(0, 2).forEach((word, i) => fitText(g, word.toUpperCase(), 64 + i * 128, 160, 108, 74));
    g.fillStyle = '#0006';
    g.fillRect(0, 88, 3, SIDE); g.fillRect(128, 88, 3, SIDE);
    g.fillRect(0, 230, SIDE, 26);
    return (x, y) => (y >= 48 && y < 88 ? 0.6 : 0);
  },
  neon(g, rnd, words) {
    g.fillStyle = '#0a0a12';
    g.fillRect(0, 0, SIDE, SIDE);
    const hues = [185, 320, 48, 275];
    for (let i = 0; i < 4; i++) {
      const x = (i & 1) * 128;
      const y = (i >> 1) * 128;
      g.save();
      g.beginPath(); g.rect(x, y, 128, 128); g.clip();
      g.strokeStyle = g.fillStyle = `hsl(${hues[i]} 100% 62%)`;
      g.shadowColor = `hsl(${hues[i]} 100% 55%)`;
      g.shadowBlur = 10;
      g.lineWidth = 5;
      g.strokeRect(x + 9, y + 9, 110, 110);
      if (i === 1) { // arrows
        for (let k = 0; k < 3; k++) { g.beginPath(); g.moveTo(x + 30 + k * 24, y + 34); g.lineTo(x + 52 + k * 24, y + 64); g.lineTo(x + 30 + k * 24, y + 94); g.stroke(); }
      } else if (i === 2) { // rings
        for (const r of [38, 24, 10]) { g.beginPath(); g.arc(x + 64, y + 64, r, 0, 7); g.stroke(); }
      } else {
        const [first, second = ''] = words[(i + 1) % words.length].toUpperCase().split(' ');
        fitText(g, first, x + 64, y + (second ? 46 : 64), 94, 46);
        if (second) fitText(g, second, x + 64, y + 86, 94, 46);
      }
      g.restore();
    }
    return () => 1;
  },
  board(g, rnd, words, accent) { // two wide signs, one above the other
    for (let i = 0; i < 2; i++) {
      const y = i * 128;
      g.fillStyle = i ? '#f3f1ea' : accent;
      g.fillRect(0, y, SIDE, 128);
      g.fillStyle = i ? accent : '#12131a';
      g.beginPath(); g.moveTo(0, y + 128); g.lineTo(0, y + 92); g.lineTo(SIDE, y + 66); g.lineTo(SIDE, y + 128); g.fill();
      g.fillStyle = i ? '#12131a' : '#fff';
      fitText(g, words[i % words.length].toUpperCase(), 128, y + 50, 226, 66);
      g.fillStyle = '#fff';
      fitText(g, words[(i + 2) % words.length].toUpperCase(), 176, y + 106, 140, 26);
    }
    return () => 0.5;
  },
  metal(g) {
    for (let x = 0; x < 32; x++) {
      const v = x & 1 ? 0.95 : 0.7;
      g.fillStyle = css(v, v, v);
      g.fillRect(x * 8, 0, 8, SIDE);
    }
    g.fillStyle = '#0004';
    g.fillRect(0, 0, SIDE, 8); g.fillRect(0, 248, SIDE, 8); g.fillRect(0, 0, 6, SIDE);
    return () => 0;
  },
  arrows(g, rnd, words, accent) { // two chevrons pointing up
    g.fillStyle = '#14161f';
    g.fillRect(0, 0, SIDE, SIDE);
    g.strokeStyle = accent;
    g.lineWidth = 34;
    for (const y of [-128, 0, 128, 256]) { g.beginPath(); g.moveTo(24, y + 104); g.lineTo(128, y + 28); g.lineTo(232, y + 104); g.stroke(); }
    const bright = g.getImageData(0, 0, SIDE, SIDE).data;
    return (x, y) => (bright[(y * SIDE + x) * 4] + bright[(y * SIDE + x) * 4 + 1] + bright[(y * SIDE + x) * 4 + 2] > 130 ? 0.9 : 0.02);
  },
};

export function wallStack(gl) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, SIDE, SIDE, LAYERS);
  return texture;
}

/** Draws one layer into the stack. Call for every name in LAYER. */
export function wallLayer(gl, texture, name, words, accent) {
  const g = square();
  const shines = PAINTERS[name](g, random(LAYER[name] * 977 + 5), words, accent);
  const from = new Uint32Array(g.getImageData(0, 0, SIDE, SIDE).data.buffer);
  const bytes = new Uint8Array(from.length * 4);
  const to = new Uint32Array(bytes.buffer);
  for (let y = 0; y < SIDE; y++) {
    const row = (SIDE - 1 - y) * SIDE; // bottom row first, as WebGL reads it
    for (let x = 0; x < SIDE; x++) to[row + x] = (from[y * SIDE + x] & 0xffffff) | ((shines(x, y) * 255) << 24);
  }
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, LAYER[name], SIDE, SIDE, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
}

export function finishStack(gl, texture) {
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  smoothing(gl, gl.TEXTURE_2D_ARRAY, { sharp: 2 });
}

// ---- Far scenery: two strips that repeat round the horizon ----

const FAR_WIDE = 1024;
const FAR_HIGH = 128;

function drawCity(g, rnd, near, base) {
  for (let layer = 0; layer < 2; layer++) {
    let x = 0;
    while (x < FAR_WIDE - 8) {
      const w = Math.min(FAR_WIDE - x, 12 + rnd() * (near ? 34 : 22));
      const hump = 0.55 + 0.45 * Math.sin((x / FAR_WIDE) * Math.PI * 4 + 1 + near);
      const h = (near ? 24 : 34) + rnd() ** 2 * (near ? 60 : 82) * hump + (layer ? 0 : 12);
      const v = 90 + rnd() * 50 + layer * 40 | 0;
      g.fillStyle = `rgb(${v},0,0)`;
      g.fillRect(x, base - h, w, h);
      if (rnd() < 0.25) g.fillRect(x + w / 2 - 1, base - h - 10, 2, 10);
      if (rnd() < 0.25) { g.beginPath(); g.moveTo(x, base - h); g.lineTo(x + w / 2, base - h - 9); g.lineTo(x + w, base - h); g.fill(); }
      for (let wy = base - h + 4; wy < base - 3; wy += 5) {
        for (let wx = x + 2; wx < x + w - 3; wx += 4) {
          if (rnd() < 0.34) { g.fillStyle = `rgb(${v},${120 + rnd() * 135 | 0},0)`; g.fillRect(wx, wy, 2, 2.6); }
        }
      }
      x += w + (rnd() < 0.3 ? rnd() * 10 : 0);
    }
  }
}

function drawLand(g, rnd, kind, near, base) {
  const waves = Array.from({ length: 9 }, (_, i) => [i + 1 + (rnd() * 2 | 0), rnd() * 7, 1 / (1 + i * 0.8)]);
  const round = (x) => (x / FAR_WIDE) * Math.PI * 2; // the strip meets itself
  const sharp = kind === 'peaks';
  const ridge = (x) => waves.reduce((y, [f, p, k]) => {
    const v = Math.sin(round(x) * f + p);
    return y + (sharp ? 1 - Math.abs(v) * 1.5 : v) * k;
  }, 0);
  for (let x = 0; x < FAR_WIDE; x++) {
    const small = Math.sin(round(x) * 61) * 1.4 + Math.sin(round(x) * 97 + near) * 1.1;
    const here = ridge(x);
    let h = 40 + here * (near ? 7 : 13) - near * 12;
    if (sharp) h = 52 + here * (near ? 13 : 24) - near * 26;
    if (kind === 'mesas') h = near ? 22 + here * 5 : 30 + Math.round(Math.max(0, Math.min(2, here * 1.1 + 0.6))) * 26;
    h = Math.max(4, Math.min(FAR_HIGH - 6, h + small));
    const v = Math.max(70, Math.min(255, 150 + (ridge(x + 3) - ridge(x - 3)) * 90)) | 0;
    const fill = g.createLinearGradient(0, base - h, 0, base);
    fill.addColorStop(0, `rgb(${sharp && !near ? 255 : v},0,0)`);
    if (sharp && !near) fill.addColorStop(0.22 + small * 0.03, `rgb(${v},0,0)`); // snow on top
    fill.addColorStop(1, `rgb(${v * 0.8 | 0},0,0)`);
    g.fillStyle = fill;
    g.fillRect(x, base - h, 1.2, h);
    if (near && kind !== 'mesas' && x % 4 === 0) { // a line of trees
      const t = 5 + rnd() * 9;
      g.fillStyle = 'rgb(84,0,0)';
      g.beginPath(); g.moveTo(x - 2.6, base - h + 3); g.lineTo(x, base - h - t); g.lineTo(x + 2.6, base - h + 3); g.fill();
    }
  }
}

/**
 * `kind`: city, peaks, hills or mesas. Upper half: farther. Lower half: nearer.
 * Red: how light the surface is. Green: lit windows. Alpha: solid.
 */
export function farPicture(gl, kind, seed) {
  const canvas = document.createElement('canvas');
  canvas.width = FAR_WIDE; canvas.height = FAR_HIGH * 2;
  const g = canvas.getContext('2d');
  const rnd = random(seed);
  for (const near of [0, 1]) {
    g.save();
    g.beginPath(); g.rect(0, FAR_HIGH * near + 2, FAR_WIDE, FAR_HIGH - 2); g.clip();
    if (kind === 'city') drawCity(g, rnd, near, FAR_HIGH * (near + 1));
    else drawLand(g, rnd, kind, near, FAR_HIGH * (near + 1));
    g.restore();
  }
  return makePicture(gl, canvas, { wrap: 'across', mips: false });
}
