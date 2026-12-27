// Games of other sizes than the sample, on its roads: one car and one race, one car and eight races, five cars and three.
import { files } from './sample.mjs';

const text = (name) => files.find((file) => file.name === name).text.replaceAll('\r\n', '\n');
const [cars, races, tracks, game] = ['cars.wv', 'races.wv', 'tracks.wv', 'game.wv'].map(text);
const only = (from, type, names) => from.split(new RegExp(`\\n(?=${type} ")`)).filter((part) => names.some((name) => part.includes(`${type} "${name}"`))).join('\n');
const make = (parts) => Object.entries({ 'game.wv': game, 'tracks.wv': tracks, ...parts }).map(([name, body]) => ({ name, text: body }));
/** The game file with only the looks that begin with these words. */
const looks = (...kept) => game.split(/\n(?=look )/).filter((part) => !part.startsWith('look ') || kept.some((word) => part.startsWith(`look ${word}`))).join('\n');
const REWARDS = '\nrewards { on: yes, coins: normal }\n';
const oneCar = only(cars, 'car', ['Comet']);

export const SIZES = {
  'one car and one race': make({
    'cars.wv': oneCar, 'races.wv': `race "Only Rain" { track: "Harbour Run", laps: 1, rivals: 5, level: 0.4 }${REWARDS}`, 'tracks.wv': only(tracks, 'track', ['Harbour Run']),
    'game.wv': looks('harbour'),
  }),
  'one car and eight races': make({ 'cars.wv': oneCar, 'races.wv': races.split('\n').filter((line) => line.startsWith('race')).join('\n') + REWARDS }),
  'five cars and three races': make({
    'cars.wv': [2, 6, 10, 14].reduce((all, stars, i) => all.replace(`stars: ${stars} `, `stars: ${i + 1} `).replace(`stars: ${stars}\n`, `stars: ${i + 1}\n`), cars),
    'races.wv': `race "First Rain" { track: "Harbour Run", laps: 1, rivals: 5, level: 0.2 }
race "Salt Shaker" { track: "Salt Road", laps: 2, rivals: 6, level: 0.5 }
race "Last Light" { track: "Glass Mile", laps: 1, rivals: 7, level: 0.8 }${REWARDS}`,
    'tracks.wv': only(tracks, 'track', ['Harbour Run', 'Salt Road', 'Glass Mile']),
    'game.wv': looks('harbour', 'salt', 'neon'),
  }),
};
