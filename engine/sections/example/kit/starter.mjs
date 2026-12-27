// The small game that `new` starts with.
import { titleIn } from '../../../core/lang.mjs';

export const starter = (title) => [{ name: 'game.wv', text: `game "${titleIn(title, 'My Example Game')}" { kind: example }

look plain_day { time: day }

level "Plain Level" { look: plain_day, swings: 6, need: 3, speed: 0.4 }
` }];
