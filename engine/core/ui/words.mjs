// The words `style { ... }` and `screen playing { ... }` of the game language, for any section that has styles.
import { fillOrUsual, onlyBlock, place, quote, suggest, word } from '../lang.mjs';
import { styleFields, styleNotes, wholeStyle } from './style.mjs';

/** The fields of both blocks, for a section's language. `styles` and `screens` are as in sections/racing/ui/styles.mjs. */
export function uiFields(styles, screens) {
  const of = ({ arrange, parts }) => ({
    ...(arrange.length ? { arrange: word(arrange, null) } : {}),
    ...Object.fromEntries(Object.entries(parts).map(([name, stays]) => [name, place(Object.keys(parts), stays)])),
  });
  const fields = Object.fromEntries(Object.entries(screens).map(([name, screen]) => [name, of(screen)]));
  return {
    style: styleFields(styles),
    screen(block, reader) {
      if (Object.hasOwn(fields, block.name)) return fields[block.name];
      if (block.name) reader.report(block.line, `There is no screen ${quote(block.name)}. ${suggest(block.name, Object.keys(fields))}`);
      return Object.assign({}, ...Object.values(fields));
    },
  };
}

/**
 * { style, screens } of a game, with every value filled in from the complete style that it is based on. Each of
 * `screens` is { arrange, usual, places }: `usual` is where the style has the parts, `places` where the game wants them.
 */
export function uiOf(blocks, styles, screens, reportIn) {
  const block = onlyBlock(blocks, 'style', reportIn);
  const report = (line, text, level) => reportIn(block.file, line, text, level);
  const style = wholeStyle(fillOrUsual(block, styleFields(styles), report), styles);
  if (block) for (const { about, text } of styleNotes(style)) report(block.lines[about] ?? block.line, text, 'note');
  const base = styles[style.base].screens;
  const seen = {};
  const whole = Object.fromEntries(Object.keys(screens).map((name) => {
    const { arrange, ...usual } = base[name] ?? {};
    return [name, { arrange: arrange ?? null, usual, places: {} }];
  }));
  for (const one of blocks.filter(({ type }) => type === 'screen')) {
    if (!Object.hasOwn(screens, one.name)) continue; // told already
    if (seen[one.name]) reportIn(one.file, one.line, `There is already a screen ${one.name} in ${seen[one.name].file} on line ${seen[one.name].line}. Keep one.`);
    seen[one.name] = one;
    const { arrange, ...places } = one.values;
    if (arrange) whole[one.name].arrange = arrange;
    for (const [part, where] of Object.entries(places)) if (where) whole[one.name].places[part] = where;
  }
  return { style, screens: whole };
}
