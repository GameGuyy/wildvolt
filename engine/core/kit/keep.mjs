// Keeps what a section works out while it compiles a game, so that the next command does not pay for it again.

/** The time of the command is over. All that was worked out is kept, and the same command goes on from there. */
export class NotYet extends Error {}

/**
 * `get(key)` and `set(key, value)`, both with plain data; `set` throws NotYet once the clock is past `until`. `close()` ends
 * the work: it writes what this command asked for and forgets the rest. `far(text)` says how far the work is, for the message
 * of NotYet. `read` and `write` are those of the file, and `version` is anything that changes when the answers may.
 */
export function openKept({ version, read, write, every, until, clock = Date.now }) {
  let all = new Map();
  try {
    const found = JSON.parse(read());
    if (found.version === version) all = new Map(Object.entries(found.all));
  } catch {
    // Nothing was kept yet, or it cannot be read.
  }
  const used = new Map();
  let written = clock();
  let fresh = false;
  let done = '';
  const save = (what) => {
    write(JSON.stringify({ version, all: Object.fromEntries(what) }));
    written = clock();
    fresh = false;
  };
  return {
    far(text) { done = text; },
    get(key) {
      const value = all.get(key);
      if (value !== undefined) used.set(key, value);
      return value;
    },
    set(key, value) {
      all.set(key, value);
      used.set(key, value);
      fresh = true;
      const over = clock() > until;
      if (over || clock() - written >= every) save(all);
      if (over) throw new NotYet(`${done}, ${used.size} test games so far`);
    },
    close() { if (fresh) save(used); },
  };
}
