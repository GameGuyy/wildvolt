// Holds the picture on the screen: opens it, sends the numbers that every shader reads, and starts each frame.
// A section extends it with `prepare`, `enter` and `draw`; engine/sections/README.md says what they must do.

import { FRAME_FLOATS, viewMatrix } from './gl.js';
import { fillFrame } from './sky.js';

export class Stage {
  constructor(canvas, game) {
    this.canvas = canvas;
    this.game = game;
    this.view = new Float32Array(16);
    this.frame = new Float32Array(FRAME_FLOATS);
    this.stats = { calls: 0, triangles: 0 };
    this.world = null; // the place that is there now
    this.ready = false;
  }

  open() {
    this.gl = this.canvas.getContext('webgl2', { alpha: false, antialias: true, powerPreference: 'high-performance' });
    return Boolean(this.gl);
  }

  /** Makes room for the numbers that every shader reads. Call it once in `prepare`. */
  makeNumbers() {
    const { gl } = this;
    this.numbers = gl.createBuffer();
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.numbers);
    gl.bufferData(gl.UNIFORM_BUFFER, FRAME_FLOATS * 4, gl.DYNAMIC_DRAW);
    gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, this.numbers);
  }

  /** Throws when the graphics chip refused anything so far. The last thing in `prepare`. */
  check() {
    const { gl } = this;
    if (gl.isContextLost()) throw new Error('lost');
    const wrong = gl.getError();
    if (wrong) throw new Error(`drawing refused (${wrong})`);
  }

  /** Asks the graphics chip to finish, so that waiting for it counts as loading. */
  settle() { this.gl.readPixels(0, 0, 1, 1, this.gl.RGBA, this.gl.UNSIGNED_BYTE, new Uint8Array(4)); }

  resize(width, height) {
    if (this.canvas.width !== width) this.canvas.width = width;
    if (this.canvas.height !== height) this.canvas.height = height;
  }

  /** Sends the numbers of a frame. `one` and `two` are the section's own, as in `fillFrame`. */
  send(camera, time, air, one, two) {
    const { gl } = this;
    fillFrame(this.frame, this.view, camera.eye, time, air, one, two);
    gl.bindBuffer(gl.UNIFORM_BUFFER, this.numbers);
    gl.bufferData(gl.UNIFORM_BUFFER, this.frame, gl.DYNAMIC_DRAW);
  }

  /** Starts a frame: clears the picture and sends the numbers, given as for `send`. */
  begin(...all) {
    const { gl, canvas, view, stats } = this;
    stats.calls = 0; stats.triangles = 0;
    viewMatrix(view, all[0], canvas.width / canvas.height);
    this.send(...all);
    gl.viewport(0, 0, canvas.width, canvas.height);
    gl.enable(gl.DEPTH_TEST);
    gl.enable(gl.CULL_FACE);
    gl.disable(gl.BLEND);
    gl.depthMask(true);
    gl.depthFunc(gl.LEQUAL);
    gl.clear(gl.DEPTH_BUFFER_BIT | gl.COLOR_BUFFER_BIT);
  }
}
