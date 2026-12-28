// What the paint of every vehicle needs, whatever it is made of.

export const MIRROR = `
uniform mediump sampler2D uReflect;
// The sky picture has straight up in the middle and the horizon at its edge.
vec3 mirror(vec3 r, float blur) {
  vec2 at = r.xz / (1. + max(r.y, 0.));
  vec3 c = textureLod(uReflect, at * .497 / max(1., length(at)) + .5, blur).rgb;
  c = c * c * 2.;
  return mix(c, uGnd.rgb * .8 + c * .12, smoothstep(.03, -.22, r.y));
}`;

/** A stronger colour: bright light would wash paint out. */
export function vivid(c) {
  const grey = c[0] * 0.3 + c[1] * 0.59 + c[2] * 0.11;
  return c.map((v) => Math.max(0, grey + (v - grey) * 1.16));
}
