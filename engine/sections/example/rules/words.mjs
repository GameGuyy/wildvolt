// The words of the example that a player reads, beside those of the core: see core/ui/texts.mjs for what a line holds.

export const WORDS = {
  menu: ['Menu', 9], play: ['Play', 12], play_again: ['Play again', 14], next_level: ['Next level', 24],
  lights: ['{n} of {all} lights', 24], won: ['won', 12], hint: ['Touch when the lantern is over the post', 60], lit: ['Lit', 20], still_dark: ['Still dark', 20],
};
/** What the blocks `words` and `feel` can hold. Nothing is held while playing, so there is no block `controls`. */
export const OURS = { texts: WORDS, feels: ['shake', 'buzz', 'camera_distance'] };
