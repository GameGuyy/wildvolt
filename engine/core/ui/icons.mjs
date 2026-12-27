// Icons, drawn in a square of 24, as lines or as solid shapes.
import { bow, circle, moved, poly } from './lines.mjs';

export const STAR = poly([[12, 2.2], [15, 8.6], [22, 9.5], [16.8, 14.3], [18.2, 21.2], [12, 17.8], [5.8, 21.2], [7.2, 14.3], [2, 9.5], [9, 8.6]]);
/** Icons that are lines in both kinds. */
const DRAWN = {
  less: ['M', 5, 12, 'L', 19, 12], more: ['M', 5, 12, 'L', 19, 12, 'M', 12, 5, 'L', 12, 19],
  again: [...bow(12, 12.5, 7, -1.1, 4.2), 'M', 15.5, 2.5, 'L', 15.8, 6.6, 'L', 11.6, 7.2],
  lock: [...poly([[5.5, 11], [18.5, 11], [18.5, 20], [5.5, 20]]), ...bow(12, 9, 4, Math.PI, Math.PI * 2), 'M', 8, 9, 'L', 8, 11, 'M', 16, 9, 'L', 16, 11],
};
const ICONS = {
  '[icons:line': 0,
  line: {
    back: ['M', 15, 5, 'L', 8, 12, 'L', 15, 19],
    next: ['M', 9, 5, 'L', 16, 12, 'L', 9, 19],
    left: ['M', 15, 4, 'L', 7, 12, 'L', 15, 20],
    right: ['M', 9, 4, 'L', 17, 12, 'L', 9, 20],
    pause: ['M', 8.5, 5, 'L', 8.5, 19, 'M', 15.5, 5, 'L', 15.5, 19],
    settings: ['M', 4, 7, 'L', 12.8, 7, 'M', 17.2, 7, 'L', 20, 7, 'M', 4, 17, 'L', 6.8, 17, 'M', 11.2, 17, 'L', 20, 17, ...circle(15, 7, 2.2), ...circle(9, 17, 2.2)],
    play: poly([[8, 5], [18, 12], [8, 19]]),
    home: ['M', 4, 11.5, 'L', 12, 4.5, 'L', 20, 11.5, 'M', 6.5, 10, 'L', 6.5, 19.5, 'L', 17.5, 19.5, 'L', 17.5, 10],
  },
  ']icons:line': 0,
  '[icons:solid': 0,
  solid: {
    back: poly([[17, 3.5], [17, 20.5], [5.5, 12]]),
    next: poly([[7, 3.5], [7, 20.5], [18.5, 12]]),
    left: poly([[14, 3.5], [14, 8.5], [21.5, 8.5], [21.5, 15.5], [14, 15.5], [14, 20.5], [3, 12]]),
    right: poly([[10, 3.5], [10, 8.5], [2.5, 8.5], [2.5, 15.5], [10, 15.5], [10, 20.5], [21, 12]]),
    pause: [...poly([[5.5, 4], [10.5, 4], [10.5, 20], [5.5, 20]]), ...poly([[13.5, 4], [18.5, 4], [18.5, 20], [13.5, 20]])],
    settings: [...poly([[3, 5.4], [10.5, 5.4], [10.5, 8.6], [3, 8.6]]), ...poly([[19, 5.4], [21, 5.4], [21, 8.6], [19, 8.6]]), ...circle(14.7, 7, 3.6), ...poly([[13.6, 15.4], [21, 15.4], [21, 18.6], [13.6, 18.6]]), ...poly([[3, 15.4], [5, 15.4], [5, 18.6], [3, 18.6]]), ...circle(9.3, 17, 3.6)],
    play: poly([[7, 3.5], [20, 12], [7, 20.5]]),
    home: poly([[12, 3], [22, 12], [19, 12], [19, 20.5], [14, 20.5], [14, 14.5], [10, 14.5], [10, 20.5], [5, 20.5], [5, 12], [2, 12]]),
  },
  ']icons:solid': 0,
};
/** An icon as one shape: { d, fill } or { d, stroke, width }, `px` large. */
export function iconShape(style, name, px, colour) {
  const k = px / 24;
  const scaled = (d) => moved(d, (x, y) => [x * k, y * k]);
  const own = ICONS[style.icons][name];
  if (style.icons === 'solid' && own) return { d: scaled(own), fill: colour };
  return { d: scaled(own ?? DRAWN[name]), stroke: colour, width: (style.surface === 'paper' ? 3.1 : 2.6) * k };
}
