// The small game that `new` starts with. It works, and it is plain on purpose: it is there to be replaced.

/** A title that the language takes: no quote marks, line ends or odd characters. */
export function titleIn(text) {
  const title = String(text).replace(/["“”]/g, "'").replace(/\p{C}/gu, '').trim().slice(0, 40).trim();
  return title && !(title in {}) ? title : 'My Racing Game';
}

export const starter = (title) => [
  { name: 'game.kl', text: `// The game, its music and its looks. Replace everything here with your own.
game "${titleIn(title)}" { kind: racing, start_car: "Starter Car" }

music { mood: driving, tempo: 120, key: a_minor }

look plain_day {
  time: day, weather: clear, fog: 0.2
  sky: #5a93c8, horizon: #d5e3ea, sun: #fff3da
  ground: #6f7f56, road: #3d4048, line: #f2f2f2, glow: #35b0ff
}
` },
  { name: 'cars.kl', text: `car "Starter Car" {
  body: coupe, paint: #b8bcc4
  speed: 290, pull: 0.6, grip: 0.6, drift: 0.5, nitro: 0.5, stars: 0
}

car "Second Car" {
  body: wedge, paint: #3a5f8a
  speed: 315, pull: 0.7, grip: 0.7, drift: 0.6, nitro: 0.6, stars: 3
}
` },
  { name: 'tracks.kl', text: `track "Plain Loop" {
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
  { name: 'races.kl', text: `race "First Race" { track: "Plain Loop", laps: 2, rivals: 4, level: 0.2 }
race "Second Race" { track: "Plain Loop", laps: 3, rivals: 5, level: 0.65 }
` },
];
