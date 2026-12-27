// The outline of a track from above, as shapes, for the menu and for the map while racing.

/**
 * { shapes, at }: the painted lines in a box of `w` x `h`, and `at(x, z)`, where a place of the track lies in it.
 * `ink` and `under` are the colours of the road and of its edge, `mark` of the finish.
 */
export function outline(track, w, h, { ink, under, mark, wide = 3, alpha = 0.6 }) {
  let [x0, x1, z0, z1] = [1e9, -1e9, 1e9, -1e9];
  for (let i = 0; i < track.count; i++) {
    x0 = Math.min(x0, track.pos[i * 3]); x1 = Math.max(x1, track.pos[i * 3]);
    z0 = Math.min(z0, track.pos[i * 3 + 2]); z1 = Math.max(z1, track.pos[i * 3 + 2]);
  }
  // A long way is laid along the long side.
  const turned = (x1 - x0 > z1 - z0) !== (w > h) && w !== h;
  const [long, high] = turned ? [z1 - z0, x1 - x0] : [x1 - x0, z1 - z0];
  const edge = wide * 2 + 1;
  const scale = Math.min((w - edge * 2) / Math.max(1, long), (h - edge * 2) / Math.max(1, high));
  const at = (x, z) => {
    const [a, b] = turned ? [z - (z0 + z1) / 2, -(x - (x0 + x1) / 2)] : [x - (x0 + x1) / 2, z - (z0 + z1) / 2];
    return [w / 2 + a * scale, h / 2 + b * scale];
  };
  const line = (road) => {
    const d = [];
    const step = Math.max(1, Math.round(road.count / 90));
    for (let i = 0; i < road.count; i += step) d.push(i ? 'L' : 'M', ...at(road.pos[i * 3], road.pos[i * 3 + 2]));
    return road.loop ? [...d, 'Z'] : [...d, 'L', ...at(road.pos[(road.count - 1) * 3], road.pos[(road.count - 1) * 3 + 2])];
  };
  const road = line(track);
  const forks = track.forks.map(({ path }) => line(path));
  const i = Math.min(track.count - 1, Math.round((track.loop ? 0 : track.finish) / track.step));
  const [fx, fy] = at(track.pos[i * 3], track.pos[i * 3 + 2]);
  const r = wide * 0.95;
  return {
    at,
    shapes: [
      ...forks.map((d) => ({ d, stroke: under, width: wide * 1.3, alpha })),
      { d: road, stroke: under, width: wide * 2.1, alpha },
      ...forks.map((d) => ({ d, stroke: ink, width: wide * 0.55 })),
      { d: road, stroke: ink, width: wide },
      { d: ['M', fx - r, fy - r, 'L', fx + r, fy - r, 'L', fx + r, fy + r, 'L', fx - r, fy + r, 'Z'], fill: mark },
    ],
  };
}
