// Draws the lantern, the pier and the sky.
import { BAKED, skyPicture } from '../../../core/page/bake.js';
import { FRAME, PICTURE_PLACES, makeMesh, startPrograms, useTexture } from '../../../core/page/gl.js';
import { SHAPE_PARTS } from '../../../core/page/shape.js';
import { airOf, drawSky, makeSkyShapes, startSkyPrograms } from '../../../core/page/sky.js';
import { Stage } from '../../../core/page/stage.js';
import { lantern, pier } from './shapes.js';

const VERTEX = `${FRAME}
layout(location=0) in vec3 aAt;
layout(location=1) in vec4 aNormal;
layout(location=2) in vec4 aLook;
uniform vec4 uPlace; // where it is, how bright it glows
out mediump vec3 vColour;
void main() {
  // A shape's z looks forward, and that of the world backward.
  vec3 p = aAt * vec3(1., 1., -1.) + uPlace.xyz;
  vec3 n = normalize(aNormal.xyz * vec3(1., 1., -1.));
  vec3 lit = mix(uGnd.rgb, uAmb.rgb, n.y * .5 + .5) + uSunCol.rgb * max(dot(n, uSun.xyz), 0.);
  vec4 haze = hazeAt(p);
  vColour = show(mix(aLook.rgb * aLook.rgb * lit + uGlow.rgb * aLook.a * uPlace.w, haze.rgb, haze.a));
  gl_Position = uView * vec4(p, 1.);
}`;
const FRAGMENT = `#version 300 es
in mediump vec3 vColour;
out mediump vec4 outColor;
void main() { outColor = vec4(vColour, 1.); }`;

export class LanternStage extends Stage {
  async prepare(step) {
    const { gl } = this;
    this.world = null;
    const waiting = [startSkyPrograms(gl), startPrograms(gl, { thing: [VERTEX, FRAGMENT] })];
    const baking = startPrograms(gl, BAKED);
    await step();
    this.bake = baking();
    this.things = [lantern(), pier()].map((shape) => makeMesh(gl, shape.finish(0.7), SHAPE_PARTS));
    this.sky = makeSkyShapes(gl);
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
    const { gl, programs: { thing }, stats } = this;
    this.begin(camera, time, this.air);
    useTexture(gl, PICTURE_PLACES.uSkyArt, this.world.sky);
    gl.useProgram(thing.program);
    this.things.forEach((mesh, i) => {
      gl.uniform4f(thing.at.uPlace, ...(i ? [0, 0, 0, 0] : [...place, bright]));
      gl.bindVertexArray(mesh.vao);
      gl.drawElements(gl.TRIANGLES, mesh.count, mesh.type, 0);
      stats.calls++; stats.triangles += mesh.count / 3;
    });
    drawSky(gl, this.programs, this.sky, [0, 0, 0], 0, stats);
  }
}
