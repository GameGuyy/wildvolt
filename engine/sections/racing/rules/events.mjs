// What happens in one step of a race. The simulation and the referee tell it; the page, the watch and the kit read it.
import { clamp } from '../../../core/maths.mjs';

const MOST = 64;

/** `events` holds what this step told, out of the objects in `spare`. */
export const newEvents = () => ({ events: [], spare: Array.from({ length: MOST }, () => ({ kind: '', car: 0, power: 0, other: -1, n: 0 })) });

/** Tells what happened in this step. The objects are used again in the next one. */
export function tell(race, kind, car, power, other = -1, n = 0) {
  if (race.events.length === MOST) return;
  const event = race.spare[race.events.length];
  event.kind = kind;
  event.car = car.index;
  event.power = clamp(power, 0, 1);
  event.other = other;
  event.n = n;
  race.events.push(event);
}
