import { page } from '../../dist/example.page.mjs';
import { fillPage } from '../../core/fill.mjs';

/** The web file of a game. */
export const buildGame = (game, { gameId, version }) => fillPage(page, game.title, { gameId, version, game });
