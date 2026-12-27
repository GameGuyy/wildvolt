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
const SHOWN = [76, 14];
function shownOf({ key, at, all, name }, { p, style, glow }) {
  const [w, h] = SHOWN;
  if (name) return say(name, 'button', { w, align: 'center', least: 0.6 });
  if (key === 'accent') {
    const colours = [style.own ?? glow, ...ACCENTS];
    return { kind: 'drawing', w, h: 24, shapes: (wide, high) => colours.flatMap((fill, i) => {
      const [x, y, r] = [(wide * (i + 0.5)) / all, high / 2, wide / all / 2];
      return i === at ? [{ d: circle(x, y, r * 1.28), fill: p.ink }, { d: circle(x, y, r * 0.92), fill }] : [{ d: circle(x, y, r * 0.62), fill }];
    }) };
  }
  // No shaking is an empty bar, but the smallest button still has a size.
  const none = key === 'shake' ? 1 : 0;
  return { kind: 'bar', id: `much-${key}`, w, h, value: (at + 1 - none) / (all - none), pieces: all - none, keep: true };
}

/**
 * The card that changes the game behind it while it is open. `rows`: { key, text, at, all, less, more, name }, as from
 * choiceOf in tune.mjs. It lies at the top, so that the car and the buttons under it are seen.
 */
export function tuneCard(about, { rows, notice = '' }) {
  const { words, tall, style } = about;
  const step = (key, text, by, sign, on) => iconButton(`turn:${key}:${by}`, sign, `${text}, ${by < 0 ? words.less : words.more}`, { size: 44, skin: 'quiet', off: !on });
  const line = ({ key, text, ...one }) => {
    const round = one.name || key === 'accent';
    const how = key === 'left' ? switchButton(`turn:${key}:1`, text, one.at === 1)
      : row([step(key, text, -1, round ? 'back' : 'less', one.less), shownOf({ key, ...one }, about), step(key, text, 1, round ? 'next' : 'more', one.more)], { gap: 5 });
    return row([say(text, 'body', { grow: 1, lines: 2, least: 0.7 }), how], { gap: 8, h: 44 });
  };
  const foot = pair(button('normal', words.to_normal, { h: 44 }), button('close', words.done, { skin: 'main', h: 44 }));
  const cells = rows.map(line);
  const more = notice ? [note(notice, { lines: 2 })] : [];
  const body = tall ? [say(words.tune, 'head', { tag: 'h2', align: style.surface === 'metal' ? 'center' : 'start' }), ...cells, ...more, foot]
    : [...cells, foot].reduce((lines, cell, i) => (i % 2 ? [...lines.slice(0, -1), [...lines.at(-1), cell]] : [...lines, [cell]]), [])
      .map((two) => row([...two, ...(two.length < 2 ? [{ h: 1 }] : [])].map((cell) => ({ ...cell, grow: 1 })), { gap: 24 })).concat(more);
  return { shade: null, parts: [{ name: 'card', place: 'top', fixed: true, make: () => col(body, { skin: 'card', w: tall ? 326 : 700, pad: tall ? [15, 20, 14, 20] : [8, 20, 10, 20], gap: tall ? 3 : 4 }) }] };
}

export const noPictureCard = (about) => cardScreen(about, { head: about.words.no_picture, body: [note(about.words.other_browser)] });
