// How things move, in each kind of motion: parts that come in, words that flash up, a count.

/** From which side a part comes: the edge that it is nearest to. */
function side([x, y, w, h], wide, high) {
  const far = [x, wide - x - w, y, high - y - h];
  const i = far.indexOf(Math.min(...far));
  return [[-1, 0], [1, 0], [0, -1], [0, 1]][i];
}

const COMING = {
  snap: { ms: 150, gap: 28, easing: 'cubic-bezier(.1,.9,.2,1)', from: ([x, y]) => `translate(${x * 46}px,${y * 46}px) skewX(-7deg)` },
  slide: { ms: 520, gap: 60, easing: 'cubic-bezier(.16,1,.3,1)', from: ([x, y]) => `translate(${x * 180}px,${y * 180}px)` },
  bounce: { ms: 420, gap: 55, easing: 'cubic-bezier(.3,1.75,.5,1)', from: ([x, y]) => `translate(${x * 18}px,${y * 18 + 10}px) rotate(${x || y > 0 ? 9 : -9}deg) scale(.72)` },
  fade: { ms: 460, gap: 40, easing: 'ease-out', from: () => 'none' },
};
/** Lets the parts of a screen come in: [{ el, box, tilt }]. `tilt` is how a part stands for good. */
export function comeIn(motion, parts, wide, high) {
  const way = COMING[motion];
  if (!way) return;
  parts.forEach(({ el, box, tilt }, i) => {
    const rest = tilt ? ` rotate(${tilt}deg)` : '';
    const from = way.from(side(box, wide, high));
    el.animate?.([{ opacity: 0, transform: (from === 'none' ? '' : from) + rest || 'none' }, { opacity: 1, offset: 0.4 }, { opacity: 1, transform: rest || 'none' }], { duration: way.ms, delay: i * way.gap, easing: way.easing, fill: 'backwards' });
  });
}

const SAID = {
  snap: ['scale(1.7) skewX(-8deg)', 'none', 'translateY(-14px)'], slide: ['translateX(-70px)', 'none', 'translateX(70px)'],
  bounce: ['scale(.3) rotate(-14deg)', 'rotate(-3deg)', 'scale(.5) rotate(8deg)'], fade: ['none', 'none', 'none'], none: ['none', 'none', 'none'],
};
/** A short word about what just happened. */
export function flash(el, motion, ms = 1250) {
  const [from, still, to] = SAID[motion] ?? SAID.snap;
  const easing = motion === 'bounce' ? 'cubic-bezier(.3,1.75,.5,1)' : 'ease-out';
  el.animate([{ opacity: 0, transform: from, easing }, { opacity: 1, transform: still, offset: 0.16 }, { opacity: 1, transform: still, offset: 0.75 }, { opacity: 0, transform: to }], { duration: ms });
}
const COUNTED = {
  snap: ['scale(2.1)', 'scale(1)', 'scale(.8)'], slide: ['translateY(-60px)', 'none', 'translateY(60px)'],
  bounce: ['scale(.2) rotate(20deg)', 'rotate(-5deg)', 'scale(1.3)'], fade: ['none', 'none', 'none'], none: ['none', 'none', 'none'],
};
/** The numbers before a start. */
export function countDown(el, motion) {
  const [from, still, to] = COUNTED[motion] ?? COUNTED.snap;
  el.animate([{ opacity: 0, transform: from, easing: motion === 'bounce' ? 'cubic-bezier(.3,1.75,.5,1)' : 'ease-out' }, { opacity: 1, transform: still, offset: 0.24 }, { opacity: 1, transform: still, offset: 0.7 }, { opacity: 0, transform: to }], { duration: 900 });
}
