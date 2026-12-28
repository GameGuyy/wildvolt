// The three tables that `play` prints for a game with rewards: what a player owns, earns and buys who is always second, one
// who wins everything, and one who makes mistakes. An AI reads them to see at once whether the coins, the cars and the rivals fit together.
import { ROUNDS, walk } from '../rules/plan.mjs';
import { MOST_BEAT } from '../rules/purse.mjs';
import { LINES, MOST_STEPS, rivalSpeed, topOf } from '../rules/rewards.mjs';
import { goalSays } from '../rules/watch.mjs';
import { middleOf, sumUp } from './person.mjs';
import { STYLES } from './playtest.mjs';

const some = (n, word) => `${n} ${word}${n === 1 ? '' : (word.endsWith('sh') ? 'es' : 's')}`;
const owned = (car, steps) => `${JSON.stringify(car)} ${LINES.map((line) => steps[line]).join('-')}`;

/** How each of these ended: by place, and by stars in a race that has rules of its own. */
const ends = ({ rules }, runs) => runs.map(({ place, stars }) => (rules ? stars : place)).join(' ');

/** How the race ended for the drivers with what this player owns, or '' when nobody raced that. */
function endsIn(race, record, player, round, own) {
  if (record.long) return 'not raced';
  const places = (runs) => ends(race, runs);
  const { runs, extra } = record;
  const told = [];
  if (round === 1 && player === 'first' && extra.first) told.push(`careful ${places(extra.first)}`);
  else if (round === 1) {
    told.push(...STYLES.map((style) => `${style} ${places(runs.filter((run) => run.style === style))}`));
    if (extra.plain) told.push(`without drift and nitro ${places(extra.plain)}`);
  } else if (extra.again && own) told.push(`careful ${places(extra.again)}`);
  return told.join(', ');
}

/** Round one of the person in the middle, finish by finish, and what came of the others. */
function personTable(game, people) {
  const person = middleOf(people);
  const { finishes, stars, bare, row, stuck } = sumUp(person);
  const others = people.filter((one) => one !== person).map((one) => (sumUp(one).stuck ? 'stuck' : sumUp(one).finishes)).join(' and ');
  return [
    `  A person who makes mistakes and tries a race again until there is a star${others ? ` (the middle one of ${people.length})` : ''}. `
    + `Each finish without a star makes the rivals of that race slower, each first place in a row the next ones faster:`,
    ...person.rows.map(({ index, car, steps, rivals, place, won, met, earned, buys, left }, i) => (
      `    ${i + 1} race ${index + 1} ${owned(car, steps)}, ${game.races[index].rivals ? `rivals at ${rivals}%` : 'no rivals'}: ${game.races[index].rules ? some(won, 'star') : `place ${place}`}${met ? ' and the goal' : ''}, +${earned} coins, then: ${buys.join(', ') || 'nothing'}, ${left} left.`)),
    `   ${stuck ? 'Stuck after' : 'Round one took'} ${some(finishes, 'finish')}, ${bare} without a star, never more than ${row} in a row. It ends with ${some(stars, 'star')}.${others ? ` The others: ${others} finishes.` : ''}`,
  ];
}

/** What the coins that are left can buy. */
function shopLine(game) {
  const { glow, paint, rival, flames, smokes } = game.rewards.shop;
  const left = (player) => walk(game, player).at(-1).left;
  const { name } = game.rivals.find(({ main }) => main);
  return `  The shop, for what never changes a race: ${some(flames.length, 'nitro flame')} and ${some(smokes.length, 'tyre smoke')} at ${glow} each, `
    + `the colours of ${JSON.stringify(name)} at ${rival} after ${MOST_BEAT} wins against that rival, `
    + `and the paint of a missed goal at ${paint} after round one. After both rounds ${left('second')} coins are left to the player who is always second, ${left('first')} to the one who wins everything.`;
}

export function tables(game, results) {
  const { pay, goal, prices, coins } = game.rewards;
  const row = (player, { round, index, wins, car, steps, earned, buys, left, won }) => {
    const race = game.races[index];
    const top = topOf(game.cars.find(({ name }) => name === car), steps);
    const came = endsIn(race, results.races[index], player, round, player === 'second');
    const bought = [...buys, ...won.map((name) => `opens ${JSON.stringify(name)}`)].join(', ') || 'nothing';
    return `    ${index + 1} ${owned(car, steps)}, ${race.rivals ? `rivals at ${Math.round(100 * rivalSpeed(race, top, round, 0, game.rewards.help === false ? 0 : wins) / top)}%` : 'no rivals'}, `
      + `goal: ${goalSays(race.goals[round - 1], game.words)}. +${earned} coins, then: ${bought}, ${left} left.${came ? ` ${race.rules ? 'Stars' : 'Places'}: ${came}` : ''}`;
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
    ...(results.people ? personTable(game, results.people) : []),
    ...(game.rewards.shop ? [shopLine(game)] : []),
  ];
}
