// Small helpers over WebGL2: programs, buffers, pictures, and maths that
// writes into arrays it is given, so that a frame makes no garbage.

export const clamp = (x, low, high) => (x < low ? low : x > high ? high : x);
export const mix = (a, b, t) => a + (b - a) * t;
export const soft = (a, b, x) => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** How far to move towards a goal in `dt` seconds, whatever the frame rate. */
export const ease = (rate, dt) => 1 - Math.exp(-rate * dt);

/** '#rrggbb' as amounts of light. The shaders end with a square root. */
export function light(hex) {
  const n = parseInt(String(hex).slice(1), 16) || 0;
  return [16, 8, 0].map((shift) => (((n >> shift) & 255) / 255) ** 2);
}

/** The same numbers in the same order for the same seed. */
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function hashText(text) {
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

export function normalise(v) {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  v[0] /= l; v[1] /= l; v[2] /= l;
  return v;
}

export function crossInto(out, a, b) {
  const x = a[1] * b[2] - a[2] * b[1];
  const y = a[2] * b[0] - a[0] * b[2];
  const z = a[0] * b[1] - a[1] * b[0];
  out[0] = x; out[1] = y; out[2] = z;
  return out;
}

// ---- Shared by every shader ----

/** Numbers every program can read, sent once a frame. */
export const FRAME_FLOATS = 56;
export const FRAME = `#version 300 es
precision highp float;
precision highp int;
layout(std140) uniform Frame {
  mat4 uView;
  vec4 uEye;     // place, time in seconds
  vec4 uSun;     // direction, how wet the ground is
  vec4 uSunCol;  // colour, how much night there is
  vec4 uAmb;     // light from the sky, a number of the section's own
  vec4 uGnd;     // light from the ground, thickness of the haze
  vec4 uHaze;    // colour, brightness of lamps
  vec4 uHazeSun; // colour towards the sun, another number of the section's own
  vec4 uGlow;    // the look's bright colour, a third number of the section's own
  vec4 uLine;    // a colour of the section's own, snow on the ground
  vec4 uSky;     // colour overhead, spare
};
// Colour of the air towards a point, and how much of it there is.
vec4 hazeAt(vec3 p) {
  vec3 d = p - uEye.xyz;
  float far = length(d);
  float sun = max(dot(d / far, uSun.xyz), 0.);
  sun *= sun;
  float t = far * uGnd.w;
  return vec4(mix(uHaze.rgb, uHazeSun.rgb, sun * sun), 1. - exp(-t * sqrt(t)));
}
// Light to screen: deep shadows, soft highlights.
vec3 show(vec3 c) {
  c *= .92;
  return sqrt(clamp(c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14), 0., 1.));
}
`;

/** Where each picture of a shader is bound. `uOwnArt` is for a picture of the section's own. */
export const PICTURE_PLACES = {
  uOwnArt: 0, uGroundArt: 1, uWalls: 2, uReflect: 3, uSkyArt: 4, uFar: 5, uDetail: 6,
};

/** What the short words stand for that build/shaders.mjs writes into the shaders of a page. */
const WORDS = '_f float,_2 vec2,_3 vec3,_4 vec4,_s smoothstep,_n normalize'.replace(/(^|,)/g, '\n#define ');

/** Starts compiling at once; `ready()` waits and reports what went wrong. */
export function startPrograms(gl, sources) {
  const list = Object.entries(sources).map(([name, [vertex, fragment]]) => {
    const program = gl.createProgram();
    const parts = [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]].map(([kind, text]) => {
      const shader = gl.createShader(kind);
      gl.shaderSource(shader, text.replace(/\n/, `${WORDS}\n`));
      gl.compileShader(shader);
      gl.attachShader(program, shader);
      return shader;
    });
    gl.linkProgram(program);
    return { name, program, parts };
  });
  return function ready() {
    const made = {};
    for (const { name, program, parts } of list) {
      if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
        const why = parts.map((s) => gl.getShaderInfoLog(s)).join('\n') || gl.getProgramInfoLog(program);
        throw new Error(`${name}: ${why || 'no program'}`);
      }
      const at = {};
      const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS);
      gl.useProgram(program);
      for (let i = 0; i < count; i++) {
        const { name: uniform } = gl.getActiveUniform(program, i);
        at[uniform.replace('[0]', '')] = gl.getUniformLocation(program, uniform);
      }
      const block = gl.getUniformBlockIndex(program, 'Frame');
      if (block !== gl.INVALID_INDEX) gl.uniformBlockBinding(program, block, 0);
      // Every picture keeps the same place in every program.
      for (const [uniform, place] of Object.entries(PICTURE_PLACES)) if (at[uniform]) gl.uniform1i(at[uniform], place);
      for (const shader of parts) gl.deleteShader(shader);
      made[name] = { program, at };
    }
    return made;
  };
}

const KINDS = { f: ['FLOAT', 4], b: ['BYTE', 1], B: ['UNSIGNED_BYTE', 1] };

/** Describes the bound buffer. Each part is [place, count, kind in KINDS]. */
export function describe(gl, parts, perInstance = false) {
  const stride = parts.reduce((n, [, count, kind]) => n + count * KINDS[kind][1], 0);
  let at = 0;
  for (const [place, count, kind] of parts) {
    const [type, bytes] = KINDS[kind];
    gl.enableVertexAttribArray(place);
    gl.vertexAttribPointer(place, count, gl[type], kind !== 'f', stride, at);
    gl.vertexAttribDivisor(place, perInstance ? 1 : 0);
    at += count * bytes;
  }
}

function fixedBuffer(gl, target, data) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(target, buffer);
  gl.bufferData(target, data, gl.STATIC_DRAW);
  return buffer;
}

/** Numbers sent again every frame: { data, buffer }. */
export function changing(gl, floats) {
  const buffer = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, floats * 4, gl.DYNAMIC_DRAW);
  return { data: new Float32Array(floats), buffer };
}

/** Sends the first `floats` numbers, letting go of what the last frame used. */
export function send(gl, { buffer, data }, floats) {
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, data.byteLength, gl.DYNAMIC_DRAW);
  gl.bufferSubData(gl.ARRAY_BUFFER, 0, data, 0, floats);
}

/** A mesh in its own vertex array. `more` describes per-instance numbers. */
export function makeMesh(gl, { vertices, indices }, parts, more = null) {
  const vao = gl.createVertexArray();
  gl.bindVertexArray(vao);
  const buffers = [fixedBuffer(gl, gl.ARRAY_BUFFER, vertices)];
  describe(gl, parts);
  buffers.push(fixedBuffer(gl, gl.ELEMENT_ARRAY_BUFFER, indices));
  if (more) {
    gl.bindBuffer(gl.ARRAY_BUFFER, more.buffer);
    describe(gl, more.parts, true);
  }
  gl.bindVertexArray(null);
  return {
    vao, count: indices.length,
    type: indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT,
    free() { gl.deleteVertexArray(vao); buffers.forEach((b) => gl.deleteBuffer(b)); },
  };
}

export function smoothing(gl, target, { wrap = 'both', mips = true, sharp = 0 } = {}) {
  gl.texParameteri(target, gl.TEXTURE_WRAP_S, wrap === 'none' ? gl.CLAMP_TO_EDGE : gl.REPEAT);
  gl.texParameteri(target, gl.TEXTURE_WRAP_T, wrap === 'both' ? gl.REPEAT : gl.CLAMP_TO_EDGE);
  gl.texParameteri(target, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(target, gl.TEXTURE_MIN_FILTER, mips ? gl.LINEAR_MIPMAP_LINEAR : gl.LINEAR);
  const more = sharp && gl.getExtension('EXT_texture_filter_anisotropic');
  if (more) gl.texParameterf(target, more.TEXTURE_MAX_ANISOTROPY_EXT, sharp);
  if (mips) gl.generateMipmap(target);
}

/** A picture from a canvas, the right way up. */
export function makePicture(gl, canvas, options) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, gl.RGBA, gl.UNSIGNED_BYTE, canvas);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, false);
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  smoothing(gl, gl.TEXTURE_2D, options);
  return texture;
}

export function useTexture(gl, place, texture, target = gl.TEXTURE_2D) {
  gl.activeTexture(gl.TEXTURE0 + place);
  gl.bindTexture(target, texture);
}

/** Begins a path round a box with round corners. Older phones have no `roundRect`. */
export function rounded(g, x, y, wide, high, r) {
  const [right, low] = [x + wide, y + high];
  r = Math.min(r, wide / 2, high / 2);
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(right, y, right, low, r);
  g.arcTo(right, low, x, low, r);
  g.arcTo(x, low, x, y, r);
  g.arcTo(x, y, right, y, r);
  g.closePath();
}

// ---- The camera as a matrix, column by column ----

/**
 * Writes the view of `cam` { eye, forward, right, up, wide, near, far } for a
 * screen of this shape. `wide` is the tangent of half the angle upwards.
 */
export function viewMatrix(out, cam, aspect) {
  const zy = 1 / cam.wide;
  const zx = zy / aspect;
  const { eye, right, up, forward, near, far } = cam;
  const deep = (far + near) / (far - near);
  let dr = 0; let du = 0; let df = 0;
  for (let i = 0; i < 3; i++) {
    out[i * 4] = right[i] * zx;
    out[i * 4 + 1] = up[i] * zy;
    out[i * 4 + 2] = forward[i] * deep;
    out[i * 4 + 3] = forward[i];
    dr += eye[i] * right[i]; du += eye[i] * up[i]; df += eye[i] * forward[i];
  }
  out[12] = -dr * zx;
  out[13] = -du * zy;
  out[14] = -df * deep - (2 * far * near) / (far - near);
  out[15] = -df;
  return out;
}

/** Whether a ball at x, y, z could be on the screen. `m` is a view matrix. */
export function inSight(m, balls, at, lift, radius) {
  const x = balls[at]; const y = balls[at + 1] + lift; const z = balls[at + 2];
  const w = m[3] * x + m[7] * y + m[11] * z + m[15];
  if (w < -radius) return false;
  const sx = m[0] * x + m[4] * y + m[8] * z + m[12];
  const sy = m[1] * x + m[5] * y + m[9] * z + m[13];
  const rx = radius * Math.sqrt(m[0] * m[0] + m[4] * m[4] + m[8] * m[8]);
  const ry = radius * Math.sqrt(m[1] * m[1] + m[5] * m[5] + m[9] * m[9]);
  const edge = w + radius;
  return sx - rx < edge && sx + rx > -edge && sy - ry < edge && sy + ry > -edge;
}
