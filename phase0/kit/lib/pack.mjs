import { page } from './board.generated.mjs';
import { fillPage } from './fill.mjs';

/**
 * One web page with everything inside it.
 * @param {{ title: string, gameId: string, version: number }} game
 * @returns {string}
 */
export const buildWebFile = ({ title, gameId, version }) => fillPage(page, title, { gameId, version });
