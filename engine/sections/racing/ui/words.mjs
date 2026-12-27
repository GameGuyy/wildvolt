// The words of racing that a player reads, beside those of the core: see core/ui/texts.mjs for what a line holds.
// `testing` stands there too, and says here who plays.

import { FEELS } from '../../../core/ui/tune.mjs';
import { CAST_WORDS, REWARD_WORDS } from './reward-words.mjs';
import { STEERS } from './steers.mjs';

export const WORDS = {
  // The garage
  garage: ['Garage', 9], race: ['Race', 8], locked: ['Locked', 8], speed: ['Speed', 9], grip: ['Grip', 9], nitro: ['Nitro', 9], drift: ['Drift', 9],
  car_before: ['Car before', 24], next_car: ['Next car', 24], race_before: ['Race before', 24], next_race: ['Next race', 16], first_race: ['First race', 16],
  car_of: ['Car {n} of {all}', 24], need_star: ['Win {n} more star to drive it', 40], need_stars: ['Win {n} more stars to drive it', 40],
  one_lap: ['1 lap', 12], laps: ['{n} laps', 12], sprint: ['Sprint', 9], day: ['Day', 9], dusk: ['Dusk', 9], night: ['Night', 9], rain: ['rain', 9], dust: ['dust', 9], snow: ['snow', 9],
  best: ['Best {time}', 12], one_rival: ['1 rival', 14], rivals: ['{n} rivals', 14],
  // The race
  lap: ['Lap', 6], speed_unit: ['km/h', 5], first: ['1st', 5], second: ['2nd', 5], third: ['3rd', 5], later: ['{n}th', 5],
  go: ['Go!', 9], last_lap: ['Last lap', 16], win: ['You win!', 12], finish: ['Finish', 12],
  perfect: ['Perfect {nitro:small}!', 20], near_miss: ['Near miss', 20], crash: ['Crash!', 20], knockout: ['Knockout!', 20], knocked_out: ['Knocked out!', 20],
  spin: ['spin', 9], roll: ['roll', 9], flip: ['flip', 9], trick: ['trick', 9], double: ['double', 9], triple: ['triple', 9],
  hint_buttons: ['Hold an arrow to steer.', 60], hint_drag: ['Drag from side to side to steer.', 60], hint_tilt: ['Tilt your phone to steer.', 60],
  hint_drift: ['Hold {drift} while you steer. It fills your {nitro:small}.', 80], hint_nitro: ['Touch {nitro} for a burst of speed.', 60],
  hint_again: ['Touch {nitro}, then again in the yellow part of the ring.', 80],
  no_tilt: ["This phone can't feel tilting here. Steering is back to buttons.", 80], testing: ['Testing. The game drives by itself for a moment.', 70],
  // After it
  again: ['Again', 10], your_time: ['Your time', 16], you: ['You', 9], came: ['You came {place}', 30], new_best: ['New best time!', 24], new_car: ['New car: {car}', 16],
  no_stars: ['Finish in the first three to win stars.', 60],
  // Ways to steer
  steering: ['Steering', 12], by_buttons: ['Buttons', 9], by_drag: ['Drag', 9], by_tilt: ['Tilt', 9],
};

/** What the blocks `words`, `feel` and `controls` of a racing game can hold. */
export const OURS = { texts: { ...WORDS, ...REWARD_WORDS, ...CAST_WORDS }, feels: FEELS, steers: STEERS };
