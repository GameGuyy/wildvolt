// Every word that the core shows a player, for the block `words { ... }`. A section adds a list of its own: see
// words.mjs beside this file. The kit fills the list for a game; the page and the pictures only read `game.words`.

/**
 * name: [the usual word, the most letters that every screen has room for]. `{n}` stands for something that is put in
 * while the game runs. The name of another word, as in `{nitro}`, stands for that word, `{nitro:small}` for the same
 * in the middle of a sentence.
 */
export const TEXTS = {
  touch: ['Touch to start', 20], made_by: ['', 40], getting_ready: ['Getting ready', 24],
  pause: ['Pause', 12], paused: ['Paused', 12], go_on: ['Go on', 14], start_again: ['Start again', 14],
  settings: ['Settings', 14], sound: ['Sound', 12], music: ['Music', 12], vibration: ['Vibration', 12], less_movement: ['Less movement', 18],
  tune: ['Make it yours', 18], button_size: ['Button size', 18], button_see_through: ['Button see-through', 18], left_handed: ['Left-handed', 18],
  sensitivity: ['Sensitivity', 12], camera_distance: ['Camera distance', 18], shaking: ['Shaking', 12], colour: ['Colour', 7], to_normal: ['Back to normal', 18], less: ['less', 10], more: ['more', 10],
  done: ['Done', 9], back: ['Back', 9], close: ['Close', 9],
  move_progress: ['Move progress', 18], move_how: ['Copy this line, and paste it into the game on another phone.', 80], your_progress: ['Your progress', 24],
  copy: ['Copy', 12], copied: ['Copied.', 20], copy_by_hand: ['Hold the line and choose Copy.', 50], paste_here: ['Paste a line here', 30], use_line: ['Use this line', 18],
  wrong_line: ["That line isn't right. Copy all of it and try again.", 80], moved: ['Progress moved to this phone. Better results that were here stay.', 90],
  not_kept: ["Progress won't be kept in this browser.", 60],
  stars_of: ['{n} of {all} stars', 30],
  test_phone: ['Test my phone', 18], testing: ['Testing. The game plays by itself for a moment.', 70], test_stopped: ['Test stopped', 22],
  test_leave: ['Leave the game open and untouched until the result comes.', 80], test_again: ['Test again', 16],
  runs_well: ['Your phone runs this well', 36], runs_badly: ['Your phone had some trouble', 36], send_line: ['Send this line back to the chat:', 50], result: ['Result', 24],
  no_picture: ["This phone can't draw this game", 40], other_browser: ['Try another browser, such as Chrome, or a newer phone.', 80],
};

/** A word with what is put into it. */
export const written = (text, put) => text.replace(/\{(\w+)\}/g, (hole, name) => put[name] ?? hole);
