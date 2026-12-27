// How every model looks under light. The two shader texts here are complete and can be used by a game's page as they
// are: `VERTEX` bends the mesh with its joints, `FRAGMENT` lights it and paints cloth, wood, metal and the rest.

/** Most joints one model may have: three numbers of four for each fits the smallest phones. */
import { MOST_JOINTS } from '../rig.mjs';

export { MOST_JOINTS };

export const VERTEX = `#version 300 es
precision highp float;
precision highp int;
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aColour; // colour, light that reaches here
layout(location=3) in vec4 aMaterial; // kind and wear, shine, metal, glow
layout(location=4) in uvec4 aJoints;
layout(location=5) in vec4 aWeights;
uniform mat4 uView;
uniform vec4 uJoints[${MOST_JOINTS * 3}]; // each joint as three rows
uniform vec4 uPlace; // where the model stands, and its turn about y
uniform vec3 uEye;
out vec3 vNormal, vToEye, vPlace;
out mediump vec3 vOwn;
out mediump vec4 vColour;
flat out mediump vec4 vMaterial;
void main() {
  mat3x4 bend = mat3x4(0.);
  for (int i = 0; i < 4; i++) {
    int j = int(aJoints[i]) * 3;
    bend += aWeights[i] * mat3x4(uJoints[j], uJoints[j + 1], uJoints[j + 2]);
  }
  vec3 p = vec4(aAt, 1.) * bend;
  vec3 n = vec4(aNormal.xyz, 0.) * bend;
  float c = cos(uPlace.w), s = sin(uPlace.w);
  p = vec3(p.x * c + p.z * s, p.y, p.z * c - p.x * s) + uPlace.xyz;
  n = vec3(n.x * c + n.z * s, n.y, n.z * c - n.x * s);
  vNormal = n;
  vToEye = uEye - p;
  vPlace = aAt;
  vOwn = aNormal.xyz;
  vColour = aColour;
  vMaterial = aMaterial;
  gl_Position = uView * vec4(p, 1.);
}`;

export const FRAGMENT = `#version 300 es
precision highp float;
precision highp int;
in vec3 vNormal, vToEye, vPlace;
in mediump vec3 vOwn;
in mediump vec4 vColour;
flat in mediump vec4 vMaterial;
uniform vec3 uSun, uSunCol, uSky, uGround; // towards the sun, its light, light from above and from below
uniform vec3 uTint; // multiplies everything, for flashes and fades
uniform mediump sampler2D uNoise; // from makeNoise: smooth height, its two slopes, fine grain
out mediump vec4 outColor;

// The noise laid on the surface from the three sides at once.
vec4 onto(vec3 p, vec3 w) {
  return texture(uNoise, p.zy) * w.x + texture(uNoise, p.xz) * w.y + texture(uNoise, p.xy) * w.z;
}
// The world that shiny things mirror: a bright sky, a paler horizon, dark ground and one soft window.
vec3 mirror(vec3 r, float rough) {
  float blur = .06 + rough * .7;
  vec3 c = mix(uGround * .55, uSky * 1.15, smoothstep(-blur, blur * 1.2, r.y));
  c += uSky * .9 * smoothstep(.5 + rough * .3, .0, abs(r.y - .12)) * (1. - rough * .6);
  float window = smoothstep(.32 - rough * .5, .5 + rough * .4, r.y) * smoothstep(.75, .35, abs(dot(r.xz, normalize(vec2(uSun.z, -uSun.x))) - .1));
  return c + uSunCol * .55 * window * (1. - rough * .7);
}
vec3 show(vec3 c) { // light to screen: deep shadows, soft highlights
  c *= .92;
  vec3 each = c * (2.51 * c + .03) / (c * (2.43 * c + .59) + .14);
  // One curve for the brightest channel keeps orange from turning yellow; a share of the other lets highlights go white.
  float m = max(max(c.r, c.g), max(c.b, 1e-4));
  vec3 whole = c * ((2.51 * m + .03) / (m * (2.43 * m + .59) + .14));
  return sqrt(clamp(mix(whole, each, .3), 0., 1.));
}
void main() {
  float packed = floor(vMaterial.x * 255. + .5);
  float wear = floor(packed / 16.) / 15.;
  int kind = int(mod(packed, 16.));
  float shine = vMaterial.y;
  float metal = vMaterial.z;
  vec3 base = vColour.rgb * vColour.rgb;
  float open = vColour.a;
  vec3 v = normalize(vToEye);
  vec3 n = normalize(vNormal);
  vec3 w = vOwn * vOwn;
  w *= w;
  w /= w.x + w.y + w.z + 1e-4;

  vec4 broad = onto(vPlace * 1.7, w);
  vec2 slope = vec2(0.);
  float wrap = .12;
  float back = 0.;
  if (kind == 2) { // cloth: soft folds and a fine weave
    slope = (onto(vPlace * 1.9, w).yz - .5) * .34;
    base *= .93 + .14 * onto(vPlace * 34., w).a;
    wrap = .22;
  } else if (kind == 3) { // leather
    vec4 grain = onto(vPlace * 9., w);
    slope = (grain.yz - .5) * .34 + (broad.yz - .5) * .35;
    base *= .84 + .32 * grain.x;
  } else if (kind == 1) { // skin
    wrap = .34;
    base *= .97 + .06 * onto(vPlace * 7., w).x;
  } else if (kind == 5 || kind == 15) { // wood: rings and lines along the longest way
    vec3 lie = vPlace * (w.y > .6 || kind == 15 ? vec3(1.1, 14., 14.) : vec3(14., 1.1, 14.));
    float line = onto(lie, w).x * .65 + onto(lie * 3.1, w).x * .35;
    line = abs(fract(line * 3.2) - .5) * 2.;
    base *= .74 + .38 * line;
    shine *= .7 + .6 * line;
  } else if (kind == 6) { // stone
    vec4 chip = onto(vPlace * 3.1, w);
    slope = (chip.yz - .5) * .8;
    base *= (.72 + .5 * chip.x) * (.9 + .2 * onto(vPlace * 20., w).a);
  } else if (kind == 7) { // hair and fur: fine streaks
    vec3 lie = vPlace * vec3(24., 2.4, 24.);
    vec4 strand = onto(lie, w);
    slope = (strand.yz - .5) * vec2(.95, .2);
    base *= .66 + .68 * strand.x;
    wrap = .25;
  } else if (kind == 14) { // the coat of an animal: short tufts that lie back and down
    vec3 lie = vec3(vPlace.x, dot(vPlace.yz, vec2(.86, -.5)), dot(vPlace.yz, vec2(.5, .86))) * vec3(15., 15., 4.2);
    vec4 tuft = onto(lie, w);
    vec4 fine = onto(lie * 2.7, w);
    slope = (tuft.yz - .5) * .42 + (fine.yz - .5) * .35;
    base *= .74 + .26 * tuft.x + .28 * fine.x;
    wrap = .28;
  } else if (kind == 8) { // leaves let light through
    base *= .72 + .56 * onto(vPlace * 2.3, w).x;
    slope = (onto(vPlace * 6., w).yz - .5) * .7;
    back = .55;
    wrap = .3;
  } else if (kind == 10) { // scales
    vec2 at = (w.y > .6 ? vPlace.xz : w.x > w.z ? vPlace.zy : vPlace.xy) * vec2(34., 26.);
    at.x += .5 * floor(mod(at.y, 2.));
    vec2 cell = fract(at) - .5;
    float r = length(cell * vec2(1., .8));
    slope = cell * .75 * smoothstep(.55, .3, r);
    base *= mix(.62, 1.1, smoothstep(.56, .36, r));
  } else if (kind == 12) { // bricks
    vec2 at = (w.y > .6 ? vPlace.xz : w.x > w.z ? vPlace.zy : vPlace.xy) / vec2(.24, .08);
    float row = floor(at.y);
    at.x += .5 * mod(row, 2.);
    vec2 edge = abs(fract(at) - .5);
    float joint = max(smoothstep(.455, .485, edge.x), smoothstep(.38, .45, edge.y));
    float own = fract(sin(dot(vec2(floor(at.x), row), vec2(12.9, 78.2))) * 437.5);
    base *= .74 + .42 * own;
    base = mix(base, vec3(.36, .33, .29), joint) * (.8 + .4 * onto(vPlace * 6., w).x);
  } else if (kind == 4) { // metal
    float line = onto(vPlace * vec3(3., 26., 3.), w).x;
    slope = vec2(0., line - .5) * .10;
    shine *= .86 + .28 * line;
  }
  // Wear: dirt and scratches where the noise says so, more of it low down in the folds.
  float grime = smoothstep(1.02 - wear * .62, 1.25 - wear * .45, broad.x * 1.1 + (1. - open) * .75 + onto(vPlace * 11., w).x * .28);
  base = mix(base, base * vec3(.42, .36, .29) + vec3(.012, .008, .004), grime * min(1., wear * 1.9));
  shine *= 1. - grime * wear * .8;
  metal *= 1. - grime * wear * .7;

  vec3 side = normalize(cross(abs(n.y) > .95 ? vec3(1., 0., 0.) : vec3(0., 1., 0.), n));
  n = normalize(n + side * slope.x + cross(n, side) * slope.y);
  float facing = clamp(dot(n, v), 0., 1.);
  float edge = 1. - facing;
  edge *= edge;
  float sun = dot(n, uSun);
  float lit = max((sun + wrap) / (1. + wrap), 0.) * mix(.55, 1., open);
  vec3 dome = mix(uGround, uSky, n.y * .5 + .5) * open;
  vec3 light = dome + uSunCol * lit;
  if (kind == 1) { // blood under the skin warms the edge of the shadow
    light += uSunCol * vec3(.20, .045, .02) * smoothstep(-.35, .15, sun) * smoothstep(.55, .05, sun) * open;
  }
  light += uSunCol * back * max(-sun, 0.) * vec3(.7, 1., .25);
  // A little light from beside the camera, so that no face is lost in the dark.
  light += uSky * .28 * facing * open;
  vec3 c = base * light * (1. - metal * .82);

  vec3 r = reflect(-v, n);
  float rough = 1. - shine;
  float strength = mix((.035 + .5 * edge * edge) * shine * shine * 1.6, .62 + .38 * edge, metal);
  vec3 tone = mix(vec3(1.), base * 1.25, metal);
  c += mirror(r, rough) * strength * tone * mix(.35, 1., open);
  float glint = max(dot(r, uSun), 0.);
  float tight = mix(6., 190., shine * shine);
  c += uSunCol * pow(glint, tight) * (shine * shine * 1.5 + .02) * tone * open * step(0., sun + .2);
  // A cool rim lifts the outline off the background.
  c += uSky * edge * edge * (kind == 7 || kind == 14 ? .07 : .20 + .15 * n.y) * open * (1. - metal * .5) * mix(vec3(1.), base * 2., .5);
  if (kind == 13 || vMaterial.w > 0.) c = mix(c, base * (1.6 + 1.2 * facing) + .12 * vMaterial.w * base, max(vMaterial.w, 0.));
  outColor = vec4(show(c * uTint), 1.);
}`;

/** The noise picture that `FRAGMENT` reads. It repeats without a seam. */
export function makeNoise(gl, unit = 0) {
  const n = 256;
  const height = new Float32Array(n * n);
  let state = 7;
  const random = () => { state = (Math.imul(state, 1664525) + 1013904223) >>> 0; return state / 4294967296; };
  for (const [cells, amount] of [[4, 0.42], [8, 0.27], [16, 0.17], [32, 0.09], [64, 0.05]]) {
    const grid = Float32Array.from({ length: cells * cells }, random);
    const at = (x, y) => grid[(x % cells) + (y % cells) * cells];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const [u, v] = [(x / n) * cells, (y / n) * cells];
      const [i, j] = [Math.floor(u), Math.floor(v)];
      const s = (t) => t * t * (3 - 2 * t);
      const [a, b] = [s(u - i), s(v - j)];
      height[x + y * n] += amount * ((at(i, j) * (1 - a) + at(i + 1, j) * a) * (1 - b) + (at(i, j + 1) * (1 - a) + at(i + 1, j + 1) * a) * b);
    }
  }
  const pixels = new Uint8Array(n * n * 4);
  const get = (x, y) => height[((x + n) % n) + ((y + n) % n) * n];
  for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
    const i = (x + y * n) * 4;
    pixels[i] = Math.max(0, Math.min(255, (get(x, y) - 0.5) * 420 + 128));
    pixels[i + 1] = Math.max(0, Math.min(255, (get(x + 2, y) - get(x - 2, y)) * 1500 + 128));
    pixels[i + 2] = Math.max(0, Math.min(255, (get(x, y + 2) - get(x, y - 2)) * 1500 + 128));
    pixels[i + 3] = random() * 255;
  }
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE0 + unit);
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, n, n, 0, gl.RGBA, gl.UNSIGNED_BYTE, pixels);
  gl.generateMipmap(gl.TEXTURE_2D);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR);
  return texture;
}
