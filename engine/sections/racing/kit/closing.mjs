// Finds what closes a loop, tried on the real road before it is said: which two straights to make longer or shorter, or
// which pieces to add at the end.
import { buildTrack } from '../../src/track.mjs';

const SHORTEST = 40;
const LONGEST = 900;
/** Metres that may be left between the last piece and the start line. */
const GAPS = [60, 140, 240];
const TRIES = 14;
const RAD = Math.PI / 180;
/** For turns that are added at the end: their radius, and the degrees the first of the two may have. */
const RADIUS = 90;
const SWINGS = [0, 30, -30, 50, -50, 70, -70, 90, -90];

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

/** Whether a loop of these pieces has no mistake and no long stretch that the engine had to add. */
const works = (def, pieces) => !buildTrack({ ...def, loop: true, pieces }).faults.some(({ level, text }) => level !== 'warn' || /close the loop/.test(text));

/** Two straights made longer or shorter, so that the road ends `gap` metres behind the start line. */
function movedStraights(def, { x, y, ways }, gap) {
  const straights = def.pieces.flatMap((piece, i) => (piece.kind === 'straight' ? [i] : []));
  const [dx, dy] = [-gap - x, -y]; // how far the end has to move
  return straights.flatMap((a, n) => straights.slice(n + 1).flatMap((b) => {
    const [ax, ay, bx, by] = [Math.cos(ways[a]), Math.sin(ways[a]), Math.cos(ways[b]), Math.sin(ways[b])];
    const area = ax * by - ay * bx;
    if (Math.abs(area) < 0.3) return []; // nearly the same direction
    const more = [(dx * by - dy * bx) / area, (ax * dy - ay * dx) / area];
    const change = [a, b].map((index, i) => ({ index, length: Math.round((def.pieces[index].length + more[i]) / 10) * 10 }));
    const fits = change.every(({ index, length }) => length >= Math.max(SHORTEST, ...def.pieces[index].boosts) && length <= LONGEST);
    return fits ? [{ change, add: [], cost: Math.abs(more[0]) + Math.abs(more[1]) }] : [];
  }));
}

/** Pieces for the end that lead back to the start line: a turn, a straight, a turn, a straight. */
function addedPieces({ x, y }, turned, left, gap) {
  const heading = turned * RAD;
  return SWINGS.flatMap((swing) => {
    const second = left - swing;
    if (Math.abs(second) > 200) return [];
    // A turn of 0 degrees is none.
    const turns = [swing, second].map((degrees) => ({ degrees, long: 2 * RADIUS * Math.sin(Math.abs(degrees * RAD) / 2) }));
    const between = heading + swing * RAD;
    if (Math.abs(Math.sin(between)) < 0.2) return [];
    const ways = [heading + (swing * RAD) / 2, between + (second * RAD) / 2];
    const across = y + turns.reduce((sum, { long }, i) => sum + long * Math.sin(ways[i]), 0);
    const along = x + turns.reduce((sum, { long }, i) => sum + long * Math.cos(ways[i]), 0);
    const first = -across / Math.sin(between);
    const last = -gap - along - first * Math.cos(between);
    const lengths = [first, last].map((length) => Math.round(length / 10) * 10);
    if (lengths.some((length) => length < SHORTEST || length > LONGEST)) return [];
    const add = turns.flatMap(({ degrees }, i) => [
      ...(degrees ? [{ kind: 'turn', side: degrees < 0 ? 'left' : 'right', degrees: Math.abs(degrees), radius: RADIUS, length: Math.abs(degrees * RAD) * RADIUS }] : []),
      { kind: 'straight', side: '', degrees: 0, radius: 0, length: lengths[i] },
    ]);
    return [{ change: [], add, cost: lengths[0] + lengths[1] }];
  });
}

/**
 * What closes the loop of a track: { change: [{ index, length }], add: [text] }, or null. `change` gives straights a new
 * length; `add` holds pieces for the end, as they are written. The smallest changes are tried first.
 * @param {object} def a track as `compile` gives it
 */
export function findClosing(def) {
  const end = walk(def.pieces);
  const turned = def.pieces.reduce((sum, { kind, side, degrees }) => sum + (kind === 'turn' ? (side === 'left' ? -degrees : degrees) : 0), 0);
  const left = (Math.abs(turned) < 60 ? 0 : Math.sign(turned) * 360) - turned;
  const ideas = GAPS.flatMap((gap) => [...movedStraights(def, end, gap), ...addedPieces(end, turned, left, gap)]);
  ideas.sort((one, two) => one.cost - two.cost);
  const plain = { climb: 0, bank: 0, height: 0, spin: 'none', boosts: [], width: def.width, scenery: 'none' };
  const found = ideas.slice(0, TRIES).find(({ change, add }) => works(def, [
    ...def.pieces.map((piece, i) => ({ ...piece, length: change.find(({ index }) => index === i)?.length ?? piece.length })),
    ...add.map((piece) => ({ ...plain, ...piece })),
  ]));
  return found ? {
    change: found.change,
    add: found.add.map(({ kind, side, degrees, radius, length }) => (kind === 'turn' ? `turn ${side} ${degrees} radius ${radius}` : `straight ${length}`)),
  } : null;
}
