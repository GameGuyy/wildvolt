// The style and the light that a new game starts with, from the words of the person who wants it.

/** For each complete style but the usual one: the words that ask for it, also as people misspell them. */
const ASKED = {
  paper: /\b(cute|kids?|child(ren)?s?|toddlers?|draw(n|ing|ings)?|doodl\w*|sketch\w*|cartoon\w*|paper|crayons?|toys?|note ?book|comics?)\b/i,
  chrome: /\b(lux[aeu]r\w*|clas+ic\w*|chrome|vint[ai]ge|old.?timers?|elegant|posh|antique)\b/i,
};
const LIKE = { street: 'dark glass, quick', paper: 'a drawn notebook, cute', chrome: 'the dashboard of a classic car' };

/**
 * The same for the light. The first is the usual one. `look` is that block of game.wv; `scenery` stands along the road.
 * `asks`: words for an hour or a weather. Without any, `hints` count: words for a place or for children.
 */
export const LIGHTS = [
  { name: 'warm_dusk', scenery: ['palms', 'rocks', 'stands'], asks: /\b(dusk|sun ?sets?|evenings?|sun ?down|golden hour)\b/i, look: `  time: dusk, weather: clear, fog: 0.2
  sky: #4a2c6e, horizon: #ff9358, sun: #ffdca0
  ground: #46603f, road: #34323f, line: #ffe9c2, glow: #2ff0d0` },
  { name: 'neon_night', scenery: ['neon', 'towers', 'stands'], asks: /\b(nights?|nite|neon|midnigh?t|dark|moon\w*|cyber\w*|street rac\w*)\b/i, look: `  time: night, weather: clear, fog: 0.2
  sky: #0d1033, horizon: #7a2f8f, sun: #b9c8ff
  ground: #1d2a44, road: #23242f, line: #f4f0ff, glow: #ff3fa4` },
  { name: 'snowy_day', scenery: ['pines', 'rocks', 'stands'], asks: /\b(snow\w*|icy|ice(?! ?cream)|winter\w*|christmas|xmas|frost\w*|cold|arctic)\b/i, look: `  time: day, weather: snow, fog: 0.3
  sky: #6f9fd0, horizon: #f6dfe4, sun: #fff1dc
  ground: #dfe8f2, road: #4a5162, line: #ffd34d, glow: #ff4f5e` },
  { name: 'hot_desert', scenery: ['rocks', 'arches', 'stands'], hints: /\b(des+erts?|dunes?|sand\w*|dust\w*|canyons?|mars|safari|wild ?west)\b/i, look: `  time: day, weather: dust, fog: 0.25
  sky: #3f8fd0, horizon: #ffdca8, sun: #fff0c8
  ground: #cf8f4f, road: #4b4650, line: #fff4dc, glow: #12d8e8` },
  { name: 'rainy_evening', scenery: ['towers', 'cranes', 'stands'], asks: /\b(rain\w*|storm\w*|thunder\w*|wet)\b/i, look: `  time: dusk, weather: rain, fog: 0.35
  sky: #2c3f63, horizon: #e58a6a, sun: #ffd9b0
  ground: #35524c, road: #2b2f3a, line: #ffe9b0, glow: #ffc21f` },
  { name: 'sunny_day', scenery: ['palms', 'fields', 'stands'], asks: /\b(day ?(time|light)|sun(ny|shine)|bright)\b/i, hints: /\b(summer\w*|bea?ch\w*|tropic\w*|islands?|cute|kids?|child(ren)?s?|toddlers?|farms?)\b/i, look: `  time: day, weather: clear, fog: 0.15
  sky: #2f9be8, horizon: #ffe3b8, sun: #fff3cf
  ground: #5fae4a, road: #474a58, line: #fffbe8, glow: #ff5fa8` },
];

/** The entry whose words come first in what was said, with `why`: that word. Without one, the first entry. */
function chosen(list, words) {
  const said = list.map((one) => ({ one, hit: one.asks?.exec(words) })).filter(({ hit }) => hit).sort((a, b) => a.hit.index - b.hit.index)[0];
  return said ? { ...said.one, why: said.hit[0] } : { ...list[0], why: '' };
}

/** { base, why }: the first word that asks for a style decides; without one it is street, and `why` is empty. */
export const styleFor = (words) => chosen([{ base: 'street' }, ...Object.entries(ASKED).map(([base, asks]) => ({ base, asks }))], words);

/** { name, look, scenery, why } of the light, chosen in the same way; words for an hour or a weather count before the hints. */
export function lightFor(words) {
  const said = chosen(LIGHTS, words);
  return said.why ? said : chosen(LIGHTS.map((one) => ({ ...one, asks: one.hints })), words);
}

/** The lines for the reply of `new`. */
export function aboutStyle(words) {
  const { base, why } = styleFor(words);
  const light = lightFor(words);
  const because = (word) => (word ? `, because of "${word}"` : '');
  const others = Object.keys(LIKE).filter((one) => one !== base).map((one) => `${one} (${LIKE[one]})`).join(' or ');
  return [
    `Its screens have the style ${base} (${LIKE[base]})${because(why)}. For another, write style.wv with style { base: ... }: ${others}.`,
    `Its light is ${light.name.replace('_', ' ')}${because(light.why)}. To change it, change the look in game.wv.`,
  ].join('\n');
}
