// The pictures of `play`: each level with its look, the lantern where a touch would light it.
import { Camera } from '../../../core/page/camera.js';
import { standing } from '../../../core/page/lit.js';
import { airOf } from '../../../core/page/sky.js';
import { Canvas, drawInTime, paste, write } from '../../../core/kit/picture.mjs';
import { Studio } from '../../../core/kit/studio.mjs';
import { LANTERN, MANY, PIER, PIER_AT, placeOf, placeTrees, toneOf } from '../page/shapes.js';

const [WIDE, HIGH, LABEL] = [400, 240, 26];

function levelPicture(width, height, look) {
  const studio = new Studio(look, airOf(look));
  const camera = new Camera({ long: 1.8, wide: 1.8 });
  camera.circle({ pos: [0, 0, 0], baseForward: [0, 0, -1], baseUp: [0, 1, 0] }, 0, 5, 0.8, 0.5, 10, 0);
  const raster = studio.raster(width, height, camera);
  const place = new Float32Array(16);
  studio.drawShape(raster, LANTERN, standing(place, placeOf({ x: 0 })), toneOf(studio.air.glow, 1), PIER_AT[1]);
  studio.drawShape(raster, PIER, standing(place, PIER_AT), [1, 1, 1, 0]);
  studio.drawCopies(raster, MANY, placeTrees().packed);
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
