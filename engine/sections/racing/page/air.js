// What the road adds to the air of a look: its own colours, and lamps beside it.

import { light } from '../../../core/page/gl.js';
import { airOf } from '../../../core/page/sky.js';

export const LAMP_GAP = 40; // metres between street lamps

export const roadAir = (look) => ({ ...airOf(look), line: light(look.line), road: light(look.road) });

/** For shaders that draw what the lamps light. The distance between them is sent as `uHazeSun.w`. */
export const LAMPS = `
// Pools of light under the lamps, by metres along the road.
float lampAt(float s) {
  float f = abs(fract(s / uHazeSun.w) - .5) * 2.;
  return uHaze.w * f * f * (3. - 2. * f);
}
`;
