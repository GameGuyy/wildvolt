// The small game that `new` starts with. It works and has a face of its own, but it is there to be replaced.

import { titleIn } from '../../../core/lang.mjs';
import { lightFor, styleFor } from './style.mjs';

/** `wish`: what the person said about the game, for its light, cars and style. The style has a file of its own, so that it stays when the others are replaced. */
export function starter(title, wish = title) {
  const { name, look, scenery, cars: [first, second], track, races } = lightFor(wish);
  const painted = ([, paint, stripe]) => `paint: ${paint}, stripe: ${stripe}`;
  return [
    { name: 'game.wv', text: `// The game, its music and its looks. Replace everything here with your own.
game "${titleIn(title, 'My Racing Game')}" { kind: racing, start_car: "${first[0]}" }

music { mood: driving, tempo: 120, key: a_minor }

look ${name} {
${look}
}
` },
    { name: 'cars.wv', text: `car "${first[0]}" {
  body: coupe, ${painted(first)}, spoiler: lip
  speed: 290, pull: 0.6, grip: 0.6, drift: 0.5, nitro: 0.5, stars: 0
}

car "${second[0]}" {
  body: wedge, ${painted(second)}, spoiler: wing
  speed: 315, pull: 0.7, grip: 0.7, drift: 0.6, nitro: 0.6, stars: 2
}
` },
    { name: 'tracks.wv', text: `// A loop: to the right, with an S in the middle and a ramp on the way back.
track "${track}" {
  look: ${name}, width: 16, loop: yes
  straight 260 { boost at 170, scenery: ${scenery[0]} }
  turn right 90 radius 100 bank 6
  straight 60 { scenery: ${scenery[1]} }
  turn right 70 radius 80 bank 6
  turn left 70 radius 80 bank 6
  straight 60
  turn right 90 radius 90 bank 6
  ramp 18 height 2.5
  straight 240 { boost at 150, scenery: ${scenery[2]} }
  turn right 90 radius 110 bank 6
  straight 200
}
` },
    { name: 'races.wv', text: `race "${races[0]}" { track: "${track}", laps: 1, rivals: 4, level: 0.2 }
race "${races[1]}" { track: "${track}", laps: 3, rivals: 5, level: 0.65 }

rewards { on: yes, coins: normal }
` },
    { name: 'style.wv', text: `// How the screens look: street, paper or chrome. See: guide racing looks
style { base: ${styleFor(wish).base} }
` },
  ];
}
