// The ready things of the core, the light on them, and what of them a page carries.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { build } from 'esbuild';
import { CORNER } from '../kit/raster.mjs';
import { Studio } from '../kit/studio.mjs';
import { packCopies } from '../page/copies.js';
import { COVERED, LAYER, skin, standing } from '../page/lit.js';
import * as painters from '../page/painters.js';
import * as scenery from '../page/scenery.js';
import { Shape } from '../page/shape.js';
import { airOf } from '../page/sky.js';

const KINDS = Object.entries(scenery).filter(([, kind]) => typeof kind?.[0] === 'function');
const LOOK = { time: 'day', weather: 'clear', sky: '#5d7fa8', horizon: '#c9d3dc', sun: '#fff4e0', ground: '#8a8d92', road: '#3a3d45', line: '#ffffff', glow: '#35e0ff', fog: 0 };
const EYE = { eye: [0, 3, 14], right: [1, 0, 0], up: [0, 1, 0], forward: [0, 0, -1], wide: 0.6, near: 0.1, far: 2000 };

/** A picture of whatever `draw` puts there. */
function pictured(draw, look = LOOK) {
  const studio = new Studio(look, airOf(look));
  const raster = studio.raster(120, 80, EYE);
  draw(studio, raster);
  return studio.develop(raster);
}

test('every ready thing is whole, simpler from far away, and painted by the shared layers', () => {
  assert.equal(KINDS.length, 12);
  for (const [name, [near, far, crease, change, end]] of KINDS) {
    const [close, away] = [near(), far()];
    for (const shape of [close, away]) {
      assert.ok([...shape.points, ...shape.uvs].every(Number.isFinite), name);
      for (const look of shape.looks) assert.ok(Object.values(LAYER).includes(Math.round(look[3] * 255) >> 3), name);
    }
    assert.ok(away.marks.length <= close.marks.length, name);
    assert.ok(near === far || change < end, name);
    assert.ok(close.finish(crease).indices.length > 0, name);
  }
  assert.deepEqual(Object.keys(painters).sort(), Object.keys(LAYER).sort());
});

test('one thing drawn by itself looks like one copy of it', () => {
  for (const [name, kind] of KINDS) {
    const [place, heading, size, tint] = [[1, -2, -8], 0.7, [1.2, 1.1, 0.9], [0.5, 0.3, 0.2, 0.4]];
    const alone = pictured((studio, raster) => studio.drawShape(raster, kind, standing(new Float32Array(16), place, heading, size), tint));
    const item = [0, ...place, heading, ...size, 0, ...tint];
    const copied = pictured((studio, raster) => studio.drawCopies(raster, { it: kind }, { it: packCopies([item], 1, () => 0) }));
    const other = alone.reduce((most, v, i) => Math.max(most, Math.abs(v - copied[i])), 0);
    assert.ok(other <= 2, `${name}: a point differs by ${other}`);
    assert.ok(!alone.equals(pictured(() => {})), `${name}: nothing to see`);
  }
});

test('snow falls on a stand but not on the seats under its roof', () => {
  const look = { ...LOOK, weather: 'snow' };
  const { vertices } = scenery.STAND[0]().finish(scenery.STAND[2]);
  let corners;
  new Studio(look, airOf(look)).drawShape({ draw: (made) => { corners = made; } }, scenery.STAND, standing(new Float32Array(16), [0, 0, 0]), [0.02, 0.02, 0.02, 0]);
  const green = (covered) => Array.from({ length: corners.length / CORNER }, (_, i) => i)
    .filter((i) => (vertices[i * 28 + 15] === COVERED) === covered).map((i) => corners[i * CORNER + 4]);
  assert.ok(green(true).length >= 8);
  assert.ok(Math.max(...green(true)) < 0.1, 'the seats are dark');
  assert.ok(Math.max(...green(false)) > 0.5, 'the roof is white');
});

test('a part is lit by its height above the ground, wherever its own middle is', () => {
  const look = { ...LOOK, time: 'dusk', weather: 'snow' };
  const [foot, hip] = [0, 2].map((high) => pictured((studio, raster) => {
    const leg = () => {
      const shape = new Shape();
      shape.box([0, 1 - high, 0], [0.3, 1, 0.3], skin([0.8, 0.5, 0.4]));
      shape.box([0, 0.1 - high, 0], [0.9, 0.1, 0.9], skin([0.8, 0.5, 0.4]));
      return shape;
    };
    studio.drawShape(raster, [leg, leg, 0.9, 1, 1], standing(new Float32Array(16), [0, high, 8]), [1, 1, 1, 0], 0);
  }, look));
  assert.ok(!foot.equals(pictured(() => {}, look)), 'nothing to see');
  const other = foot.reduce((most, v, i) => Math.max(most, Math.abs(v - hip[i])), 0);
  assert.ok(other <= 1, `a point differs by ${other}`);
});

test('a page carries only the shapes and painters that it names', async () => {
  const bundle = async (text) => {
    const { outputFiles } = await build({ stdin: { contents: text, resolveDir: fileURLToPath(new URL('../page/', import.meta.url)) }, bundle: true, write: false, minify: true, format: 'esm' });
    return outputFiles[0].text.length;
  };
  const shapes = 'import { LAYER, skin } from "./lit.js"; import { Shape } from "./shape.js"; console.log(LAYER, skin, Shape);';
  const less = await bundle(shapes);
  const tree = await bundle(`${shapes} import { TREE } from "./scenery.js"; console.log(TREE);`);
  assert.ok(tree - less < 1200, `a tree adds ${tree - less} bytes`);
  const plain = await bundle('import { plain } from "./painters.js"; console.log(plain);');
  assert.ok(plain < 600, `the plain painter is ${plain} bytes`);
});
