// The words of vehicles: what a player drives. For the shape of a part of the language see lang.mjs.
import { colour, number, quote, scopeOf, word } from '../../../../core/lang.mjs';

const NO_CARS = [
  [/(^|[ _-]|motor|super|dirt|quad)(bike|bicycle|cycle|scooter|moped)s?$/i, 'There are no bikes yet, only cars. The nearest is body: buggy, small, open and bouncy.'],
  [/(^|[ _-])(truck|lorry|van|bus|jeep|suv|pickup|tractor|tank)s?$/i, 'There are no trucks yet, only cars. The nearest is body: buggy with height: high.'],
];
/** What to say of a word for something that is no car, or undefined. */
export const noCar = (said) => NO_CARS.find(([words]) => words.test(said))?.[1];

const CAR = {
  body: { ...word(['wedge', 'coupe', 'muscle', 'rally', 'hyper', 'buggy'], 'coupe'), said: NO_CARS },
  paint: colour('#d8342c'), trim: colour('#15161c'),
  spoiler: word(['none', 'lip', 'wing', 'tall'], 'none'),
  stripe: colour('none', true),
  height: word(['low', 'normal', 'high'], 'normal'),
  speed: number(180, 450, 300), pull: number(0, 1, 0.5), grip: number(0, 1, 0.5), drift: number(0, 1, 0.5),
  nitro: number(0, 1, 0.5), stars: number(0, 120, 0, true),
};

/** Finds the car that the player starts with, and those that no player can ever open. */
function check(all) {
  const { game, made, find, missing, reportIn } = all;
  const wanted = game?.value.start_car;
  const starter = wanted ? find('car', wanted, game.block, 'start_car') : made.car.find(({ value }) => value.stars === 0);
  all.startCar = starter?.value.name ?? '';
  if (starter?.value.stars > 0) {
    reportIn(game.block.file, game.block.lines.start_car, `The start car ${quote(all.startCar)} needs ${starter.value.stars} stars. Give it stars: 0.`, 'error', scopeOf(starter.block, game.block));
  } else if (!starter && !wanted && made.car.length) missing('Every car needs stars. Give one car stars: 0 so that the player can start.');
  const most = made.race.length * 3;
  for (const { block, value } of made.car) {
    if (value.stars > most) {
      reportIn(block.file, block.lines.stars, `car ${quote(value.name)} needs ${value.stars} stars but ${made.race.length} races give at most ${most}.`, 'error', { scope: 'game' });
    }
  }
}

export const VEHICLES = {
  blocks: { car: { many: 'cars', most: 12, fields: CAR } },
  check,
  give: ({ made, startCar }) => ({ startCar, cars: made.car.map(({ value }) => value) }),
};
