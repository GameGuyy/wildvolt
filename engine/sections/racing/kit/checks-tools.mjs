// What the checks of races, vehicles and roads share.

export const q = (name) => JSON.stringify(name);
/** Where a finding is, from what the finder gives. */
export const at = ({ file, line }) => (file ? `${q(file)} line ${line}` : 'the game');
export const by = (runs, ...styles) => runs.filter(({ style }) => styles.includes(style));
export const pairs = (list) => list.flatMap((a, i) => list.slice(i + 1).map((b) => [a, b]));

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
/** How far two colours are from each other. */
export const apart = (a, b) => Math.hypot(...rgb(a).map((v, i) => v - rgb(b)[i]));
