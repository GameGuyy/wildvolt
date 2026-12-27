// How things move, in each kind of motion: parts that come in, words that flash up, a count.

/** From which side a part comes: the edge that it is nearest to. */
function side([x, y, w, h], wide, high) {
  const far = [x, wide - x - w, y, high - y - h];
  const i = far.indexOf(Math.min(...far));
  return [[-1, 0], [1, 0], [0, -1], [0, 1]][i];
}

/** How parts come in, and how a word that flashes up (`said`) and a number (`counted`) come, stand and go. */
const WAYS = {
  '[motion:snap': 0,
  snap: {
    ms: 150, gap: 28, easing: 'cubic-bezier(.1,.9,.2,1)', from: ([x, y]) => `translate(${x * 46}px,${y * 46}px) skewX(-7deg)`,
    said: ['scale(1.7) skewX(-8deg)', 'none', 'translateY(-14px)'], counted: ['scale(2.1)', 'scale(1)', 'scale(.8)'],
  },
  ']motion:snap': 0,
  '[motion:slide': 0,
  slide: {
    ms: 280, gap: 30, easing: 'cubic-bezier(.16,1,.3,1)', from: ([x, y]) => `translate(${x * 60}px,${y * 60}px)`,
    said: ['translateX(-70px)', 'none', 'translateX(70px)'], counted: ['translateY(-60px)', 'none', 'translateY(60px)'],
  },
  ']motion:slide': 0,
  '[motion:bounce': 0,
  bounce: {
    ms: 420, gap: 55, easing: 'cubic-bezier(.3,1.75,.5,1)', from: ([x, y]) => `translate(${x * 18}px,${y * 18 + 10}px) rotate(${x || y > 0 ? 9 : -9}deg) scale(.72)`,
    said: ['scale(.3) rotate(-14deg)', 'rotate(-3deg)', 'scale(.5) rotate(8deg)'], counted: ['scale(.2) rotate(20deg)', 'rotate(-5deg)', 'scale(1.3)'],
  },
  ']motion:bounce': 0,
  '[motion:fade': 0,
  fade: {
    ms: 460, gap: 40, easing: 'ease-out', from: () => 'none',
    said: ['none', 'none', 'none'], counted: ['none', 'none', 'none'],
  },
  ']motion:fade': 0,
};
const STILL = ['none', 'none', 'none'];
/**
 * Lets the parts of a screen come in: [{ el, box, tilt, held, after }]. `tilt` is how a part stands for good, `after`
 * the seconds that it waits; until it is seen it takes no touch. What a thumb holds never moves: the game measures
 * where it is, and the thumb is there already.
 */
export function comeIn(motion, parts, wide, high) {
  const way = WAYS[motion];
  if (!way) return;
  parts.forEach(({ el, box, tilt, held, after = 0 }, i) => {
    const rest = tilt ? ` rotate(${tilt}deg)` : '';
    const from = held ? 'none' : way.from(side(box, wide, high));
    el.animate?.([{ opacity: 0, pointerEvents: 'none', transform: (from === 'none' ? '' : from) + rest || 'none' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: rest || 'none' }], { duration: way.ms, delay: after ? after * 1000 : i * way.gap, easing: way.easing, fill: 'backwards' });
  });
}

/** A short word about what just happened. */
export function flash(el, motion, ms = 1250) {
  const [from, still, to] = WAYS[motion]?.said ?? STILL;
  const easing = motion === 'bounce' ? 'cubic-bezier(.3,1.75,.5,1)' : 'ease-out';
  el.animate([{ opacity: 0, transform: from, easing }, { opacity: 1, transform: still, offset: 0.16 }, { opacity: 1, transform: still, offset: 0.75 }, { opacity: 0, transform: to }], { duration: ms });
}
/** The numbers before a start. */
export function countDown(el, motion) {
  const [from, still, to] = WAYS[motion]?.counted ?? STILL;
  el.animate([{ opacity: 0, transform: from, easing: motion === 'bounce' ? 'cubic-bezier(.3,1.75,.5,1)' : 'ease-out' }, { opacity: 1, transform: still, offset: 0.24 }, { opacity: 1, transform: still, offset: 0.7 }, { opacity: 0, transform: to }], { duration: 900 });
}
/** A line that stays for `ms`, or until its animation is taken away. */
export const stay = (el, ms) => { el.animate(ms === Infinity ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], ms === Infinity ? { duration: 250, fill: 'both' } : { duration: ms }); };
