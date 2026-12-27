// The pictures of `play`: each level with its look, the lantern where a touch would light it.
import { Camera } from '../../../core/page/camera.js';
import { airOf } from '../../../core/page/sky.js';
import { Canvas, drawInTime, paste, write } from '../../../core/kit/picture.mjs';
import { CORNER } from '../../../core/kit/raster.mjs';
import { Studio, shapeOf } from '../../../core/kit/studio.mjs';
import { lantern, pier, placeOf } from '../page/shapes.js';

const [WIDE, HIGH, LABEL] = [400, 240, 26];

/** Puts a shape of the page into the picture. Its z looks forward, and that of the world backward. */
function put(studio, raster, name, make, place, lit) {
  const { corners, indices } = shapeOf(name, make, 0.7);
  const out = new Float32Array(corners.length * CORNER);
  corners.forEach(({ at, normal, look }, i) => {
    const light = studio.lit([normal[0], normal[1], -normal[2]]);
    out.set([at[0] + place[0], at[1] + place[1], place[2] - at[2]], i * CORNER);
    out.set(light.map((v, k) => v * look[k] * look[k] + studio.accent[k] * (look[3] / 255) * lit), i * CORNER + 3);
  });
  raster.draw(out, indices, indices.length, true);
}

function levelPicture(width, height, look) {
  const studio = new Studio(look, airOf(look));
  const camera = new Camera({ long: 1.8, wide: 1.8 });
  camera.circle({ pos: [0, 0, 0], baseForward: [0, 0, -1], baseUp: [0, 1, 0] }, 0, 5, 0.8, 0.5, 10, 0);
  const raster = studio.raster(width, height, camera);
  put(studio, raster, 'lantern', lantern, placeOf({ x: 0 }), 1);
  put(studio, raster, 'pier', pier, [0, 0, 0], 0);
  return studio.develop(raster);
}

/** Those levels as one sheet, or as many as there is time for: { png, whole }. */
export function levelSheet(game, levels, until) {
  const columns = Math.min(3, levels.length);
  const canvas = new Canvas(columns * WIDE, Math.ceil(levels.length / columns) * (HIGH + LABEL));
  canvas.rect(0, 0, canvas.width, canvas.height, [18, 21, 32]);
  const pictures = drawInTime(levels.map(({ look }) => (scale) => levelPicture(WIDE * scale, HIGH * scale, game.looks[look])), until);
  levels.forEach(({ name }, i) => {
    const [x, y] = [(i % columns) * WIDE, Math.floor(i / columns) * (HIGH + LABEL)];
    write(canvas, name, x + 6, y + LABEL / 2, 2, [255, 206, 64]);
    if (pictures[i]) paste(canvas, pictures[i], x, y + LABEL, WIDE, HIGH);
  });
  return { png: canvas.png(), whole: levels.every((_, i) => pictures[i]) };
}
