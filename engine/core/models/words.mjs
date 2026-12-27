// Everyday words that people write for the words of the model language. A colour may simply be named; every other word is
// answered with the line to write instead, so that a file never holds two words for one thing.

export const COLOURS = {
  red: '#d8362c', orange: '#f08a24', yellow: '#f2c530', gold: '#d8a530', green: '#4a9a48', lime: '#9ccc3c', teal: '#2aa08c', cyan: '#3cc0d8', blue: '#2f6fd0', navy: '#26355c',
  purple: '#7a4cb0', violet: '#9a6ad8', pink: '#f08ab0', brown: '#7a5030', tan: '#c8a06c', beige: '#e6d8b8', cream: '#f4ecd8', white: '#f4f2ec', silver: '#b8bec6', grey: '#80858c', black: '#22242a',
};
const SPELT = { gray: 'grey', turquoise: 'teal', magenta: 'pink', maroon: 'red' };
/** The colour that a word names, or undefined. */
export function colourOf(word) {
  const low = word.toLowerCase(); const name = Object.hasOwn(SPELT, low) ? SPELT[low] : low;
  return Object.hasOwn(COLOURS, name) ? COLOURS[name] : undefined;
}

/** Turns { trainers: 'sneakers runners' } round, so that each everyday word leads to ours. */
const turned = (table) => new Map(Object.entries(table).flatMap(([ours, theirs]) => theirs.split(' ').map((word) => [word, ours])));
const BASES = turned({
  person: 'human people man woman boy girl kid child teen teenager guy lady male female hero heroine character player runner npc zombie soldier guard knight robot villain enemy ninja pirate',
  dog: 'puppy pup doggy doggo hound beagle retriever',
});
const KEYS = turned({
  top: 'shirt tshirt hoodie jacket jumper sweater coat torso clothes outfit', bottom: 'trousers pants jeans joggers shorts skirt legs',
  shoes: 'shoe sneakers trainers boots feet footwear', pack: 'bag backpack rucksack',
  hair: 'hairstyle hair_style haircut', eyes: 'eye eye_colour', figure: 'gender sex', build: 'body body_type physique', expression: 'mood emotion', height: 'tall',
  size: 'height scale', skin: 'skin_colour skin_tone', hat: 'cap helmet headwear',
  colour: 'fur fur_colour coat_colour main_colour', belly_colour: 'belly chest_colour', collar: 'collar_colour', tail_kind: 'tail_type', trim: 'accent accent_colour', wear: 'dirt damage age_wear',
});
const VALUES = turned({
  trainers: 'sneakers runners', trousers: 'pants', tshirt: 'tee t_shirt', jumper: 'sweater pullover', none: 'bald nothing no', brawny: 'strong muscular buff',
  heavy: 'fat big', slim: 'thin skinny lean', athletic: 'fit sporty',
  feminine: 'female woman girl', masculine: 'male man boy', child: 'kid young', adult: 'grown grown_up', smile: 'happy smiling', calm: 'neutral',
  backpack: 'bag rucksack', toon: 'cartoon', flop: 'floppy', yes: 'true on', no: 'false off',
});
/** What to write for an everyday word where a base, a key or a value stands; undefined when nothing is known. */
export const baseFor = (word) => BASES.get(word.toLowerCase());
export const keyFor = (word) => KEYS.get(word.toLowerCase());
export const valueFor = (word) => VALUES.get(word.toLowerCase());
/** The key as this language spells it: `top_color` is top_colour. */
export const spelt = (key) => key.replace(/color$/i, 'colour');
