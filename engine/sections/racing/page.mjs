import { page } from '../../dist/racing.page.mjs';
import { fillPage } from '../../core/fill.mjs';
import { letterStyles } from '../../core/kit/fonts.mjs';
import { shorter } from './rules/track.mjs';
import { CODED, uses } from './uses.mjs';

/** What the file of a game holds of it. By which numbers a race is judged is for the kit alone. */
const packed = (game) => ({ ...shorter(game), races: game.races.map(({ judge, ...race }) => race) });

/**
 * A finished game: one web page with everything inside it.
 * @param {object} game what `compile` gives
 * @param {{ gameId: string, version: number }} about
 * @returns {string}
 */
export const buildGame = (game, { gameId, version }) => fillPage(page, game.title, { gameId, version, game: packed(game) }, { letters: letterStyles(game), uses: uses(game), coded: CODED });
