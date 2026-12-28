// The vehicles of a game as they are drawn. How a shape is made and painted stands in a file of its own, which is in the
// page only when the game has such a vehicle: everything else goes through the table SHAPES.

import { makeMesh, makePicture, startPrograms } from '../../../core/page/gl.js';
import { SHAPE_PARTS } from '../../../core/page/shape.js';
import { madeOf } from '../uses.mjs';
import { CAR } from './carbody.js';
import { WHEEL_SHADERS, addWheels, drawWheels } from './wheels.js';

/**
 * What a vehicle can be made of. A new shape is a file with the marks `[shape:<name>]` round it, a line here with the same
 * marks, and a line in `madeOf` of uses.mjs. page/parts.js is to be the shape `parts`. A shape is { shaders, make, dress, art }:
 *
 * - `make(car, steps)` gives the garage item of a vehicle, without a graphics chip, since the kit draws from it too. `car` is
 *   the block as compiled. `steps` are the player's upgrades, `{ engine, tyres, nitro }` from 0 on, and undefined without
 *   any; a shape that does not grow makes the same again. The item is
 *   - `near`, `far`: a Shape of core/page/shape.js each, in metres, x right, y up, z ahead, the ground at 0. They are smoothed by CREASE;
 *   - `wheels`: what wheels.js draws, see `addWheels`. `[]` when it has none or draws them itself;
 *   - `contacts`: `{ x, z, wide }`, at most 4, where it touches the road: marks, smoke and spray start there. `wide` is half of it;
 *   - `pipes`: `[x, y, z]` of each place where the second button's flame comes out, or `[]`;
 *   - `lamps`: `{ nose, tail }`, each `[x, y, z, half the width of its glow]`, for the right one of two; null when it has none;
 *   - `box`: `rideOf(car)`, of which `wide`, `long` and `tall` say how much room it takes;
 *   - `paint`: its colour as light, for the glow and wherever a twin has another;
 *   - and whatever its own `dress` and the kit's picture of it want to know.
 * - `shaders`: [vertex, fragment]. Each frame `uRight`, `uUp`, `uForward` and `uPos` are sent to them. A corner has the four
 *   numbers of SHAPE_PARTS; the fifth of its look, 0 to 127, is free: the joint of a part.
 * - `dress(gl, at, item, view)` sends the rest, for a program that is in use: colours, poses, pictures. It makes no garbage.
 *   `view` is what racers.js keeps of a vehicle in the race.
 * - `art`: `{ size, draw(g, car) }` for a picture on the paint, which is then `item.picture`. Optional.
 *
 * The kit has a line for each shape as well: SURFACES in kit/scene.mjs.
 */
export const SHAPES = {
  '[shape:car': 0,
  car: CAR,
  ']shape:car': 0,
};

/** Edges flatter than this, as the cosine of the angle, look round. */
export const CREASE = { near: 0.78, far: 0.6 };

/** What a vehicle looks like, and its `shape`. */
export function itemOf(car, steps) {
  const shape = madeOf(car);
  return { shape, ...SHAPES[shape].make(car, steps) };
}

export const startVehiclePrograms = (gl) => startPrograms(gl, { ...Object.fromEntries(Object.entries(SHAPES).map(([shape, { shaders }]) => [shape, shaders])), wheel: WHEEL_SHADERS });

/** The same with its meshes and its picture ready to draw. `usual` is this vehicle without upgrades: both have one picture. */
export function makeVehicle(gl, car, steps, usual) {
  const item = itemOf(car, steps);
  for (const [side, crease] of Object.entries(CREASE)) item[side] = makeMesh(gl, item[side].finish(crease), SHAPE_PARTS);
  const { art } = SHAPES[item.shape];
  item.picture = usual ? usual.picture : art && pictureOf(gl, art, car);
  return item;
}

function pictureOf(gl, { size, draw }, car) {
  const canvas = document.createElement('canvas');
  [canvas.width, canvas.height] = size;
  draw(canvas.getContext('2d', { willReadFrequently: true }), car);
  return makePicture(gl, canvas, { wrap: 'none', sharp: 2 });
}

/**
 * Draws every vehicle in `views` whose `shown` is true. A view holds pos, right,
 * up, forward (the body), base right, up and forward (the wheels), and how the
 * vehicle is doing. `detail` is how far away the full model is still used.
 */
export function drawVehicles(gl, programs, garage, wheels, views, detail, stats) {
  let now = '';
  wheels.near.count = 0;
  wheels.far.count = 0;
  for (let i = 0; i < views.length; i++) {
    const view = views[i];
    if (!view.shown) continue;
    const item = garage[view.car];
    const near = view.far < detail;
    const mesh = near ? item.near : item.far;
    const { program, at } = programs[item.shape];
    if (item.shape !== now) { now = item.shape; gl.useProgram(program); }
    gl.uniform3fv(at.uRight, view.right);
    gl.uniform3fv(at.uUp, view.up);
    gl.uniform3fv(at.uForward, view.forward);
    gl.uniform3fv(at.uPos, view.pos);
    SHAPES[now].dress(gl, at, item, view);
    gl.bindVertexArray(mesh.vao);
    gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
    stats.calls++;
    stats.triangles += mesh.count / 3;
    if (view.far < detail * 6) addWheels(near ? wheels.near : wheels.far, item.wheels, view);
  }
  drawWheels(gl, programs.wheel, wheels, stats);
}

/**
 * The glow of the lamps, seen from before or behind the vehicle they belong to. It
 * grows with distance, so that a rival far ahead is still two red lamps.
 */
export function glowLamps(effects, garage, views, eye, night) {
  for (let i = 0; i < views.length; i++) {
    const view = views[i];
    if (!view.shown || view.far > 420) continue;
    const { pos, right, up, forward, far } = view;
    const { paint, lamps } = garage[view.car];
    if (!lamps) continue;
    const [r, g, b] = view.paint ?? paint;
    // From -1, right behind the car, to 1, right before it.
    const facing = ((eye[0] - pos[0]) * forward[0] + (eye[1] - pos[1]) * forward[1] + (eye[2] - pos[2]) * forward[2]) / Math.max(far, 1);
    const ahead = facing > 0;
    const [x, y, z, wide] = ahead ? lamps.nose : lamps.tail;
    const seen = Math.min(1, Math.max(0, Math.abs(facing) * 1.7 - 0.35));
    const power = seen * (ahead ? (0.06 + view.lamps * 0.4) * (r + g + b > 1.6 ? 0.3 : 1) : // white paint would drown the lamps
      0.05 + view.lamps * 0.2 + view.brake * 0.6);
    if (power < 0.02) continue;
    const size = (ahead ? 0.2 + view.lamps * 0.16 : 0.13 + view.brake * 0.12) * (1 + night * 0.35) * (1 + far * 0.005);
    const near = 0.3 / Math.max(far, 1); // clear of the body
    // Upright before the eye.
    for (let a = 0; a < 3; a++) {
      const [b, c] = [(a + 1) % 3, (a + 2) % 3];
      tall3[a] = right[b] * (pos[c] - eye[c]) - right[c] * (pos[b] - eye[b]);
    }
    const long = Math.hypot(tall3[0], tall3[1], tall3[2]) || 1;
    for (let a = 0; a < 3; a++) tall3[a] /= long;
    for (let side = -1; side < 2; side += 2) {
      for (let a = 0; a < 3; a++) {
        const lamp = pos[a] + right[a] * x * side + up[a] * y + forward[a] * z;
        at3[a] = lamp + (eye[a] - lamp) * near;
      }
      if (ahead) effects.glow(at3, right, tall3, wide, size, 0.85 * power, 0.9 * power, power);
      else effects.glow(at3, right, tall3, wide, size, power, 0.05 * power + view.brake * power * 0.12, 0.03 * power + view.brake * power * 0.06);
    }
  }
}
const at3 = [0, 0, 0];
const tall3 = [0, 0, 0];
