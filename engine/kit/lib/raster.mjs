// Draws triangles in plain JavaScript, so that pictures of a game can be made on any computer without a browser.

/** Numbers for each corner: place (3), colour (3), place on the pattern (2), glow, kind of surface. */
export const CORNER = 10;
const NEAR = 0.25;

/**
 * A picture of light with its depth. `shade(raster, at, kind, u, v, r, g, b, glow, far)` writes the light of one point
 * into `raster.light` from `at` on; `far` is metres ahead of the eye.
 */
export class Raster {
  constructor(width, height, shade) {
    this.width = width;
    this.height = height;
    this.shade = shade;
    /** 1 / metres ahead; 0 where nothing is. */
    this.depth = new Float32Array(width * height);
    this.light = new Float32Array(width * height * 3);
    this.seen = new Float64Array(3 * 4096);
    this.cut = Array.from({ length: 4 }, () => new Float64Array(CORNER));
  }

  /** `camera` has eye, right, up, forward and wide: half the height of the view one metre ahead. */
  look(camera) {
    this.camera = camera;
    this.zoom = this.height / 2 / camera.wide;
    this.depth.fill(0);
    this.light.fill(0);
  }

  /** Draws a mesh of places in the world. `solid` leaves out the triangles seen from behind. */
  draw(corners, indices, count = indices.length, solid = false) {
    const { eye, right, up, forward } = this.camera;
    const total = corners.length / CORNER;
    if (this.seen.length < total * 3) this.seen = new Float64Array(total * 3);
    const { seen } = this;
    for (let i = 0, c = 0, o = 0; i < total; i++, c += CORNER, o += 3) {
      const x = corners[c] - eye[0], y = corners[c + 1] - eye[1], z = corners[c + 2] - eye[2];
      seen[o] = x * right[0] + y * right[1] + z * right[2];
      seen[o + 1] = x * up[0] + y * up[1] + z * up[2];
      seen[o + 2] = x * forward[0] + y * forward[1] + z * forward[2];
    }
    for (let i = 0; i < count; i += 3) {
      const a = indices[i], b = indices[i + 1], c = indices[i + 2];
      const before = (seen[a * 3 + 2] > NEAR ? 1 : 0) + (seen[b * 3 + 2] > NEAR ? 1 : 0) + (seen[c * 3 + 2] > NEAR ? 1 : 0);
      if (before === 3) this.fill(corners, a * CORNER, seen, a * 3, corners, b * CORNER, seen, b * 3, corners, c * CORNER, seen, c * 3, solid);
      else if (before) this.clip(corners, [a, b, c], solid);
    }
  }

  /** Cuts off what is behind the eye. */
  clip(corners, triangle, solid) {
    const { seen, cut } = this;
    let n = 0;
    for (let k = 0; k < 3; k++) {
      const [a, b] = [triangle[k], triangle[(k + 1) % 3]];
      const [za, zb] = [seen[a * 3 + 2], seen[b * 3 + 2]];
      const put = (t) => {
        const out = cut[n++];
        for (let i = 0; i < CORNER; i++) out[i] = corners[a * CORNER + i] + (corners[b * CORNER + i] - corners[a * CORNER + i]) * t;
        for (let i = 0; i < 3; i++) out[i] = seen[a * 3 + i] + (seen[b * 3 + i] - seen[a * 3 + i]) * t;
      };
      if (za > NEAR) put(0);
      if ((za > NEAR) !== (zb > NEAR)) put((NEAR * 1.0001 - za) / (zb - za));
    }
    for (let k = 1; k < n - 1; k++) this.fill(cut[0], 0, cut[0], 0, cut[k], 0, cut[k], 0, cut[k + 1], 0, cut[k + 1], 0, solid);
  }

  fill(A, a, P, p, B, b, Q, q, C, c, R, r, solid) {
    const { width, height, zoom, depth, shade } = this;
    const wa = 1 / P[p + 2], wb = 1 / Q[q + 2], wc = 1 / R[r + 2];
    const ax = width / 2 + P[p] * wa * zoom, ay = height / 2 - P[p + 1] * wa * zoom;
    const bx = width / 2 + Q[q] * wb * zoom, by = height / 2 - Q[q + 1] * wb * zoom;
    const cx = width / 2 + R[r] * wc * zoom, cy = height / 2 - R[r + 1] * wc * zoom;
    const area = (bx - ax) * (cy - ay) - (cx - ax) * (by - ay);
    if (area === 0 || (solid && area > 0)) return;
    const x0 = Math.max(0, Math.ceil(Math.min(ax, bx, cx) - 0.5)), x1 = Math.min(width - 1, Math.floor(Math.max(ax, bx, cx) - 0.5));
    const y0 = Math.max(0, Math.ceil(Math.min(ay, by, cy) - 0.5)), y1 = Math.min(height - 1, Math.floor(Math.max(ay, by, cy) - 0.5));
    if (x0 > x1 || y0 > y1) return;
    const k = 1 / area;
    const [sa, sb] = [(by - cy) * k, (cy - ay) * k]; // how the shares of a and b change from one point to the next
    for (let y = y0; y <= y1; y++) {
      const py = y + 0.5;
      let ta = ((bx - x0 - 0.5) * (cy - py) - (cx - x0 - 0.5) * (by - py)) * k;
      let tb = ((cx - x0 - 0.5) * (ay - py) - (ax - x0 - 0.5) * (cy - py)) * k;
      for (let x = x0, at = y * width + x0; x <= x1; x++, at++, ta += sa, tb += sb) {
        const tc = 1 - ta - tb;
        if (ta < -1e-9 || tb < -1e-9 || tc < -1e-9) continue;
        const w = ta * wa + tb * wb + tc * wc;
        if (w <= depth[at]) continue;
        depth[at] = w;
        const far = 1 / w;
        const fa = ta * wa * far, fb = tb * wb * far, fc = tc * wc * far;
        shade(this, at * 3, A[a + 9],
          A[a + 6] * fa + B[b + 6] * fb + C[c + 6] * fc, A[a + 7] * fa + B[b + 7] * fb + C[c + 7] * fc,
          A[a + 3] * fa + B[b + 3] * fb + C[c + 3] * fc, A[a + 4] * fa + B[b + 4] * fb + C[c + 4] * fc, A[a + 5] * fa + B[b + 5] * fb + C[c + 5] * fc,
          A[a + 8] * fa + B[b + 8] * fb + C[c + 8] * fc, far);
      }
    }
  }
}
