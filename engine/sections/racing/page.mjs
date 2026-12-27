import { page } from '../../dist/racing.page.mjs';
import { fillPage } from '../../core/fill.mjs';
import { letterStyles } from '../../core/kit/fonts.mjs';
import { shorter } from './rules/track.mjs';

/**
 * A finished game: one web page with everything inside it.
 * @param {object} game what `compile` gives
 * @param {{ gameId: string, version: number }} about
 * @returns {string}
 */
export const buildGame = (game, { gameId, version }) => fillPage(page, game.title, { gameId, version, game: shorter(game) }, letterStyles(game));
