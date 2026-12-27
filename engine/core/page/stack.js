// A stack of square pictures with windows, words and patterns, drawn on small canvases. One texture holds them all,
// so that everything that uses them can be drawn together.

import { random, smoothing } from './gl.js';

export const SIDE = 256;
const FONT = 'Bahnschrift, "DIN Condensed", "Roboto Condensed", "Arial Narrow", sans-serif';

export const css = (r, g, b) => `rgb(${r * 255 | 0},${g * 255 | 0},${b * 255 | 0})`;

function square() {
  const canvas = document.createElement('canvas');
  canvas.width = SIDE; canvas.height = SIDE;
  const g = canvas.getContext('2d', { willReadFrequently: true });
  g.fillStyle = '#fff';
  g.fillRect(0, 0, SIDE, SIDE);
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  return g;
}

/** Writes `text` round (x, y), smaller when it would be wider than `wide`. */
export function fitText(g, text, x, y, wide, size) {
  g.font = `italic 900 ${size}px ${FONT}`;
  // Measured once: measuring is slow on a phone.
  const px = Math.max(8, Math.floor(size * Math.min(1, wide / (g.measureText(text).width || 1))));
  g.font = `italic 900 ${px}px ${FONT}`;
  g.fillText(text, x, y);
}

/** Room for `layers` pictures of SIDE by SIDE. */
function pictureStack(gl, layers) {
  const texture = gl.createTexture();
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texStorage3D(gl.TEXTURE_2D_ARRAY, 9, gl.RGBA8, SIDE, SIDE, layers);
  return texture;
}

/** Draws layer `n`. `paint` draws colour, and gives a function that says how much a place shines by itself, 0 to 1. */
function paintLayer(gl, texture, n, paint) {
  const g = square();
  const shines = paint(g);
  const from = new Uint32Array(g.getImageData(0, 0, SIDE, SIDE).data.buffer);
  const bytes = new Uint8Array(from.length * 4);
  const to = new Uint32Array(bytes.buffer);
  for (let y = 0; y < SIDE; y++) {
    const row = (SIDE - 1 - y) * SIDE; // bottom row first, as WebGL reads it
    for (let x = 0; x < SIDE; x++) to[row + x] = (from[y * SIDE + x] & 0xffffff) | ((shines(x, y) * 255) << 24);
  }
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  gl.texSubImage3D(gl.TEXTURE_2D_ARRAY, 0, 0, 0, n, SIDE, SIDE, 1, gl.RGBA, gl.UNSIGNED_BYTE, bytes);
}

/**
 * Makes a stack from `walls`, a list of [layer, painter] (see painters.js). `words` are names from the game, and `accent`
 * the look's bright colour. `step` is called between parts of the work.
 */
export async function paintStack(gl, walls, words, accent, step) {
  const texture = pictureStack(gl, Math.max(...walls.map(([layer]) => layer)) + 1);
  await step();
  for (let i = 0; i < walls.length; i++) {
    const [layer, painter] = walls[i];
    paintLayer(gl, texture, layer, (g) => painter(g, random(layer * 977 + 5), words, accent));
    if (i % 3 === 2) await step();
  }
  gl.activeTexture(gl.TEXTURE7);
  gl.bindTexture(gl.TEXTURE_2D_ARRAY, texture);
  smoothing(gl, gl.TEXTURE_2D_ARRAY, { sharp: 2 });
  return texture;
}
