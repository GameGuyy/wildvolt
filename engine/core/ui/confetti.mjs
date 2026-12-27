// Paper that falls when a race or a level is won, for a game that asks for it: `feel { confetti: 1 }`.

const MOST = 130;
/** Seconds until the last piece is down. */
export const FALLING = 5;

/** The pieces: { x, wide, high, colour, after, takes, sway, turn }, `x` a share of the width, the sizes in points. */
export function piecesOf(much, colours) {
  const part = (i, by) => (i * by) % 1; // even, and the same every time
  return Array.from({ length: Math.round(MOST * much) }, (_, i) => ({
    x: part(i, 0.618034), wide: 5 + part(i, 0.37) * 5, high: 8 + part(i, 0.73) * 7, colour: colours[i % colours.length],
    after: part(i, 0.449) * 1.6, takes: 2.2 + part(i, 0.831) * 1.2, sway: (part(i, 0.271) - 0.5) * 120, turn: 200 + part(i, 0.539) * 700,
  }));
}

/** The colours of a game with this palette. */
export const paperColours = (p) => [p.button.fill, p.gold, '#ff5fa8', '#2fd07a', '#ffffff', '#2fb4ff'];

/** All pieces as they lie in the air after `time` seconds, as shapes for the kit's pictures. */
export function fallingShapes(much, colours, w, h, time = 2) {
  return piecesOf(much, colours).flatMap(({ x, wide, high, colour, after, takes, sway, turn }) => {
    const t = (time - after) / takes;
    if (t <= 0 || t >= 1) return [];
    const angle = (turn * t * Math.PI) / 180;
    const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
    const [cx, cy] = [x * w + sway * t, -20 + (h + 40) * t];
    const corners = [[-1, -1], [1, -1], [1, 1], [-1, 1]].map(([a, b]) => [(a * wide) / 2, (b * high) / 2]).map(([a, b]) => [cx + a * cos - b * sin, cy + a * sin + b * cos]);
    return [{ d: corners.flatMap(([a, b], i) => [i ? 'L' : 'M', a, b]).concat('Z'), fill: colour }];
  });
}
