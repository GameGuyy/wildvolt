// The two tables that `play` prints for a game with rewards: what a player owns, earns and buys who is always second, and
// one who wins everything. An AI reads them to see at once whether the coins, the cars and the rivals fit together.
import { ROUNDS, walk } from '../rules/plan.mjs';
import { LINES, MOST_STEPS, rivalSpeed, topOf } from '../rules/rewards.mjs';
import { STYLES } from './playtest.mjs';

/** How a goal is told in the kit's own words; the page has words of its own. */
export const goalText = ({ kind, size }) => ({
  no_walls: 'no walls', shortcuts: 'every shortcut', perfect_nitro: `${size} perfect nitros`, time: `under ${size} s`, long_drift: `a drift of ${size} s`,
}[kind]);

const places = (runs) => runs.map(({ place }) => place).join(' ');

/** Who came in where with what this player owns, or '' when nobody raced that. */
function placesIn(record, player, round, own) {
  if (record.long) return 'not raced';
  const { runs, extra } = record;
  const told = [];
  if (round === 1 && player === 'first' && extra.first) told.push(`careful ${places(extra.first)}`);
  else if (round === 1) {
    told.push(...STYLES.map((style) => `${style} ${places(runs.filter((run) => run.style === style))}`));
    if (extra.plain) told.push(`without drift and nitro ${places(extra.plain)}`);
  } else if (extra.again && own) told.push(`careful ${places(extra.again)}`);
  return told.join(', ');
}

export function tables(game, results) {
  const { pay, goal, prices, coins } = game.rewards;
  const row = (player, { round, index, car, steps, earned, buys, left, won }) => {
    const race = game.races[index];
    const top = topOf(game.cars.find(({ name }) => name === car), steps);
    const came = placesIn(results.races[index], player, round, player === 'second');
    const bought = [...buys, ...won.map((name) => `opens ${JSON.stringify(name)}`)].join(', ') || 'nothing';
    return `    ${index + 1} ${JSON.stringify(car)} ${LINES.map((line) => steps[line]).join('-')}, rivals at ${Math.round(100 * rivalSpeed(race, top, round) / top)}%, `
      + `goal: ${goalText(race.goals[round - 1])}. +${earned} coins, then: ${bought}, ${left} left.${came ? ` Places: ${came}` : ''}`;
  };
  const table = (player, title) => {
    const all = walk(game, player);
    // Nothing is left to say of the races after the last step is bought, when nobody raced them.
    const end = player === 'first' ? all.findIndex(({ round, steps }) => round === 2 && LINES.every((line) => steps[line] === MOST_STEPS)) : -1;
    const rows = end < 0 ? all : all.slice(0, end + 1);
    return [`  ${title}`, ...ROUNDS.flatMap((round) => [`   Round ${round}:`, ...rows.filter((one) => one.round === round).map((one) => row(player, one))])];
  };
  return [
    `Rewards, coins: ${coins}. A race pays ${pay.join(', ')} by place, a goal ${goal}; a step costs ${prices.join(', ')}. The car, its steps (${LINES.join('-')}), and what each race brings:`,
    ...table('second', 'A player who is always second and meets every other goal:'),
    ...table('first', 'A player who wins everything and meets every goal:'),
  ];
}
