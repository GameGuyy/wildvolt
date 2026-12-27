// The cards of every game that hold some words and a line to copy: moving progress, and the phone test.
import { button, cardScreen, field, note, pair, row } from './parts.mjs';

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

export const noPictureCard = (about) => cardScreen(about, { head: about.words.no_picture, body: [note(about.words.other_browser)] });
