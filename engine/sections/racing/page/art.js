// The pictures of a race: the road, drawn once by the graphics chip, and the
// walls, buildings and signs, drawn on small canvases.

import { BAKED, BAKE_HEAD, BAKE_VERTEX, bake } from '../../../core/page/bake.js';
import { random, rounded, startPrograms } from '../../../core/page/gl.js';
import { LAYER as SHARED } from '../../../core/page/lit.js';
import { board, crowd, glass, metal, neon, office, plain } from '../../../core/page/painters.js';
import { SIDE, css, fitText } from '../../../core/page/stack.js';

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

export function startArtPrograms(gl) {
  return startPrograms(gl, {
    ...BAKED,
    road: [BAKE_VERTEX, ROAD_FRAGMENT],
  });
}

export const roadPicture = (gl, made) => bake(gl, made.road, 512, 1024, { sharp: 4 });

// ---- Pictures for walls, buildings and signs ----

export const LAYER = { ...SHARED, barrier: 7, arrows: 8, lining: 9 };

function barrier(g, _, words, accent) {
  const rnd = random(3913);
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
}

/** The inside of a tunnel, from the ground at the bottom to its highest point: tiles, a line of lamps, panels. */
function lining(g, rnd, words, accent) {
  const up = (share) => SIDE * (1 - share);
  const wall = g.createLinearGradient(0, SIDE, 0, 0);
  [[0, '#4a4b50'], [0.1, '#8d8e92'], [0.42, '#a5a49f'], [0.56, '#d8cdb8'], [0.68, '#7a7672'], [1, '#3c3c42']].forEach(([at, tone]) => wall.addColorStop(at, tone));
  g.fillStyle = wall;
  g.fillRect(0, 0, SIDE, SIDE);
  g.fillStyle = '#0002';
  for (let y = 0; y < 9; y++) for (let x = 0; x < 9; x++) { // tiles
    g.fillRect(0, up(0.4) + y * 11, SIDE, 1.2);
    if (rnd() < 0.18) g.fillRect(x * 32, up(0.4) + y * 11, 32, 11);
  }
  for (let x = 0; x < 8; x++) g.fillRect(x * 32, up(0.4), 1.5, SIDE);
  g.fillStyle = accent; g.fillRect(0, up(0.37), SIDE, 9);
  g.fillStyle = '#26272c'; g.fillRect(0, up(0.62), SIDE, 24); // the lamps in their channel
  g.fillStyle = '#fff3d6'; rounded(g, 20, up(0.62) + 6, 216, 12, 6); g.fill();
  g.fillStyle = '#0005'; // panels overhead, and a rib at each end
  g.fillRect(0, up(0.8), SIDE, 3); g.fillRect(126, 0, 3, up(0.66));
  for (const x of [0, 244]) { g.fillRect(x, 0, 12, up(0.64)); g.fillRect(x, up(0.42), 12, SIDE); }
  g.fillStyle = '#fff2';
  g.fillRect(12, 0, 2, up(0.64));
  return (x, y) => {
    const high = 1 - y / SIDE;
    const lamp = high > 0.545 && high < 0.6 && x > 20 && x < 236;
    return lamp ? 1 : 0.22 * Math.max(0, 1 - Math.abs(high - 0.55) / 0.3) ** 2;
  };
}

function arrows(g, rnd, words, accent) { // two chevrons pointing up
  g.fillStyle = '#14161f';
  g.fillRect(0, 0, SIDE, SIDE);
  g.strokeStyle = accent;
  g.lineWidth = 34;
  for (const y of [-128, 0, 128, 256]) { g.beginPath(); g.moveTo(24, y + 104); g.lineTo(128, y + 28); g.lineTo(232, y + 104); g.stroke(); }
  const bright = g.getImageData(0, 0, SIDE, SIDE).data;
  return (x, y) => (bright[(y * SIDE + x) * 4] + bright[(y * SIDE + x) * 4 + 1] + bright[(y * SIDE + x) * 4 + 2] > 130 ? 0.9 : 0.02);
}

/** Every layer with its painter, for paintStack. */
export const WALLS = Object.entries({ plain, office, glass, crowd, neon, board, metal, barrier, arrows, lining }).map(([name, painter]) => [LAYER[name], painter]);
