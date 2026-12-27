// Draws models over raw WebGL2: the model itself, a soft shadow where it stands, and the backdrop.
import { FRAGMENT, VERTEX, makeNoise } from './shade.js';

const SHADOW = 128;
const PARTS = [['positions', 3, 'FLOAT', 12], ['normals', 4, 'BYTE', 4], ['colours', 4, 'UNSIGNED_BYTE', 4], ['materials', 4, 'UNSIGNED_BYTE', 4], ['joints', 4, 'UNSIGNED_BYTE', 4], ['weights', 4, 'UNSIGNED_BYTE', 4]];

const HEIGHTS = `#version 300 es
precision highp float;
in vec3 vPlaceNow;
uniform float uTall;
out vec4 outColor;
void main() { float k = clamp(1. - vPlaceNow.y / uTall, 0., 1.); outColor = vec4(k * k, 0., 0., 1.); }`;
const FLAT_VERTEX = `#version 300 es
in vec2 aAt; out vec2 vUv;
void main() { vUv = aAt * .5 + .5; gl_Position = vec4(aAt, 0., 1.); }`;
const BLUR = `#version 300 es
precision mediump float;
in vec2 vUv; uniform sampler2D uFrom; uniform vec2 uStep; out vec4 outColor;
void main() {
  float s = 0., all = 0.;
  for (int i = -6; i <= 6; i++) { float w = exp(-float(i * i) / 14.); s += texture(uFrom, vUv + uStep * float(i)).r * w; all += w; }
  outColor = vec4(s / all, 0., 0., 1.);
}`;
const BACKDROP = `#version 300 es
precision mediump float;
in vec2 vUv; uniform vec3 uTop, uLow; out vec4 outColor;
void main() { float d = length((vUv - vec2(.5, .42)) * vec2(1., .8)); outColor = vec4(mix(uTop, uLow, smoothstep(.0, .75, d)), 1.); }`;
const FLOOR_VERTEX = `#version 300 es
in vec2 aAt; uniform mat4 uView; uniform vec4 uSpot; out vec2 vUv;
void main() { vUv = aAt * .5 + .5; gl_Position = uView * vec4(uSpot.x + aAt.x * uSpot.w, uSpot.y, uSpot.z + aAt.y * uSpot.w, 1.); }`;
const FLOOR = `#version 300 es
precision mediump float;
in vec2 vUv; uniform sampler2D uFrom; uniform float uDark; out vec4 outColor;
void main() {
  float edge = smoothstep(.5, .38, length(vUv - .5));
  outColor = vec4(.02, .02, .04, min(texture(uFrom, vUv).r * 1.25, 1.) * uDark * edge);
}`;

export const LIGHTS = {
  day: { sun: [-0.45, 0.72, 0.53], sunCol: [1.62, 1.42, 1.16], sky: [0.44, 0.54, 0.72], ground: [0.22, 0.18, 0.16], top: [0.78, 0.83, 0.88], low: [0.50, 0.57, 0.66] },
  dusk: { sun: [-0.72, 0.36, 0.42], sunCol: [2.6, 1.45, 0.75], sky: [0.42, 0.40, 0.72], ground: [0.28, 0.17, 0.18], top: [0.80, 0.52, 0.40], low: [0.30, 0.20, 0.32] },
  night: { sun: [0.35, 0.8, 0.45], sunCol: [0.55, 0.75, 1.15], sky: [0.14, 0.2, 0.38], ground: [0.07, 0.07, 0.1], top: [0.12, 0.16, 0.26], low: [0.04, 0.05, 0.09] },
};
const unit = (v) => { const l = Math.hypot(...v); return v.map((x) => x / l); };

function program(gl, vertex, fragment) {
  const made = gl.createProgram();
  for (const [kind, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(kind);
    gl.shaderSource(shader, text);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS) && !gl.isContextLost()) throw new Error(gl.getShaderInfoLog(shader));
    gl.attachShader(made, shader);
  }
  gl.linkProgram(made);
  if (!gl.getProgramParameter(made, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(made) || 'The shader did not link.');
  const at = {};
  for (let i = 0; i < gl.getProgramParameter(made, gl.ACTIVE_UNIFORMS); i++) {
    const { name } = gl.getActiveUniform(made, i);
    at[name.replace('[0]', '')] = gl.getUniformLocation(made, name);
  }
  return { made, at };
}

/** Column by column. `cam` is { eye, look, wide, near, far }, where `wide` is the tangent of half the angle upwards. */
export function viewMatrix(cam, aspect) {
  const f = unit(cam.look.map((v, i) => v - cam.eye[i]));
  const r = unit([f[2], 0, -f[0]]);
  const u = [f[1] * r[2] - f[2] * r[1], f[2] * r[0] - f[0] * r[2], f[0] * r[1] - f[1] * r[0]];
  const [near, far] = [cam.near, cam.far];
  const deep = (far + near) / (far - near);
  const out = new Float32Array(16);
  const d = (a) => a[0] * cam.eye[0] + a[1] * cam.eye[1] + a[2] * cam.eye[2];
  const zy = 1 / cam.wide; const zx = zy / aspect;
  for (let i = 0; i < 3; i++) { out[i * 4] = r[i] * zx; out[i * 4 + 1] = u[i] * zy; out[i * 4 + 2] = f[i] * deep; out[i * 4 + 3] = f[i]; }
  out[12] = -d(r) * zx; out[13] = -d(u) * zy; out[14] = -d(f) * deep - (2 * far * near) / (far - near); out[15] = -d(f);
  return out;
}

export function startDrawing(canvas) {
  const gl = canvas.getContext('webgl2', { antialias: true, alpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error('This browser cannot draw with WebGL2.');
  const model = program(gl, VERTEX, FRAGMENT);
  const heights = program(gl, VERTEX.replace('out vec3 vNormal, vToEye, vPlace;', 'out vec3 vNormal, vToEye, vPlace, vPlaceNow;').replace('vNormal = n;', 'vNormal = n; vPlaceNow = p;'), HEIGHTS);
  const blur = program(gl, FLAT_VERTEX, BLUR);
  const backdrop = program(gl, FLAT_VERTEX, BACKDROP);
  const floor = program(gl, FLOOR_VERTEX, FLOOR);
  makeNoise(gl, 0);
  const square = gl.createVertexArray();
  gl.bindVertexArray(square);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  for (const { made } of [blur, backdrop, floor]) {
    const at = gl.getAttribLocation(made, 'aAt');
    gl.enableVertexAttribArray(at);
    gl.vertexAttribPointer(at, 2, gl.FLOAT, false, 0, 0);
  }
  const target = () => {
    const texture = gl.createTexture();
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA8, SHADOW, SHADOW);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    const frame = gl.createFramebuffer();
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    return { texture, frame };
  };
  const spots = [target(), target()];
  gl.bindFramebuffer(gl.FRAMEBUFFER, null);

  function upload(mesh) {
    const vao = gl.createVertexArray();
    gl.bindVertexArray(vao);
    const buffers = PARTS.map(([key, count, type, stride], place) => {
      const buffer = gl.createBuffer();
      gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
      gl.bufferData(gl.ARRAY_BUFFER, mesh[key], gl.STATIC_DRAW);
      gl.enableVertexAttribArray(place);
      if (key === 'joints') gl.vertexAttribIPointer(place, count, gl[type], stride, 0);
      else gl.vertexAttribPointer(place, count, gl[type], key !== 'positions', stride, 0);
      return buffer;
    });
    const indices = gl.createBuffer();
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, indices);
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, mesh.indices, gl.STATIC_DRAW);
    gl.bindVertexArray(null);
    const low = [Infinity, Infinity, Infinity]; const high = [-Infinity, -Infinity, -Infinity];
    mesh.positions.forEach((v, i) => { const k = i % 3; low[k] = Math.min(low[k], v); high[k] = Math.max(high[k], v); });
    return {
      vao, count: mesh.indices.length, type: mesh.indices instanceof Uint32Array ? gl.UNSIGNED_INT : gl.UNSIGNED_SHORT, low, high,
      free() { gl.deleteVertexArray(vao); for (const b of [...buffers, indices]) gl.deleteBuffer(b); },
    };
  }

  const put = ({ made, at }, view, item) => {
    gl.useProgram(made);
    gl.uniformMatrix4fv(at.uView, false, view);
    gl.uniform4fv(at.uJoints, item.joints);
    gl.uniform4f(at.uPlace, ...(item.at ?? [0, 0, 0]), item.turn ?? 0);
    gl.bindVertexArray(item.mesh.vao);
  };

  /** The soft shadow of `items` on the floor round `spot` [x, z, half its width]. */
  function castShadow(items, [x, z, wide], tall) {
    gl.bindFramebuffer(gl.FRAMEBUFFER, spots[0].frame);
    gl.viewport(0, 0, SHADOW, SHADOW);
    gl.disable(gl.SCISSOR_TEST);
    gl.disable(gl.DEPTH_TEST);
    gl.disable(gl.CULL_FACE);
    gl.clearColor(0, 0, 0, 1);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendEquation(gl.MAX);
    gl.blendFunc(gl.ONE, gl.ONE);
    // Straight down: x stays x, z becomes the height of the picture.
    const down = new Float32Array([1 / wide, 0, 0, 0, 0, 0, 0, 0, 0, 1 / wide, 0, 0, -x / wide, -z / wide, 0, 1]);
    for (const item of items) {
      put(heights, down, item);
      gl.uniform1f(heights.at.uTall, tall);
      gl.drawElements(gl.TRIANGLES, item.mesh.count, item.mesh.type, 0);
    }
    gl.blendEquation(gl.FUNC_ADD);
    gl.disable(gl.BLEND);
    gl.useProgram(blur.made);
    gl.uniform1i(blur.at.uFrom, 1);
    gl.bindVertexArray(square);
    gl.activeTexture(gl.TEXTURE1);
    for (const [from, to, step] of [[0, 1, [1.3 / SHADOW, 0]], [1, 0, [0, 1.3 / SHADOW]]]) {
      gl.bindFramebuffer(gl.FRAMEBUFFER, spots[to].frame);
      gl.bindTexture(gl.TEXTURE_2D, spots[from].texture);
      gl.uniform2f(blur.at.uStep, ...step);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
  }

  /**
   * One picture in part of the canvas: `area` is [x, y, width, height] from the lower left, in pixels.
   * An item is { mesh, joints, at, turn }.
   */
  function draw(items, cam, area, { light = 'day', spot = [0, 0, 1], floorY = 0, tint = [1, 1, 1] } = {}) {
    const l = LIGHTS[light];
    castShadow(items, spot, spot[2] * 0.85);
    gl.viewport(...area);
    gl.enable(gl.SCISSOR_TEST);
    gl.scissor(...area);
    gl.clear(gl.DEPTH_BUFFER_BIT);
    gl.useProgram(backdrop.made);
    gl.uniform3fv(backdrop.at.uTop, l.top);
    gl.uniform3fv(backdrop.at.uLow, l.low);
    gl.bindVertexArray(square);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    const view = viewMatrix(cam, area[2] / area[3]);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.SRC_ALPHA, gl.ONE_MINUS_SRC_ALPHA);
    gl.useProgram(floor.made);
    gl.uniformMatrix4fv(floor.at.uView, false, view);
    gl.uniform4f(floor.at.uSpot, spot[0], floorY, spot[1], spot[2]);
    gl.uniform1i(floor.at.uFrom, 1);
    gl.uniform1f(floor.at.uDark, 0.62);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, spots[0].texture);
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    gl.disable(gl.BLEND);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    for (const item of items) {
      put(model, view, item);
      gl.uniform3fv(model.at.uEye, cam.eye);
      gl.uniform3fv(model.at.uSun, unit(l.sun));
      gl.uniform3fv(model.at.uSunCol, l.sunCol);
      gl.uniform3fv(model.at.uSky, l.sky);
      gl.uniform3fv(model.at.uGround, l.ground);
      gl.uniform3fv(model.at.uTint, tint);
      gl.uniform1i(model.at.uNoise, 0);
      gl.drawElements(gl.TRIANGLES, item.mesh.count, item.mesh.type, 0);
    }
  }
  return { gl, upload, draw };
}
