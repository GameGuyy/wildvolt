// What a vehicle can do besides the numbers of its block, in plain metres, seconds and factors. A car is the usual one: a
// vehicle holds in `ride` only what is different in it. Nothing here is ever worked out from a top speed while a race
// runs. A generator that wants a slow vehicle to slide sooner writes the lower number into its data.

export const RIDE = Object.freeze({
  // Its size in metres
  wide: 2, long: 4.4, tall: 1.3,
  /** Shares in a touch: the heavier one moves less. */
  mass: 1,
  // Factors on gaining speed, on holding a bend and on turning
  pull: 1, hold: 1, steer: 1,
  /** Metres a second, each second, under the brake; the least speed there, as it never quite stops; and what a slope does. */
  brake: 27, creep: 7, hill: 6,
  /** From which speed it slides, from which a wall wrecks it, and from which drivers begin a drift. */
  drift_from: 17, crash_from: 24, see: 25,
  /** The bar that fills each second by itself. */
  rest: 0,
  /** Seconds that sideways speed lasts. */
  skid: 0,
  /** Metres a second up and down by hand, between two heights; and the speed upwards of a jump. */
  rise: 0, low: 0, high: 0, jump: 0,
  /** Radians into a bend. */
  lean: 0,
});

export const rideOf = ({ ride }) => (ride ? { ...RIDE, ...ride } : RIDE);

/** Metres from the ground to the middle of a vehicle, around which it turns over. */
export const middleOf = ({ tall }) => 0.6 + (tall - RIDE.tall) / 2;

/** Metres between two rows of the grid, and within which two vehicles are looked at for a touch, by the longest in the race. */
export const rowsApart = (longest) => Math.max(9, longest + 3);
export const touchWithin = (longest) => Math.max(12, longest + 2);
