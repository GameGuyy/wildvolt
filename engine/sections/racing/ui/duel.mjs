/*! [coins:on */
// What a race shows more in a game with rewards: how far its goal is, and in the last race the gap to the rival.
import { col, row, say, tiltOf } from '../../../core/ui/parts.mjs';
import { goalSays } from '../rules/watch.mjs';
import { goalMark, rivalMark } from './home.mjs';

/** { text, count, state } of a goal, from the `Watch` of the race: `state` is '', 'ready' when only the finish is missing, or 'lost'. */
export function goalNow({ goal, at, of, ready, lost }, words) {
  if (!goal) return null;
  const state = ready ? 'ready' : lost ? 'lost' : '';
  return { text: goalSays(goal, words), count: !state && of > 1 && goal.kind !== 'time' ? `${at}/${of}` : '', state };
}

/** `gap` in metres, the rival ahead when it is more than 0, as seconds at the `speed` of now. */
export const gapText = (gap, speed) => `${gap < 0 ? '−' : '+'}${Math.min(9.9, Math.abs(gap) / Math.max(20, speed)).toFixed(1)}`;

/** The parts for `playingScreen`: { goal, gap }, each of them or null, `gap` with the name and the colour of the rival. */
export function raceParts({ style, tall, p }, { goal, gap }) {
  const { surface } = style;
  const metal = surface === 'metal';
  const tag = (kids, id, more) => ({ ...row(kids, { skin: surface === 'glass' ? 'plate' : 'tag', id, gap: 7, pad: metal ? [6, 16] : [5, surface === 'glass' ? 17 : 11], ...more }), tilt: tiltOf(style, -1) });
  const where = {
    // Upright the map stands in the middle of the top, so the left stays narrow.
    glass: tall ? [{ under: 'nitro_bar' }, { under: 'lap' }] : [{ under: 'lap' }, { beside: 'place' }],
    paper: [{ under: 'map' }, tall ? { under: 'goal' } : { beside: 'map' }],
    metal: [{ under: tall ? 'lap' : 'map' }, { under: 'goal' }],
  }[surface];
  const lost = goal?.state === 'lost';
  return [
    ...(goal ? [{ name: 'goal', place: where[0], home: 'left', make: () => tag([
      // The tags of metal are dark.
      goalMark(metal ? { ink: '#ffffff', accentInk: '#ffffff' } : p, goal.state),
      say(goal.text, 'note', { id: 'goalNow', lines: metal ? 3 : 2, most: tall ? 130 : 118, least: 0.8, ink: goal.state === 'ready' ? 'accentInk' : lost ? 'dim' : undefined }),
      ...(goal.count ? [say(goal.count, 'button', { id: 'goalCount' })] : []),
    ], 'goalTag') }] : []),
    ...(gap ? [{ name: 'rival', place: where[1], home: 'left', make: () => tag([
      rivalMark(p, gap.colour), col([say(gap.name, 'note', { most: 88, lines: 2, least: 0.8, scale: 0.93 }), say('+0.0', 'button', { id: 'gap', sample: '+8.8', live: true, tight: true })], { gap: 0 }),
    ], 'gapTag') }] : []),
  ];
}
/*! ]coins:on */
