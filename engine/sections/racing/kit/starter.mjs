// The small game that `new` starts with. It works, and it is plain on purpose: it is there to be replaced.

import { titleIn } from '../../../core/lang.mjs';
import { styleFor } from './style.mjs';

/** `wish`: what the person said about the game, for its style. That has a file of its own, so that it stays when the others are replaced. */
export const starter = (title, wish = title) => [
  { name: 'game.wv', text: `// The game, its music and its looks. Replace everything here with your own.
game "${titleIn(title, 'My Racing Game')}" { kind: racing, start_car: "Starter Car" }

music { mood: driving, tempo: 120, key: a_minor }

look plain_day {
  time: day, weather: clear, fog: 0.2
  sky: #5a93c8, horizon: #d5e3ea, sun: #fff3da
  ground: #6f7f56, road: #3d4048, line: #f2f2f2, glow: #35b0ff
}
` },
  { name: 'cars.wv', text: `car "Starter Car" {
  body: coupe, paint: #b8bcc4
  speed: 290, pull: 0.6, grip: 0.6, drift: 0.5, nitro: 0.5, stars: 0
}

car "Second Car" {
  body: wedge, paint: #3a5f8a
  speed: 315, pull: 0.7, grip: 0.7, drift: 0.6, nitro: 0.6, stars: 2
}
` },
  { name: 'tracks.wv', text: `track "Plain Loop" {
  look: plain_day, width: 16, loop: yes
  straight 300 { boost at 180, scenery: fields }
  turn right 90 radius 110 bank 6
  straight 260
  turn right 90 radius 90 bank 6
  straight 300 { boost at 150 }
  turn right 90 radius 110 bank 6
  straight 240
}
` },
  { name: 'races.wv', text: `race "First Race" { track: "Plain Loop", laps: 1, rivals: 4, level: 0.2 }
race "Second Race" { track: "Plain Loop", laps: 3, rivals: 5, level: 0.65 }

rewards { on: yes, coins: normal }
` },
  { name: 'style.wv', text: `// How the screens look: street, paper or chrome. See: guide racing looks
style { base: ${styleFor(wish).base} }
` },
];
