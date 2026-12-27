// The light on everything solid that is not of a section's own making: sun, sky, lamps, snow, wind, haze, and pictures
// of windows, signs and people. One program draws many copies (copies.js), another draws one mesh.

import { FRAME, makeMesh, startPrograms } from './gl.js';
import { SHAPE_PARTS } from './shape.js';

/** The layers of the stack of pictures (painters.js) that every section shares. A section's own start at 7; the last is 23. */
export const LAYER = { plain: 0, office: 1, glass: 2, crowd: 3, neon: 4, board: 5, metal: 6 };

// How a surface shines: not, its lit windows by night, its sign always, all of it.
const SHINE = { none: 0, windows: 1, sign: 2, all: 3 };

/** What else a surface can do: move in the wind a little or a lot, let its picture run on, or lie under a roof, where no snow falls. */
export const WINDY = 1, STORMY = 2, RUNS = 3, COVERED = 4;

/** A colour and what the light does with it, as one look. `tint` takes the colour of the copy as well; `moves` is WINDY or one of the others. */
export function skin([r, g, b], { layer = 0, shine = 'none', tint = false, moves = 0 } = {}) {
  return [r, g, b, (layer * 8 + SHINE[shine] + (tint ? 4 : 0)) / 255, moves];
}

/** Half the width of two people sitting together. The shader turns each pair to the eye. */
export const PAIR = 0.64;

const COPIES = `
layout(location=4) in vec4 aPos; // place, heading
layout(location=5) in vec4 aSize; // three sizes, slope ahead
layout(location=6) in vec4 aTint; // colour, a number of its own
void stand(out vec3 at, out vec3 size, out vec3 right, out vec3 up, out vec3 ahead, out vec4 tint) {
  float c = cos(aPos.w), s = sin(aPos.w);
  float cs = cos(aSize.w), sn = sin(aSize.w);
  right = vec3(c, 0., s);
  ahead = vec3(s * cs, sn, -c * cs);
  up = vec3(-s * sn, cs, c * sn);
  at = aPos.xyz; size = aSize.xyz; tint = aTint;
}`;

const ONE = `
uniform mat4 uPlace; // where its right, up and ahead go, and its place
uniform vec4 uTint; // colour, a number of its own
uniform float uFloor; // height of the ground
void stand(out vec3 at, out vec3 size, out vec3 right, out vec3 up, out vec3 ahead, out vec4 tint) {
  size = vec3(length(uPlace[0].xyz), length(uPlace[1].xyz), length(uPlace[2].xyz));
  right = uPlace[0].xyz / size.x; up = uPlace[1].xyz / size.y; ahead = uPlace[2].xyz / size.z;
  at = uPlace[3].xyz; tint = uTint;
}`;

/** `stand` says where a shape stands, and `high` how far a point is above the ground. */
const vertex = (stand, high) => `${FRAME}${stand}
const float PAIR = ${PAIR};
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aLook;
layout(location=3) in vec2 aUv;
out mediump vec3 vColour;
out mediump vec4 vGlow, vHaze;
out vec3 vUv;
void main() {
  vec3 at, size, right, up, ahead;
  vec4 tint;
  stand(at, size, right, up, ahead, tint);
  int code = int(aLook.a * 255. + .5);
  int layer = code >> 3;
  int shine = code & 3;
  float moves = floor(aNormal.w * 127. + .5);
  vec2 uv = aUv;
  if (layer == 1 || layer == 2) uv *= vec2(max(1., size.x), max(1., size.y)) / 28. + step(size.y, 1.5) * .9643;
  if (moves == 3.) uv.y -= uEye.w * 1.6;
  uv += layer == 1 || layer == 2 ? floor(tint.w * 8.) / 8. : 0.;
  vUv = vec3(uv, float(layer));

  vec3 p = aAt * size;
  if (moves > .5 && moves < 2.5) p.xz += vec2(sin(uEye.w * 1.7 + tint.w * 40. + p.y * .35), cos(uEye.w * 1.3 + tint.w * 60.)) * p.y * .012 * moves * moves;
  vec3 n = normalize(right * aNormal.x + up * aNormal.y + ahead * aNormal.z);
  vec3 own = aLook.rgb * aLook.rgb * ((code & 4) != 0 ? tint.rgb : vec3(1.));
  if (layer == 3) { // people: they sit, and a wave of raised arms runs along the stand when it is loud
    float near = step(64., tint.w);
    float cheer = floor(tint.w) / 64. - near;
    float self = fract(aLook.r * 61. + aLook.g * 37. + fract(tint.w) * 3.);
    // Each pair turns to the eye; the far rows are one sheet and cannot.
    float edge = fract(uv.x * 8.) < .5 ? 1. : -1.;
    float wave = sin(uEye.w * 4. - (p.z - edge * PAIR) * near * .359 + self);
    p.y += cheer * (max(wave, 0.) * .28 + sin(uEye.w * (7. + self * 3.)) * .04);
    p.z += sin(uEye.w * (1.2 + self) + self * 40.) * .06 * fract(uv.y * 4.); // they lean from side to side
    uv.y += step(.45, cheer * (.65 + .5 * wave)) * .5;
    vec2 to = vec2(dot(uEye.xyz - at, right), dot(uEye.xyz - at, ahead)) - vec2(p.x, p.z - edge * PAIR);
    to = normalize(vec2(min(to.x, -.45 * abs(to.y)), to.y));
    p.xz += (vec2(to.y, -to.x) - vec2(0., 1.)) * edge * PAIR * near;
    vUv = vec3(uv, 3.);
    n = normalize(up * .86 - right * .5); // as their seats
    own = vec3(1.);
  }
  vec3 world = at + right * p.x + up * p.y + ahead * p.z;
  if (moves > .5 && moves < 2.5) n = normalize(n + vec3(0., .55, 0.));

  vec3 lit = mix(uGnd.rgb, uAmb.rgb, n.y * .5 + .5) + uSunCol.rgb * max(dot(n, uSun.xyz), 0.);
  // Darker near the ground, warmer near the lamps.
  float high = ${high};
  lit *= mix(.55, 1., smoothstep(-.4, 1.6, high));
  lit += vec3(1., .74, .45) * uHaze.w * .13 * exp(-max(high, 0.) * .22);
  own = mix(own, vec3(.86, .9, .96), uLine.a * smoothstep(.35, .8, n.y) * step(-.2, high) * step(moves, 3.5) * .92);
  vColour = own * lit;
  float dark = uSunCol.a;
  vGlow = vec4(0.);
  if (shine == 1) vGlow.rgb = vec3(1., .86, .66) * dark * 1.7;
  if (shine == 2) vGlow.rgb = vec3(mix(.35, 2.1, dark));
  if (shine == 3) vGlow = vec4(own * mix(.55, 3.2, dark), 1.);
  if (layer == 3) vGlow = vec4(mix(vec3(.35), tint.rgb * .35 + .28, dark), -.3 * smoothstep(15., 45., distance(world, uEye.xyz)));
  vHaze = hazeAt(world);
  gl_Position = uView * vec4(world, 1.);
}`;

const FRAGMENT = `${FRAME}
uniform mediump sampler2DArray uWalls;
in mediump vec3 vColour;
in mediump vec4 vGlow, vHaze;
in vec3 vUv;
out mediump vec4 outColor;
void main() {
  mediump vec4 t = texture(uWalls, vUv);
  vec3 own = mix(t.rgb * t.rgb, vec3(.04, .045, .06), max(-vGlow.a, 0.)); // a crowd grows pale with distance
  vec3 c = own * (vColour + vGlow.rgb * max(t.a, vGlow.a));
  outColor = vec4(show(mix(c, vHaze.rgb, vHaze.a)), 1.);
}`;

/** The program that drawCopies draws with: `copies`. */
export const startCopyProgram = (gl) => startPrograms(gl, { copies: [vertex(COPIES, 'p.y'), FRAGMENT] });
/** The program that drawShape draws with: `one`. */
export const startShapeProgram = (gl) => startPrograms(gl, { one: [vertex(ONE, 'world.y - uFloor'), FRAGMENT] });

/** A mesh of the near shape of a kind (scenery.js), for drawShape. */
export const makeShape = (gl, [near, , crease]) => makeMesh(gl, near().finish(crease), SHAPE_PARTS);

/** Writes where something stands into the 16 numbers `to`: its place, its heading (0 looks along -z), and its sizes. */
export function standing(to, [x, y, z], heading = 0, [wide, high, long] = [1, 1, 1]) {
  const [c, s] = [Math.cos(heading), Math.sin(heading)];
  to.set([c * wide, 0, s * wide, 0, 0, high, 0, 0, s * long, 0, -c * long, 0, x, y, z, 1]);
  return to;
}

/**
 * Draws one mesh. `place` is a matrix, column by column: where its right, its up and its ahead go, and its place. `tint`: colour and
 * the number of its own. `floor`: the height of the ground under it, for a thing that does not stand on it with its own 0.
 */
export function drawShape(gl, { program, at }, mesh, place, tint, stats, floor = place[13]) {
  gl.useProgram(program);
  gl.uniformMatrix4fv(at.uPlace, false, place);
  gl.uniform4fv(at.uTint, tint);
  gl.uniform1f(at.uFloor, floor);
  gl.bindVertexArray(mesh.vao);
  gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
  stats.calls++; stats.triangles += mesh.count / 3;
}
