// The picture of a race: makes everything it is drawn with in steps, dresses a
// track in its look, and draws each frame.

import { roadAir } from './air.js';
import * as art from './art.js';
import { groundPicture, reflectPicture, skyPicture } from '../../../core/page/bake.js';
import { copyMeshes, drawCopies } from '../../../core/page/copies.js';
import { farPicture } from '../../../core/page/far.js';
import { Stage } from '../../../core/page/stage.js';
import { paintStack } from '../../../core/page/stack.js';
import { PICTURE_PLACES, hashText, useTexture } from '../../../core/page/gl.js';
import { startCopyProgram } from '../../../core/page/lit.js';
import { drawSky, makeSkyShapes, startSkyPrograms } from '../../../core/page/sky.js';
import { drawVehicles, glowLamps, makeVehicle, startVehiclePrograms } from './garage.js';
import { buildLand, landMesh, placeOf } from './land.js';
import { drawGround, drawRoads, makeWorld, startWorldPrograms } from './world.js';
import { cheer, placeProps } from './scenery.js';
import { PROPS } from './props.js';
import { MOST_CARS } from './racers.js';
import { drawShine, startShineProgram } from './shine.js';
import { makeWheels } from './wheels.js';
import { Effects, startEffectPrograms } from '../../../core/page/effects.js';
import { LEVELS } from '../../../core/page/quality.js';

const LAMP_SHINE = [-2.3, 7.6, 0, 1.9];
const SIGN_SHINE = [-5.2, 8, 0, 5];
const LAMP_TONE = [1, 0.72, 0.4];

export class RaceStage extends Stage {
  /** What every race shares. `step` is called between parts of the work. */
  async prepare(step) {
    const { gl, game } = this;
    this.look = null; this.world = null;
    this.props = {};
    const waiting = [startSkyPrograms, startVehiclePrograms, startWorldPrograms, startCopyProgram, startEffectPrograms, startShineProgram].map((start) => start(gl));
    const baking = art.startArtPrograms(gl);
    await step();
    this.bake = baking();
    this.road = art.roadPicture(gl, this.bake);
    this.ground = groundPicture(gl, this.bake);
    await step();
    this.garage = [];
    for (let i = 0; i < game.cars.length; i++) {
      this.garage.push(makeVehicle(gl, game.cars[i]));
      await step();
    }
    this.own = '';
    this.wheels = makeWheels(gl, MOST_CARS * Math.max(...this.garage.map(({ wheels }) => wheels.length)));
    this.sky = makeSkyShapes(gl);
    if (this.effects) this.effects.remake(gl);
    else this.effects = new Effects(gl);
    this.makeNumbers();
    this.programs = Object.assign({}, ...waiting.map((ready) => ready()));
    await step();
    this.check();
  }

  /** Makes the player's car as its upgrades have it, and gives its place in the garage: after all others. */
  grown(index, steps) {
    const { gl, game, garage } = this;
    const place = game.cars.length;
    const own = `${index} ${Object.values(steps)}`;
    if (own === this.own) return place;
    this.own = own;
    for (const mesh of [garage[place]?.near, garage[place]?.far]) mesh?.free();
    garage[place] = makeVehicle(gl, game.cars[index], steps, garage[index]);
    return place;
  }

  /** Makes the place for a track. Does nothing when it is already there. */
  async enter(track, name, step) {
    const { gl, game } = this;
    const def = game.tracks.find((t) => t.name === name);
    if (this.world?.name === name) return;
    this.ready = false;
    const look = game.looks[def.look];
    const seed = hashText(name);
    const place = placeOf(track);
    if (this.look?.name !== def.look || this.look.far !== place.far) await this.dress(def.look, look, place, seed, step);
    this.world?.parts.free();
    const land = buildLand(track, place, seed);
    await step();
    const parts = makeWorld(gl, track, land, landMesh(land));
    await step();
    const placed = placeProps(track, look, this.air, land, seed);
    await step();
    copyMeshes(gl, this.props, PROPS, Object.keys(placed.packed));
    this.world = { name, parts, placed, place };
    this.effects.clear();
    await step();
    this.ready = true;
  }

  async dress(name, look, place, seed, step) {
    const { gl, game } = this;
    this.air = roadAir(look);
    const old = this.look;
    const words = [game.title, ...game.cars.map((car) => car.name), ...game.races.map((race) => race.name)];
    this.look = {
      name, far: place.far,
      sky: skyPicture(gl, this.bake, this.air),
      reflect: reflectPicture(gl, this.bake, this.air, place.far === 'city'),
      strip: farPicture(gl, place.far, seed),
    };
    this.look.walls = await paintStack(gl, art.WALLS, words, look.glow, step);
    if (old) for (const key of ['sky', 'reflect', 'strip', 'walls']) gl.deleteTexture(old[key]);
    this.farTone = place.far === 'city' ? [0.34, 0.36, 0.44] : this.air.ground.map((v) => v * 1.1 + 0.05);
    await step();
  }

  /** `lit`: the light on one car alone in the dark, as `air`, with that of everything else as `round`. `scene`: camera, views, time, dt, blur, rush, velocity, and floor, the height of the road. */
  draw(scene, level) {
    const { gl, programs, lit, world, look, view, stats, effects } = this;
    const air = lit ?? this.air;
    const { camera } = scene;
    const keep = LEVELS[level];
    this.begin(camera, scene.time, air, scene.blur, world.parts.lampGap);
    useTexture(gl, PICTURE_PLACES.uOwnArt, this.road);
    useTexture(gl, PICTURE_PLACES.uGroundArt, this.ground);
    useTexture(gl, PICTURE_PLACES.uWalls, look.walls, gl.TEXTURE_2D_ARRAY);
    useTexture(gl, PICTURE_PLACES.uReflect, look.reflect);
    useTexture(gl, PICTURE_PLACES.uSkyArt, look.sky);
    useTexture(gl, PICTURE_PLACES.uFar, look.strip);

    drawVehicles(gl, programs, this.garage, this.wheels, scene.views, keep.detail, stats);
    if (lit) this.send(camera, scene.time, lit.round, scene.blur, world.parts.lampGap);
    drawRoads(gl, programs, world.parts, air, view, camera.eye, 1500 * keep.reach, stats);
    if (!lit) drawCopies(gl, programs.copies.program, this.props, world.placed, view, camera.eye, keep.reach, stats, cheer, scene.views);
    drawGround(gl, programs, world.parts, air, world.place.paved, view, stats);
    if (!lit) drawSky(gl, programs, this.sky, this.farTone, keep.far, stats);
    if (keep.shine) glowLamps(effects, this.garage, scene.views, camera.eye, air.night);
    effects.drawGround(gl, programs, stats);
    if (keep.shine && air.night > 0.2 && !lit) {
      gl.blendFunc(gl.ONE, gl.ONE);
      if (air.lamps > 0) drawShine(gl, programs, this.props.lamp, LAMP_SHINE, LAMP_TONE, false, scene.floor, stats);
      if (world.placed.packed.neonHouse) drawShine(gl, programs, this.props.neonHouse, SIGN_SHINE, LAMP_TONE, true, scene.floor, stats);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    effects.drawPuffs(gl, programs, stats);
    effects.drawAir(gl, programs, this.weather(), camera.forward, scene.velocity, scene.dt, scene.rush, scene.views[0].roof ? 0 : keep.rain, 1 - air.night * 0.45, stats);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  weather() { return this.game.looks[this.look.name].weather; }
}
