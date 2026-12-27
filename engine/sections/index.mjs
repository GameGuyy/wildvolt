// The kinds of game that the kit makes, in the order in which it names them. README.md says what a section provides.
import racing from './racing/index.mjs';

export const READY = [racing];

/** Kinds that are planned. They are named so that an AI can say plainly that they cannot be made yet. */
export const COMING = ['shooter', 'puzzle', 'arcade', 'horror', 'sports'];
