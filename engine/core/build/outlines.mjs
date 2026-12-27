// Says the same outline with fewer points: joins neighbouring curves where one curve goes the same way. Letters of a
// brush or a pen have hundreds of points that nobody sees at the size of a game's letters.

const between = (a, b, t) => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
const far = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const onCurve = (a, c, b, t) => between(between(a, c, t), between(c, b, t), t);

/** A closed line of [x, y, on] as pieces { from, by, to }, where `by` pulls the curve and is missing in a straight one. */
function piecesOf(line) {
  const full = [];
  line.forEach((point, i) => {
    const next = line[(i + 1) % line.length];
    full.push(point);
    if (!point[2] && !next[2]) full.push([...between(point, next, 0.5), 1]);
  });
  const first = full.findIndex((point) => point[2]);
  if (first < 0) return [];
  const round = [...full.slice(first), ...full.slice(0, first + 1)];
  const pieces = [];
  for (let i = 0; i < round.length - 1;) {
    const curved = !round[i + 1][2];
    pieces.push({ from: round[i], by: curved ? round[i + 1] : null, to: round[i + (curved ? 2 : 1)] });
    i += curved ? 2 : 1;
  }
  return pieces;
}

/** How far a point is from the nearest place on a line of points. */
function away([x, y], path) {
  let least = Infinity;
  for (let i = 1; i < path.length; i++) {
    const [[ax, ay], [bx, by]] = [path[i - 1], path[i]];
    const [dx, dy] = [bx - ax, by - ay];
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy || 1)));
    least = Math.min(least, Math.hypot(x - ax - dx * t, y - ay - dy * t));
  }
  return least;
}

/** One piece that goes along `pieces` nowhere further away than `off`, or null. */
function joined(pieces, off) {
  const [a, b] = [pieces[0].from, pieces.at(-1).to];
  const path = [a, ...pieces.flatMap(({ from, by, to }) => (by ? [0.25, 0.5, 0.75, 1].map((t) => onCurve(from, by, to, t)) : [between(from, to, 0.5), to]))];
  if (far(a, b) < off * 2) return null;
  if (path.every((point) => away(point, [a, b]) <= off * 0.5)) return { from: a, by: null, to: b };
  const steps = path.slice(1).map((point, i) => far(path[i], point));
  const long = steps.reduce((sum, v) => sum + v, 0);
  let [run, pull, x, y] = [0, 0, 0, 0];
  path.forEach((point, i) => {
    run += i ? steps[i - 1] : 0;
    const t = run / long;
    const w = 2 * t * (1 - t);
    pull += w * w;
    x += w * (point[0] - a[0] * (1 - t) ** 2 - b[0] * t * t);
    y += w * (point[1] - a[1] * (1 - t) ** 2 - b[1] * t * t);
  });
  const by = [x / pull, y / pull];
  const curve = Array.from({ length: 13 }, (_, i) => onCurve(a, by, b, i / 12));
  return path.every((point) => away(point, curve) <= off) && curve.every((point) => away(point, path) <= off) ? { from: a, by, to: b } : null;
}

/** The line with as few points as `off`, the furthest that it may move, allows, on whole numbers. */
export function simpler(line, off) {
  let pieces = piecesOf(line);
  if (pieces.length < 3) return line;
  // From the sharpest corner, which must stay.
  const turn = ({ from, by, to }, i) => {
    const before = pieces.at(i - 1);
    const [p, q] = [before.by ?? before.from, by ?? to];
    const [ux, uy, vx, vy] = [from[0] - p[0], from[1] - p[1], q[0] - from[0], q[1] - from[1]];
    return Math.abs(Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy));
  };
  const turns = pieces.map(turn);
  const start = turns.indexOf(Math.max(...turns));
  pieces = [...pieces.slice(start), ...pieces.slice(0, start)];
  const out = [];
  for (let i = 0; i < pieces.length;) {
    let [best, n] = [pieces[i], 1];
    for (let k = 2; k <= 14 && i + k <= pieces.length; k++) {
      const one = joined(pieces.slice(i, i + k), off);
      if (one) [best, n] = [one, k];
    }
    out.push(best);
    i += n;
  }
  const whole = ([x, y], on) => [Math.round(x), Math.round(y), on];
  const points = out.flatMap(({ from, by }) => [whole(from, 1), ...(by ? [whole(by, 0)] : [])]);
  // A point halfway between two that pull goes without saying.
  const few = points.filter(([x, y, on], i) => {
    const [a, b] = [points.at(i - 1), points[(i + 1) % points.length]];
    return !on || a[2] || b[2] || far([x, y], between(a, b, 0.5)) > off * 0.4;
  });
  return few.length > 2 ? few : points;
}
