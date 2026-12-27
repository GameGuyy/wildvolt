// Holds the picture: makes it in steps, draws each frame, and makes it again
// when a phone takes it away.

import { roadAir } from './air.js';
import * as art from './art.js';
import { groundPicture, reflectPicture, skyPicture } from '../../../core/page/bake.js';
import { farPicture } from '../../../core/page/far.js';
import { finishStack } from '../../../core/page/stack.js';
import { FRAME_FLOATS, PICTURE_PLACES, hashText, useTexture, viewMatrix } from '../../../core/page/gl.js';
import { drawSky, fillFrame, makeSkyShapes, startSkyPrograms } from '../../../core/page/sky.js';
import { drawCars, makeCar, makeWheels, startCarPrograms } from './cars.js';
import { pipesOf } from './carshape.js';
import { buildLand, landMesh, placeOf } from './land.js';
import { drawGround, drawRoads, makeWorld, startWorldPrograms } from './world.js';
import { drawProps, placeProps, propMeshes, startPropPrograms } from './scenery.js';
import { Effects, startEffectPrograms } from '../../../core/page/effects.js';
import { LEVELS } from '../../../core/page/quality.js';

const LAMP_SHINE = [-2.3, 7.6, 0, 1.9];
const SIGN_SHINE = [-5.2, 8, 0, 5];
const LAMP_TONE = [1, 0.72, 0.4];

export class Stage {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.view = new Float32Array(16);
    this.frame = new Float32Array(FRAME_FLOATS);
    this.stats = { calls: 0, triangles: 0 };
    this.world = null;
    this.ready = false;
  }

  open() {
    this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    return Boolean(this.gl);
  }

  /** What every race shares. `step` is called between parts of the work. */
  async prepare(step) {
    const { gl, game } = this;
    this.look = null; this.world = null;
    this.props = {};
    const waiting = [startSkyPrograms, startCarPrograms, startWorldPrograms, startPropPrograms, startEffectPrograms].map((start) => start(gl));
    const baking = art.startArtPrograms(gl);
    await step();
    this.bake = baking();
    this.road = art.roadPicture(gl, this.bake);
    this.ground = groundPicture(gl, this.bake);
    await step();
    this.garage = [];
    for (let i = 0; i < game.cars.length; i++) {
      this.garage.push({ ...makeCar(gl, game.cars[i], (hashText(game.cars[i].name) % 98) + 1), pipes: pipesOf(game.cars[i]) });
      await step();
    }
    this.wheels = makeWheels(gl);
    this.sky = makeSkyShapes(gl);
    if (this.effects) this.effects.remake(gl);
    else this.effects = new Effects(gl);
    this.numbers = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.numbers);
    gl.bufferData(gl.UNIFORM_BUFFER, FRAME_FLOATS * 4, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.numbers);
    this.programs = Object.assign({}, ...waiting.map((ready) => ready()));
    await step();
    if (gl.isContextLost()) throw new Error('lost');
    const wrong = gl.getError();
    if (wrong) throw new Error(`drawing refused (${wrong})`);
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
    propMeshes(gl, this.props, Object.keys(placed.packed));
    this.world = { name, parts, placed, place, track };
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
      walls: art.wallStack(gl),
    };
    await step();
    const names = Object.keys(art.LAYER);
    for (let i = 0; i < names.length; i++) {
      art.wallLayer(gl, this.look.walls, names[i], words, look.glow);
      if (i % 3 === 2) await step();
    }
    finishStack(gl, this.look.walls);
    if (old) for (const key of ['sky', 'reflect', 'strip', 'walls']) gl.deleteTexture(old[key]);
    this.farTone = place.far === 'city' ? [0.34, 0.36, 0.44] : this.air.ground.map((v) => v * 1.1 + 0.05);
    await step();
  }

  /** Asks the graphics chip to finish, so that waiting for it counts as loading. */
  settle() { this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4)); }

  resize(width, height) {
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  /** `scene`: camera, views, time, dt, blur, rush, velocity, and floor, the height of the road. */
  draw(scene, level) {
    const { gl, programs, air, world, look, canvas, view, stats, effects } = this;
    const { camera } = scene;
    const keep = LEVELS[level];
    stats.calls = 0; stats.triangles = 0;
    viewMatrix(view, camera, canvas.width / canvas.height);
    fillFrame(this.frame, view, camera.eye, scene.time, air, scene.blur, world.parts.lampGap);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.numbers);
    gl.bufferData(gl.UNIFORM_BUFFER, this.frame, gl.DYNAMIC_DRAW);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
    useTexture(gl, PICTURE_PLACES.uOwnArt, this.road);
    useTexture(gl, PICTURE_PLACES.uGroundArt, this.ground);
    useTexture(gl, PICTURE_PLACES.uWalls, look.walls, gl.TEXTURE_2D_ARRAY);
    useTexture(gl, PICTURE_PLACES.uReflect, look.reflect);
    useTexture(gl, PICTURE_PLACES.uSkyArt, look.sky);
    useTexture(gl, PICTURE_PLACES.uFar, look.strip);

    drawCars(gl, programs, this.garage, this.wheels, scene.views, keep.detail, stats);
    drawRoads(gl, programs, world.parts, air, view, camera.eye, 1500 * keep.reach, stats);
    drawProps(gl, programs.prop.program, this.props, world.placed, view, camera.eye, keep.reach, stats);
    drawGround(gl, programs, world.parts, air, world.place.paved, view, stats);
    drawSky(gl, programs, this.sky, this.farTone, keep.far, stats);
    effects.drawGround(gl, programs, stats);
    if (keep.shine && air.night > 0.2) {
      gl.blendFunc(gl.ONE, gl.ONE);
      if (air.lamps > 0) effects.drawShine(gl, programs, this.props.lamp, LAMP_SHINE, LAMP_TONE, false, scene.floor, stats);
      if (world.placed.packed.neonHouse) effects.drawShine(gl, programs, this.props.neonHouse, SIGN_SHINE, LAMP_TONE, true, scene.floor, stats);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    }
    effects.drawPuffs(gl, programs, stats);
    effects.drawAir(gl, programs, this.weather(), camera.forward, scene.velocity, scene.dt, scene.rush, keep.rain, 1 - air.night * 0.45, stats);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
  }

  weather() { return this.game.looks[this.look.name].weather; }
}
