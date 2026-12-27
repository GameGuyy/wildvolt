// Light round the lamps and signs beside the road, and its long mirror images on a wet one.

import { FRAME, startPrograms } from '../../../core/page/gl.js';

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

export const startShineProgram = (gl) => startPrograms(gl, { shine: [SHINE_VERTEX, SHINE_FRAGMENT] });

/** For the copies of one kind that drawCopies has just drawn. `at` is where the light sits on it, and the size of its glow. */
export function drawShine(gl, programs, kind, at, tone, own, floor, stats) {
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
