// The screen after a race. It builds up: the place slams in, the stars follow one by one, and the buttons come last.
import { button, col, pair, row, say, shade, stars, tiltOf } from '../../../core/ui/parts.mjs';
import { payScreen } from './payday.mjs';
import { clockText, placeText } from './text.mjs';

/** Seconds from the moment the screen is there: the first star, each further one, and the least before the buttons. */
export const BUILD = { place: 0.12, star: 0.4, each: 0.25, rest: 0.45 };
const late = (won) => BUILD.rest + won * BUILD.each;

/**
 * `end`: { place, seconds, stars, race, news: [text], hasNext, podium: [{ name, place, me }] }. The podium has the first
 * three, and the player too when that is not one of them. In a game with rewards there is `pay` too, from `payFacts`, and
 * `places` are the author's.
 */
export function finishScreen(ctx, end, places = {}) {
  const { style, tall, arrange, words } = ctx;
  const after = late(end.stars);
  const [home, again, next] = [['home', words.garage], ['again', words.again], ['next', end.hasNext ? words.next_race : words.first_race]];
  // Without a star there is no reason to go on: then the large button is for another try.
  const [first, last] = end.stars ? [next, again] : [again, next];
  const main = (more) => button(...first, { skin: 'main', ...more });
  const others = [button(...home), button(...last)];
  const later = (node) => ({ ...node, cls: `${node.cls ?? ''} late`.trim(), after });
  const told = (more) => [
    ...end.news.map((text) => later(say(text, 'button', { cls: 'news', ink: 'accentInk', align: 'center', lines: 2, ...more }))),
    ...(end.stars ? [] : [say(words.no_stars, 'note', { cls: 'note', align: 'center', lines: 2, ink: 'dim', ...more })]),
  ];
  const won = (size, more) => stars(words, end.stars, 3, size, { cls: 'pop', after: BUILD.star, each: BUILD.each, ...more });
  const times = (type, more) => say(clockText(end.seconds), type, { cls: 'times', align: 'center', ...more });
  const place = (type, more) => say(placeText(words, end.place), type, { cls: 'spot', after: BUILD.place, align: 'center', tight: true, ...more });

  /** The first three on their steps. */
  const podium = {
    '[finish:podium': 0,
    steps() {
      const [w, highs] = tall ? [76, [78, 60, 46]] : [84, [70, 52, 38]];
      const step = (one) => {
        const name = say(one.me ? words.you : one.name, 'body', { from: `car ${one.name}`, align: 'center', ink: one.me ? 'goldBright' : 'bright', least: 1, short: true, w });
        const block = { dir: 'col', pad: [15, 4, 3, 4], w, h: highs[one.place - 1] ?? 34, skin: 'step', on: Boolean(one.me), kids: [say(String(one.place), 'item', { align: 'center', tight: true })] };
        return col([name, block], { gap: 5 });
      };
      // The second to the left of the first; a player further back stands to the right, on the lowest step.
      const [a, b, ...more] = end.podium;
      // Sideways a fourth step would push the buttons away: there it is a line over the others.
      const back = tall ? null : more.find((one) => one.place > 3);
      const three = () => row([b, a, ...more].filter((one) => one && one !== back).map(step), { gap: 4, align: 'end' });
      return back ? col([say(`${words.you} ${back.place}`, 'button', { ink: 'goldBright' }), three()], { gap: 4 }) : three();
    },
    ']finish:podium': 0,
  };
  if (end.pay) return payScreen(ctx, end, places, { place, won, times, ...podium });

  const ways = {
    '[coins:off': 0,
    '[finish:report': 0,
    report() {
      const line = (name, value) => row([say(name, 'body', { ink: 'dim' }), say(value, 'time', { least: 0.6 })], { justify: 'between', gap: 12 });
      const stamp = { dir: 'over', w: 112, h: 112, skin: 'spot', tilt: -11, cls: 'stamp', kids: [place('place', { cls: '', after: undefined, ink: 'accentInk', scale: 1.1 })] };
      const card = () => ({ ...col([
        row([stamp, col([say(end.race, 'item', { from: `race ${end.race}`, lines: 2, least: 0.7 }), won(34)], { gap: 6, align: 'start', grow: 1 })], { gap: 16 }),
        line(words.your_time, clockText(end.seconds)), ...told(),
      ], { skin: 'card', w: tall ? 326 : 356, pad: [18, 20, 16, 20], gap: 8 }), tilt: tiltOf(style, -1.8) });
      const upright = () => col([main({ w: 270, h: 60 }), pair(...others)], { gap: 10, w: 270, pad: [8, 0, 0, 0] });
      const sideways = () => col([{ ...main({ h: 74, w: 212, type: 'large' }), tilt: tiltOf(style, 2) }, ...others], { gap: 12, w: 212 });
      return { shade: shade.all(0.16), parts: [
        { name: 'card', place: tall ? 'bottom' : 'left', make: card },
        { name: 'do', place: tall ? { under: 'card' } : 'right', after, make: tall ? upright : sideways },
      ] };
    },
    ']finish:report': 0,
    '[finish:podium': 0,
    podium() {
      const head = () => col([
        row([place('place', { ink: 'bright' }), col([won(26, { open: true }), times('button', { ink: 'bright', align: 'start' })], { gap: 4, align: 'start' })], { gap: 16 }),
        { skin: 'title', w: 190, h: 3 }, ...told({ ink: 'bright', align: 'start', w: 300 }),
      ], { gap: 7, align: 'start' });
      const upright = () => col([main({ h: 56 }), pair(...others)], { gap: 10, w: 320 });
      const sideways = () => row([{ ...others[0], w: 116 }, main({ h: 56, w: 200 }), { ...others[1], w: 116 }], { gap: 10 });
      return { shade: tall ? { way: 'down', stops: [[0, 0.72], [0.3, 0.1], [0.55, 0.1], [1, 0.8]] } : shade.left(0.86), parts: [
        { name: 'card', place: 'top_left', make: head },
        { name: 'podium', place: tall ? { over: 'do' } : 'bottom_left', gap: 12, make: podium.steps },
        { name: 'do', place: tall ? 'bottom' : 'bottom_right', after, make: tall ? upright : sideways },
      ] };
    },
    ']finish:podium': 0,
    '[finish:side': 0,
    side() {
      const top = () => row([{ skin: 'title', w: 8, h: 8, align2: 'fill' }, place('huge'), col([won(32), times('time', { scale: 1.33, align: 'start' })], { gap: 4, align: 'end', grow: 1 })], { gap: 14 });
      return { shade: tall ? shade.down(0, 0.8) : shade.right(0.85), parts: [
        { name: 'card', place: tall ? 'bottom' : 'right', make: () => col([
          top(), say(end.race, 'item', { from: `race ${end.race}`, lines: 2, least: 0.7, ink: 'dim' }), ...told({ align: 'start' }), later(pair(...others)), later(main()),
        ], { skin: 'card', w: tall ? 332 : 340, gap: 10, pad: [18, 20, 20, 22] }) },
      ] };
    },
    ']finish:side': 0,
    ']coins:off': 0,
  };
  return ways[arrange]();
}
