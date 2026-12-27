// Finds what closes a loop: which two straights to make longer or shorter, tried on the real road before it is said.
import { buildTrack } from '../../src/track.mjs';

const SHORTEST = 40;
const LONGEST = 900;
/** Metres that may be left between the last piece and the start line. */
const GAPS = [60, 140, 240];
const TRIES = 14;

/** Where a road of these pieces ends when it starts at 0, 0 heading along x, and which way each piece starts. */
function walk(pieces) {
  let [x, y, heading] = [0, 0, 0];
  const ways = pieces.map((piece) => {
    const way = heading;
    if (piece.kind === 'turn') {
      const angle = (piece.degrees * Math.PI / 180) * (piece.side === 'left' ? -1 : 1);
      const long = 2 * piece.radius * Math.sin(Math.abs(angle) / 2);
      x += Math.cos(heading + angle / 2) * long;
      y += Math.sin(heading + angle / 2) * long;
      heading += angle;
    } else {
      x += Math.cos(heading) * piece.length;
      y += Math.sin(heading) * piece.length;
    }
    return way;
  });
  return { x, y, ways };
}

const works = (def) => !buildTrack(def).faults.some(({ level }) => level !== 'warn');

/**
 * The change that closes the loop of a track: [{ index, length }], or null. The smallest changes are tried first.
 * @param {object} def a track as `compile` gives it
 */
export function findClosing(def) {
  const { x, y, ways } = walk(def.pieces);
  const straights = def.pieces.flatMap((piece, i) => (piece.kind === 'straight' ? [i] : []));
  const ideas = [];
  for (const gap of GAPS) {
    const [dx, dy] = [-gap - x, -y]; // how far the end has to move
    straights.forEach((a, n) => straights.slice(n + 1).forEach((b) => {
      const [ax, ay, bx, by] = [Math.cos(ways[a]), Math.sin(ways[a]), Math.cos(ways[b]), Math.sin(ways[b])];
      const area = ax * by - ay * bx;
      if (Math.abs(area) < 0.3) return; // nearly the same direction
      const change = [[a, (dx * by - dy * bx) / area], [b, (ax * dy - ay * dx) / area]]
        .map(([index, more]) => ({ index, length: Math.round((def.pieces[index].length + more) / 10) * 10, more: Math.abs(more) }));
      const fits = change.every(({ index, length }) => length >= Math.max(SHORTEST, ...def.pieces[index].boosts) && length <= LONGEST);
      if (fits) ideas.push({ change, cost: change[0].more + change[1].more });
    }));
  }
  ideas.sort((one, two) => one.cost - two.cost);
  for (const { change } of ideas.slice(0, TRIES)) {
    const pieces = def.pieces.map((piece, i) => ({ ...piece, length: change.find(({ index }) => index === i)?.length ?? piece.length }));
    if (works({ ...def, loop: true, pieces })) return change.map(({ index, length }) => ({ index, length }));
  }
  return null;
}
