// The cards of every game beside its settings: moving progress, the phone test, and the card that makes a game yours.
import { circle } from './lines.mjs';
import { button, cardScreen, col, field, iconButton, note, pair, row, say, switchButton } from './parts.mjs';
import { ACCENTS } from './tune.mjs';

/** `told` is what the card says now, `line` the progress of this phone. */
export const moveCard = (about, { told, line }) => {
  const { words, tall } = about;
  const mine = field({ id: 'mine', value: line, fixed: true, attr: { 'aria-label': words.your_progress } });
  return cardScreen(about, { head: words.move_progress, wide: true, body: [
    note(told, { lines: tall ? 4 : 2 }), ...(tall ? [mine, button('copy', words.copy)] : [row([{ ...mine, grow: 1 }, button('copy', words.copy, { w: 130, h: 58 })], { gap: 8 })]),
    field({ id: 'theirs', value: '', empty: words.paste_here, attr: { 'aria-label': words.paste_here, autocomplete: 'off' } }),
  ], buttons: [pair(button('use', words.use_line), button('back', words.back, { skin: 'main', h: 48 }))] });
};

export const testStoppedCard = (about, { home }) => {
  const { words } = about;
  return cardScreen(about, { head: words.test_stopped, body: [note(words.test_leave)], buttons: [pair(button('test', words.test_again), button('leave', home, { skin: 'main', h: 48 }))] });
};

/** `told` as in `moveCard`. */
export const testedCard = (about, { good, line, told = about.words.send_line }) => {
  const { words } = about;
  return cardScreen(about, { head: good ? words.runs_well : words.runs_badly, body: [
    note(told), field({ id: 'result', value: line, fixed: true, attr: { 'aria-label': words.result } }),
  ], buttons: [pair(button('copy', words.copy), button('leave', words.close, { skin: 'main', h: 48 }))] });
};

/** What stands between the two buttons of a row: how much there is, which colour, or which way. */
/** Width and height of a bar; a name and the colours need more. */
const SHOWN = [60, 14];
const NAMED = 76;
const COLOURS = 102;
function shownOf({ key, at, all, name }, { p, style, glow }, wide) {
  const [w, h] = SHOWN;
  const small = wide < COLOURS ? 16 : 0; // on the narrowest phones the words need the room more
  if (name) return say(name, 'button', { w: NAMED - small, align: 'center', least: 0.6 });
  if (key === 'accent') {
    const colours = [style.own ?? glow, ...ACCENTS];
    return { kind: 'drawing', w: wide, h: 24, shapes: (wide, high) => colours.flatMap((fill, i) => {
      const [x, y, r] = [(wide * (i + 0.5)) / all, high / 2, (wide / all) * 0.415];
      return i === at ? [{ d: circle(x, y, r * 1.4), fill: p.ink }, { d: circle(x, y, r * 1.05), fill }] : [{ d: circle(x, y, r), fill }];
    }) };
  }
  // No shaking is an empty bar, but the smallest button still has a size.
  const none = key === 'shake' ? 1 : 0;
  return { kind: 'bar', id: `much-${key}`, w: w - small, h, value: (at + 1 - none) / (all - none), pieces: all - none, keep: true };
}

/**
 * The card that changes the game behind it while it is open. `rows`: { key, text, at, all, less, more, name }, as from
 * choiceOf in tune.mjs. It lies at the top, so that the car and the buttons under it are seen.
 */
export function tuneCard(about, { rows, notice = '' }) {
  const { words, tall, style, unit } = about;
  // Sideways there are two columns of rows, as wide as the phone lets them be, and the two buttons beside them.
  const W = tall ? 326 : Math.min(740, about.w / unit - 24);
  const foot = W < 700 ? 90 : 106;
  const cell = tall ? W - 40 : (W - 30 - 32 - foot) / 2;
  const colours = Math.min(COLOURS, cell - 14 - 88 / Math.min(1, unit) - 46);
  const step = (key, text, by, sign, on) => iconButton(`turn:${key}:${by}`, sign, `${text}, ${by < 0 ? words.less : words.more}`, { size: 44, skin: 'quiet', off: !on });
  const line = ({ key, text, ...one }) => {
    const round = one.name || key === 'accent';
    const how = key === 'left' ? switchButton(`turn:${key}:1`, text, one.at === 1)
      : row([step(key, text, -1, round ? 'back' : 'less', one.less), shownOf({ key, ...one }, about, colours), step(key, text, 1, round ? 'next' : 'more', one.more)], { gap: 4 });
    return row([say(text, 'body', { grow: 1, lines: 2, least: 0.6 }), how], { gap: 6, h: 44, w: cell });
  };
  const shape = tall ? { h: 44, pad: [0, 6] } : { h: 60, w: foot, pad: [0, 4] };
  const two = (text, type) => [say(text, type, { lines: tall ? 1 : 2, align: 'center', least: 0.45 })];
  const [normal, close] = [button('normal', two(words.to_normal, 'button'), shape), button('close', two(words.done, tall ? 'main' : 'button'), { skin: 'main', ...shape })];
  const cells = rows.map(line);
  const more = notice ? [note(notice, { lines: 2 })] : [];
  const sideways = () => {
    const lines = Array.from({ length: Math.ceil(cells.length / 2) }, (_, i) => [cells[i * 2], cells[i * 2 + 1] ?? { w: cell, h: 1 }]);
    return [row([
      col(lines.map((two) => row(two, { gap: 16 })), { gap: 4 }), col([normal, close], { gap: 12 }),
    ], { gap: 16 }), ...more];
  };
  // On a short phone the car behind the card matters more than its heading.
  const head = tall && about.h / unit > 740 ? [say(words.tune, 'head', { tag: 'h2', align: style.surface === 'metal' ? 'center' : 'start' })] : [];
  const body = tall ? [...head, ...cells, ...more, pair(normal, close)] : sideways();
  return { shade: null, parts: [{ name: 'card', place: 'top', fixed: true, make: () => col(body, { skin: 'card', w: W, pad: tall ? [12, 20, 12, 20] : [8, 14, 8, 16], gap: tall ? 2 : 4 }) }] };
}

export const noPictureCard = (about) => cardScreen(about, { head: about.words.no_picture, body: [note(about.words.other_browser)] });
