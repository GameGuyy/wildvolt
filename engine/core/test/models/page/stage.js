// Draws people and animals on a plain field, as the stage of a section would.
import { BAKED, skyPicture } from '../../../page/bake.js';
import { Effects, startEffectPrograms } from '../../../page/effects.js';
import { PICTURE_PLACES, startPrograms, useTexture } from '../../../page/gl.js';
import { LAYER, drawShape, makeShape, skin, standing, startShapeProgram } from '../../../page/lit.js';
import { Cast, atPoint, stand, startModelPrograms } from '../../../page/models.js';
import { plain } from '../../../page/painters.js';
import { ball } from '../../../page/scenery.js';
import { Shape } from '../../../page/shape.js';
import { airOf, drawSky, makeSkyShapes, startSkyPrograms } from '../../../page/sky.js';
import { paintStack } from '../../../page/stack.js';
import { Stage } from '../../../page/stage.js';

const shaped = (draw) => [() => { const shape = new Shape(); draw(shape); return shape; }, null, 0.4];
const FIELD = shaped((s) => s.quad([-60, 0, -60], [60, 0, -60], [60, 0, 60], [-60, 0, 60], skin([1, 1, 1], { tint: true })));
/** What the runner holds up: a ball on a short stick. */
export const RATTLE = shaped((s) => {
  s.box([0, 0, 0], [0.014, 0.11, 0.014], skin([0.9, 0.86, 0.76]), { open: false });
  ball(s, [0, 0.18, 0], [0.085, 0.085, 0.085], 10, 7, skin([0.95, 0.35, 0.3]), 1, 0);
});

const AFAR = [1e4, 0, 0];

export class FieldStage extends Stage {
  constructor(canvas, game) {
    super(canvas, game);
    this.cast = new Cast();
    this.place = new Float32Array(16);
    this.held = new Float32Array(16);
  }

  async prepare(step) {
    const { gl } = this;
    this.world = null;
    const waiting = [startSkyPrograms, startShapeProgram, startEffectPrograms, startModelPrograms].map((start) => start(gl));
    const baking = startPrograms(gl, BAKED);
    await step();
    this.bake = baking();
    [this.field, this.rattle] = [FIELD, RATTLE].map((kind) => makeShape(gl, kind));
    this.walls = await paintStack(gl, [[LAYER.plain, plain]], [], '', step);
    this.sky = makeSkyShapes(gl);
    this.effects = new Effects(gl);
    this.cast.prepare(gl);
    this.makeNumbers();
    this.programs = Object.assign({}, ...waiting.map((ready) => ready()));
    await step();
    this.check();
  }

  async enter(name) {
    if (this.world?.name === name) return;
    const { gl, game } = this;
    if (this.world) gl.deleteTexture(this.world.sky);
    this.air = airOf(game.looks[name]);
    this.world = { name, sky: skyPicture(gl, this.bake, this.air) };
    this.ready = true;
  }

  /** `actors`: { figure, mover, at, turn and what else `stand` takes, tint, holds }. `crowd` draws it as if it were far away; `bare` is a colour in place of the field and the sky. */
  draw({ camera, time, actors, bare, air = this.air }, level) {
    const { gl, programs, stats, cast, effects } = this;
    gl.clearColor(...(bare ?? [0, 0, 0]), 1);
    this.begin(camera, time, air);
    useTexture(gl, PICTURE_PLACES.uSkyArt, this.world.sky);
    useTexture(gl, PICTURE_PLACES.uWalls, this.walls, gl.TEXTURE_2D_ARRAY);
    if (!bare) drawShape(gl, programs.one, this.field, standing(this.place, [0, 0, 0]), [...air.ground, 0], stats);
    effects.begin();
    for (const { figure, mover, at, tint, holds, crowd, ...how } of actors) {
      stand(this.place, at, how);
      cast.draw(programs, figure, this.place, mover, crowd ? AFAR : camera.eye, level, stats, tint);
      const [, , low] = figure.levels[0].low;
      const [wide, high, long] = figure.levels[0].high;
      effects.spot(0, [at[0], 0, at[2]], [0, 1, 0], 0.01, 0, [Math.cos(how.turn ?? 0), 0, Math.sin(how.turn ?? 0)], wide * 0.9, [Math.sin(how.turn ?? 0), 0, -Math.cos(how.turn ?? 0)],
        Math.max(wide, (long - low) * 0.55), 0, 0, 0, 0.6 * Math.max(0, 1 - at[1] / high));
      if (holds) drawShape(gl, programs.one, this.rattle, atPoint(this.held, this.place, mover, holds), [1, 1, 1, 0], stats);
    }
    if (!bare) drawSky(gl, programs, this.sky, [0, 0, 0], 0, stats);
    effects.drawGround(gl, programs, stats);
  }
}
