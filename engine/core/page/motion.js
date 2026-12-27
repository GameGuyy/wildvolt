// How things move, in each kind of motion: parts that come in, words that flash up, a count.

import { FALLING, piecesOf } from '../ui/confetti.mjs';

/** From which side a part comes: the edge that it is nearest to. */
function side([x, y, w, h], wide, high) {
  const far = [x, wide - x - w, y, high - y - h];
  const i = far.indexOf(Math.min(...far));
  return [[-1, 0], [1, 0], [0, -1], [0, 1]][i];
}

/** How parts come in, how a word that flashes up (`said`) and a number (`counted`) come, stand and go, and a button under a finger (`down`, or `quiet` where one that does not matter most does it in another way). */
const WAYS = {
  '[motion:snap': 0,
  snap: {
    ms: 150, gap: 28, easing: 'cubic-bezier(.1,.9,.2,1)', from: ([x, y]) => `translate(${x * 46}px,${y * 46}px) skewX(-7deg)`,
    said: ['scale(1.7) skewX(-8deg)', 'none', 'translateY(-14px)'], counted: ['scale(2.1)', 'scale(1)', 'scale(.8)'],
    down: { transform: 'scale(.92)', filter: 'brightness(1.45)' }, quiet: { transform: 'scale(.92)', filter: 'invert(.3) brightness(1.5)' }, // dark glass gets no brighter
  },
  ']motion:snap': 0,
  '[motion:slide': 0,
  slide: {
    ms: 280, gap: 30, easing: 'cubic-bezier(.16,1,.3,1)', from: ([x, y]) => `translate(${x * 60}px,${y * 60}px)`,
    said: ['translateX(-70px)', 'none', 'translateX(70px)'], counted: ['translateY(-60px)', 'none', 'translateY(60px)'],
    down: { transform: 'translateY(4px) scale(.98)', filter: 'brightness(.72)' },
  },
  ']motion:slide': 0,
  '[motion:bounce': 0,
  bounce: {
    ms: 420, gap: 55, easing: 'cubic-bezier(.3,1.75,.5,1)', from: ([x, y]) => `translate(${x * 18}px,${y * 18 + 10}px) rotate(${x || y > 0 ? 9 : -9}deg) scale(.72)`,
    said: ['scale(.3) rotate(-14deg)', 'rotate(-3deg)', 'scale(.5) rotate(8deg)'], counted: ['scale(.2) rotate(20deg)', 'rotate(-5deg)', 'scale(1.3)'],
    down: { transform: 'translate(3px,5px) scale(.94) rotate(-2deg)', filter: 'brightness(.9)' },
  },
  ']motion:bounce': 0,
  '[motion:fade': 0,
  fade: {
    ms: 460, gap: 40, easing: 'ease-out', from: () => 'none',
    said: ['none', 'none', 'none'], counted: ['none', 'none', 'none'],
    down: { opacity: 0.5 },
  },
  ']motion:fade': 0,
};
const STILL = ['none', 'none', 'none'];
/** The answer to a finger: the button goes down in this many ms, and comes back in that many once the finger is gone. */
const [DOWN, BACK] = [60, 140];

/**
 * Lets a button go down. Call `up` when the finger is gone: however quick that was, the answer is played to its end.
 * Call `keep` after what the press did: when that took the button away with its screen, a ghost of it plays on.
 */
export function answer(button, motion) {
  const way = WAYS[motion] ?? { down: { filter: 'brightness(1.4)' }, quiet: { filter: 'invert(.3) brightness(1.5)' } };
  const down = (!button.classList.contains('main') && way.quiet) || way.down;
  const rest = Object.fromEntries(Object.keys(down).map((key) => [key, key === 'opacity' ? 1 : 'none']));
  const { left, top, width, height } = button.getBoundingClientRect();
  const began = performance.now();
  const spent = () => performance.now() - began;
  let [shown, lifted, ghost] = [button, 0, null];
  /** What has text of its own answers itself, others with all that is in them. */
  const play = (frames, how) => (shown.children.length ? [...shown.children] : [shown]).map((el) => el.animate(frames, { easing: 'ease-out', ...how }));
  const goDown = () => play([rest, down], { duration: DOWN, fill: 'forwards' });
  const goBack = () => play([down, rest], { duration: BACK });
  let moves = goDown();
  const back = () => { moves.forEach((move) => move.cancel()); moves = goBack(); if (ghost) moves[0].onfinish = () => ghost.remove(); };
  return {
    up() { lifted = Math.max(DOWN, spent()); setTimeout(back, lifted - spent()); },
    keep() {
      if (ghost || button.offsetParent || spent() > lifted + BACK) return;
      shown = button.cloneNode(true);
      for (const el of [shown, ...shown.querySelectorAll('[id]')]) el.removeAttribute('id');
      Object.assign(shown.style, { inset: 0, width: '100%', height: '100%' });
      ghost = document.createElement('div');
      ghost.className = 'ghost part';
      ghost.inert = true;
      Object.assign(ghost.style, { left: `${left}px`, top: `${top}px`, width: `${width}px`, height: `${height}px` });
      ghost.append(shown);
      document.body.append(ghost);
      const at = spent();
      moves = at < lifted ? goDown() : goBack();
      for (const move of moves) move.currentTime = at < lifted ? at : at - lifted;
      if (at >= lifted) moves[0].onfinish = () => ghost.remove();
    },
  };
}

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

/** Lets paper fall over the game, under the open card. See core/ui/confetti.mjs. */
export function letFall(much, colours) {
  const all = document.createElement('div');
  all.className = 'falling';
  all.setAttribute('aria-hidden', 'true');
  for (const { x, wide, high, colour, after, takes, sway, turn } of piecesOf(much, colours)) {
    const el = document.createElement('i');
    Object.assign(el.style, { left: `${x * 100}%`, width: `${wide}px`, height: `${high}px`, background: colour });
    el.animate([{ transform: 'translateY(-20px)' }, { transform: `translate(${sway}px, ${innerHeight + 20}px) rotate3d(.4,.3,1,${turn}deg)` }], { duration: takes * 1000, delay: after * 1000, fill: 'both' });
    all.append(el);
  }
  document.getElementById('cards').before(all);
  setTimeout(() => all.remove(), FALLING * 1000);
}

/** How long a word that flashes up is seen, in ms. */
export const FLASH = 1250;
/** A short word about what just happened. */
export function flash(el, motion) {
  const [from, still, to] = WAYS[motion]?.said ?? STILL;
  const easing = motion === 'bounce' ? 'cubic-bezier(.3,1.75,.5,1)' : 'ease-out';
  el.animate([{ opacity: 0, transform: from, easing }, { opacity: 1, transform: still, offset: 0.16 }, { opacity: 1, transform: still, offset: 0.75 }, { opacity: 0, transform: to }], { duration: FLASH });
}
/** The numbers before a start. */
export function countDown(el, motion) {
  const [from, still, to] = WAYS[motion]?.counted ?? STILL;
  el.animate([{ opacity: 0, transform: from, easing: motion === 'bounce' ? 'cubic-bezier(.3,1.75,.5,1)' : 'ease-out' }, { opacity: 1, transform: still, offset: 0.24 }, { opacity: 1, transform: still, offset: 0.7 }, { opacity: 0, transform: to }], { duration: 900 });
}
/** A line that stays for `ms`, or until its animation is taken away. */
export const stay = (el, ms) => { el.animate(ms === Infinity ? [{ opacity: 0 }, { opacity: 1 }] : [{ opacity: 0 }, { opacity: 1, offset: 0.06 }, { opacity: 1, offset: 0.92 }, { opacity: 0 }], ms === Infinity ? { duration: 250, fill: 'both' } : { duration: ms }); };
