// Judges the races of a playtest: how long and how hard they are, and whether they differ.
import { at, by, q } from './checks-tools.mjs';
import { STUCK, middleOf, sumUp } from './person.mjs';
import { LONGEST, middle, roadOf } from './playtest.mjs';
import { MOST_STARS } from '../rules/rewards.mjs';
import { piecesOf } from './road.mjs';

/**
 * What a race is judged by. These are the numbers of a plain race; a format brings those that differ in `race.judge`.
 * - `time`: under so many seconds it is short, and over so many long. `best`: what works best. `first`: `time` for the first race
 *   of a game with rewards, as a player should have the first coins within a minute. A format gives all three, or none.
 * - `hard`: the first race is hard when the average driver has a star less often than this. `easy`: a later one is easy when
 *   the hurried driver wins as often as this, which is with all stars.
 * - `bends`: more metres than this with no bend, ramp or shortcut are dull; 0 where nobody misses them. `drifts`: should there be any?
 */
const USUAL = { time: [40, 200], best: [60, 150], first: [25, 60], hard: 0.5, easy: 0.7, bends: 700, drifts: true };
export const judgeOf = (race) => ({ ...USUAL, ...race.judge });

export function checkRaces(game, results, find, tell) {
  results.races.forEach(({ car, long, runs, extra }, i) => {
    const race = game.races[i];
    const title = `race ${i + 1} ${q(race.name)}`;
    const line = (key) => at(find.at('race', race.name, key));
    const { time: lengths, best, first, hard, easy } = judgeOf(race);
    const works = `${best[0]} to ${best[1]} s works best`;
    const { def, track } = roadOf(game, race);
    // Laps can only be changed on a loop, and one lap is the least.
    const own = at(find.at('track', def.name));
    const shorter = track.loop && race.laps > 1 ? `fewer laps (${line('laps')})` : `a shorter track (${own})`;
    const longer = track.loop && race.laps < 10 ? `more laps (${line('laps')})` : `a longer track (${own})`;
    if (long) {
      tell('FAIL', `${title}: not raced, it would take about ${Math.round(long / 60)} minutes`, shorter);
      return;
    }
    const pieces = piecesOf(game, race);
    const place = (s) => at(find.piece(def.name, pieces.at(s).index));
    const out = runs.filter(({ finished }) => !finished);
    // A stuck car is the reason, an unfinished race only what follows from it.
    const stuck = runs.find((run) => run.stuck !== null);
    if (stuck) {
      const unfinished = out.length ? `, and ${out.length} of ${runs.length} test races were not finished` : '';
      tell('FAIL', `${title}: a car stood still at ${stuck.stuck} m${unfinished}`, `widen or straighten the road there (${place(stuck.stuck)})`);
    } else if (out.length) tell('FAIL', `${title}: ${out.length} of ${runs.length} test races were not finished in ${LONGEST} s`, shorter);
    if (out.length) return;

    const time = middle(by(runs, 'average').map((run) => run.time));
    const opening = i === 0 && Boolean(extra);
    const [short, most] = opening ? first : lengths;
    if (time > lengths[1]) tell('WARN', `${title}: takes ${Math.round(time)} s, long for a phone game`, `${shorter}; ${works}`);
    else if (time > most) tell('WARN', `${title}: takes ${Math.round(time)} s, long for the first race`, `${shorter}; a player should win the first coins within ${most} s`);
    if (time < short) tell('WARN', `${title}: over in ${Math.round(time)} s`, `${longer}; ${works}`);

    const share = (style, least) => by(runs, style).filter(({ stars }) => stars >= least).length / by(runs, style).length;
    const wins = (style) => share(style, MOST_STARS);
    const top = (style) => share(style, 1);
    const { level, rivals } = race;
    // Three stars are a win and one is a place in the first three, but where a race has rules of its own.
    const [won3, won1] = race.rules ? ['won all stars', 'won a star'] : ['won', 'came in the first three'];
    const lower = rivals && level > 0 ? `lower level from ${level} to about ${Math.max(0, level - 0.2).toFixed(2)} (${line('level')})` : `gentler bends or a wider road (${own})`;
    // The level alone changes little: rivals follow the speed of the player's car.
    const harder = [
      ...(level < 0.85 ? [`raise level from ${level} to about ${Math.min(1, level + 0.25).toFixed(2)} (${line('level')})`] : []),
      ...(rivals < 7 ? [`${level < 0.85 ? '' : 'raise '}rivals from ${rivals} to ${Math.min(7, rivals + 2)} (${line('rivals')})`] : []),
    ].join(' and ') || `tighter bends in its track (${own})`;
    if (extra) {
      const won = (list) => list.filter(({ stars }) => stars === MOST_STARS).length;
      const cannot = (who, list) => list && !won(list) && tell('FAIL', `${title}: ${who} never won in ${list.length} tries by the careful driver`, `${lower}, or let a quicker car open earlier`);
      if (wins('careful') === 0) cannot('a player who was always second before', by(runs, 'careful'));
      else {
        cannot('a player who won everything before', extra.first);
        cannot('in the second round, a player who was always second', extra.again);
      }
      if (extra.plain && won(extra.plain) * 2 >= extra.plain.length) {
        tell('FAIL', `${title}: too easy, a driver without drift and nitro won ${won(extra.plain)} of ${extra.plain.length} tries`, harder);
      }
    }
    if (extra && wins('careful') === 0) return;
    if (top('careful') === 0) {
      tell('FAIL', `${title}: too hard, not even the careful driver ${won1} with ${q(car)}`, `${lower}, or let a quicker car open earlier`);
    } else if (wins('careful') === 0) {
      tell('WARN', `${title}: too hard, the careful driver never ${won3} with ${q(car)}`, `${lower}, or let a quicker car open earlier`);
    } else if (top('average') === 0) {
      tell('WARN', `${title}: too hard, the average driver never ${won1} with ${q(car)}`, lower);
    } else if (i === 0 && top('average') < hard) {
      tell('WARN', `${title}: hard for a first race, the average driver ${won1} in ${Math.round(top('average') * 100)}% of tries`, lower);
    } else if (i >= Math.max(1, game.races.length / 2) && wins('hurried') >= easy) {
      tell('WARN', `${title}: too easy, even the hurried driver ${won3} in ${Math.round(wins('hurried') * 100)}% of tries with ${q(car)}`, harder);
    }
  });

  const person = results.people && middleOf(results.people);
  if (person && sumUp(person).stuck) {
    const last = person.rows.slice(-STUCK);
    const { index } = last[0];
    const { name, level, rivals } = game.races[index];
    const fix = rivals && level > 0 ? `lower level from ${level} to about ${Math.max(0, level - 0.2).toFixed(2)} (${at(find.at('race', name, 'level'))})` : `gentler bends or a wider road (${at(find.at('track', game.races[index].track))})`;
    tell('FAIL', `race ${index + 1} ${q(name)}: a person who makes mistakes is stuck, ${STUCK} finishes one after the other without a star${game.races[index].rules ? '' : ` (places ${last.map(({ place }) => place).join(', ')})`}`,
      `${fix}${game.rewards.help === false ? ', or take help: no out of the rewards' : ''}`);
  }

  if (game.races.length > 2 && game.races.at(-1).level <= game.races[0].level) {
    const { name } = game.races.at(-1);
    tell('WARN', `the last race ${q(name)} has level ${game.races.at(-1).level}, no higher than the first`, `let level rise from race to race, as from 0.2 to 0.9 (${at(find.at('race', name, 'level'))})`);
  }
  const told = new Set();
  for (const a of game.races) {
    const alike = game.races.filter((b) => !told.has(b) && a.track === b.track && a.laps === b.laps && a.rivals === b.rivals && Math.abs(a.level - b.level) < 0.1);
    if (told.has(a) || alike.length < 2) continue;
    for (const race of alike) told.add(race);
    const names = alike.map(({ name }) => q(name));
    const which = names.length > 4 ? `${names.slice(0, 3).join(', ')} and ${names.length - 3} more` : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    tell('WARN', `races ${which} are the same race`, `another track, or other laps, rivals and level (${at(find.at('race', alike[1].name))})`);
  }
}
