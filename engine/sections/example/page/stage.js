// Draws the lantern, the pier, the trees and the sky.
import { BAKED, skyPicture } from '../../../core/page/bake.js';
import { copyMeshes, drawCopies } from '../../../core/page/copies.js';
import { PICTURE_PLACES, startPrograms, useTexture } from '../../../core/page/gl.js';
import { LAYER, drawShape, makeShape, standing, startCopyProgram, startShapeProgram } from '../../../core/page/lit.js';
import { plain } from '../../../core/page/painters.js';
import { airOf, drawSky, makeSkyShapes, startSkyPrograms } from '../../../core/page/sky.js';
import { paintStack } from '../../../core/page/stack.js';
import { Stage } from '../../../core/page/stage.js';
import { LANTERN, MANY, PIER, PIER_AT, placeTrees, toneOf } from './shapes.js';

const WHITE = [1, 1, 1, 0];

export class LanternStage extends Stage {
  async prepare(step) {
    const { gl } = this;
    this.world = null;
    const waiting = [startSkyPrograms, startShapeProgram, startCopyProgram].map((start) => start(gl));
    const baking = startPrograms(gl, BAKED);
    await step();
    this.bake = baking();
    [this.lantern, this.pier] = [LANTERN, PIER].map((kind) => makeShape(gl, kind));
    this.trees = placeTrees();
    this.many = copyMeshes(gl, {}, MANY, Object.keys(this.trees.packed));
    this.walls = await paintStack(gl, [[LAYER.plain, plain]], [], '', step);
    this.sky = makeSkyShapes(gl);
    this.place = new Float32Array(16);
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

  /** `scene`: camera, time, the place of the lantern, and how bright it is. */
  draw({ camera, time, place, bright }) {
    const { gl, programs, stats } = this;
    this.begin(camera, time, this.air);
    useTexture(gl, PICTURE_PLACES.uSkyArt, this.world.sky);
    useTexture(gl, PICTURE_PLACES.uWalls, this.walls, gl.TEXTURE_2D_ARRAY);
    drawShape(gl, programs.one, this.lantern, standing(this.place, place), toneOf(this.air.glow, bright), stats, PIER_AT[1]);
    drawShape(gl, programs.one, this.pier, standing(this.place, PIER_AT), WHITE, stats);
    drawCopies(gl, programs.copies.program, this.many, this.trees, this.view, camera.eye, 1, stats);
    drawSky(gl, programs, this.sky, [0, 0, 0], 0, stats);
  }
}
