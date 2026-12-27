// The complete styles of racing. Each is a product of its own: what panels are made of, how the screens are arranged,
// letters, motion and the sound of buttons. A game's `style` and `screen` blocks change single values of one of them.
//
// `screens.playing` says where each part stands, for a phone held sideways, and `tall` what is different upright.

export const STYLES = {
  /** Dark angled glass, slanted narrow letters, quick. The bright colour is that of the place that is raced in. */
  street: {
    surface: 'glass',
    usual: {
      accent: null, second: '#ffd23f', panel: '#0b0d14', panel_see: 0.74, letters: 'narrow', corners: 'cut', border: 0, slant: true, icons: 'line', motion: 'snap', taps: 'click',
    },
    screens: {
      start: { arrange: 'poster' }, menu: { arrange: 'sides' }, pause: { arrange: 'side' }, finish: { arrange: 'side' },
      playing: {
        place: 'top_left', lap: { under: 'place' }, clock: { under: 'lap' }, pause: 'top_right', map: { beside: 'pause' },
        speed: 'bottom', nitro_bar: { under: 'speed' }, steering: 'bottom_left', buttons: 'bottom_right',
        tall: { speed: { under: 'pause' }, map: 'top' },
      },
    },
  },
  /** A racing notebook: cut paper, ink, tape, stickers and a rubber stamp, in handwriting. Everything hops. */
  paper: {
    surface: 'paper',
    usual: {
      accent: '#cf3a21', second: '#2f7fc4', panel: '#fbf2dc', panel_see: 1, letters: 'hand', corners: 'round', border: 2.5, slant: false, icons: 'solid', motion: 'bounce', taps: 'soft',
    },
    screens: {
      start: { arrange: 'sign' }, menu: { arrange: 'stack' }, pause: { arrange: 'note' }, finish: { arrange: 'report' },
      playing: {
        place: 'top_left', lap: { beside: 'place' }, clock: { under: 'lap' }, map: { under: 'place' }, pause: 'top_right',
        speed: { beside: 'pause' }, nitro_bar: { under: 'speed' }, steering: 'bottom_left', buttons: 'bottom_right',
        tall: { speed: { under: 'pause' } },
      },
    },
  },
  /** The dashboard of an old sports car: polished metal, round dials with a red needle, wide capitals, slow and heavy. */
  chrome: {
    surface: 'metal',
    usual: {
      accent: '#d3172a', second: '#f2a900', panel: '#cfd5dc', panel_see: 1, letters: 'wide', corners: 'pill', border: 0, slant: false, icons: 'solid', motion: 'slide', taps: 'metal',
    },
    screens: {
      start: { arrange: 'badge' }, menu: { arrange: 'big_car' }, pause: { arrange: 'band' }, finish: { arrange: 'podium' },
      playing: {
        place: 'top', lap: { beside: 'place' }, clock: { beside: 'lap' }, map: 'top_left', pause: 'top_right',
        speed: { under: 'pause' }, nitro_bar: { under: 'speed' }, steering: 'bottom_left', buttons: 'bottom_right',
        tall: { place: 'top_left', lap: { under: 'place' }, clock: { under: 'lap' }, map: { beside: 'pause' } },
      },
    },
  },
};

/** What each screen can be asked for: its arrangements, its parts, and why a part cannot be turned off. */
export const SCREENS = {
  start: { arrange: ['poster', 'sign', 'badge'], parts: {} },
  menu: {
    arrange: ['sides', 'stack', 'big_car'],
    parts: {
      name: '', stars: '', settings: 'the player needs it', car: 'the player chooses the car there', race: 'the player chooses the race there', go: 'it starts the race',
      // Only in a game with rewards
      coins: '', upgrades: 'the coins are spent there', goal: '', rival: '', why: '', paint: '', shop: '', shelf: 'the player buys there',
    },
  },
  playing: {
    arrange: [],
    parts: {
      place: '', lap: '', clock: '', map: '', speed: '', nitro_bar: '', pause: 'without it the player cannot stop',
      steering: 'without it the player cannot steer', buttons: 'without them the player has no drift and no nitro',
      goal: '', rival: '', // only in a game with rewards
    },
  },
  pause: { arrange: ['side', 'note', 'band'], parts: {} },
  // Only in a game with rewards
  finish: { arrange: ['side', 'report', 'podium'], parts: { coins: '', goal: '', pay: '', rival: '', new_car: '' } },
};
