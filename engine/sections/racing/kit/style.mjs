// The style that a new game starts with, from the words of the person who wants it.

/** For each complete style but the usual one: the words that ask for it, also as people misspell them. */
const ASKED = {
  paper: /\b(cute|kids?|child(ren)?s?|toddlers?|draw(n|ing|ings)?|doodl\w*|sketch\w*|cartoon\w*|paper|crayons?|toys?|note ?book|comics?)\b/i,
  chrome: /\b(lux[aeu]r\w*|clas+ic\w*|chrome|vint[ai]ge|old.?timers?|elegant|posh|antique)\b/i,
};
const LIKE = { street: 'dark glass, quick', paper: 'a drawn notebook, cute', chrome: 'the dashboard of a classic car' };

/** { base, why }: the first word that asks for a style decides; without one it is street, and `why` is empty. */
export function styleFor(words) {
  const found = Object.entries(ASKED).map(([base, asks]) => ({ base, hit: asks.exec(words) })).filter(({ hit }) => hit).sort((a, b) => a.hit.index - b.hit.index)[0];
  return found ? { base: found.base, why: found.hit[0] } : { base: 'street', why: '' };
}

/** One line for the reply of `new`. */
export function aboutStyle(words) {
  const { base, why } = styleFor(words);
  const others = Object.keys(LIKE).filter((one) => one !== base).map((one) => `${one} (${LIKE[one]})`).join(' or ');
  return `Its screens have the style ${base} (${LIKE[base]})${why ? `, because of "${why}"` : ''}. For another, write style.wv with style { base: ... }: ${others}.`;
}
