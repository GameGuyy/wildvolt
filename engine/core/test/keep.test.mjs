// What a section works out while it compiles is kept between commands, also when the time of a command is over.
import test from 'node:test';
import assert from 'node:assert/strict';
import { NotYet, openKept } from '../kit/keep.mjs';

/** A file in memory and a clock that goes on by one with every answer. */
function place(text = '') {
  const it = { text, writes: 0, time: 0 };
  const open = (more = {}) => openKept({
    version: '1', read: () => it.text, write: (now) => { it.text = now; it.writes++; }, every: 10, until: Infinity, clock: () => it.time, ...more,
  });
  return { it, open };
}
/** Asks for some answers as a section does. Gives how many were not known. */
function work(kept, names) {
  let worked = 0;
  for (const name of names) if (kept.get(name) === undefined) { worked++; kept.set(name, { name }); }
  return worked;
}

test('an answer is worked out once, and one that is not needed any more is forgotten', () => {
  const { it, open } = place();
  const first = open();
  assert.equal(work(first, ['a', 'b', 'c']), 3);
  first.close();
  const second = open();
  assert.equal(work(second, ['a', 'c']), 0);
  assert.deepEqual(second.get('a'), { name: 'a' });
  second.close();
  assert.equal(it.writes, 1, 'nothing new, nothing written');
  const third = open();
  assert.equal(work(third, ['a', 'd']), 1);
  third.close();
  assert.equal(work(open(), ['a', 'd', 'b']), 1, 'b is gone');
});

test('work that takes longer than a command goes on in the next one', () => {
  const { it, open } = place();
  const names = Array.from({ length: 25 }, (_, i) => `n${i}`);
  let calls = 0;
  for (; calls < 10; calls++) {
    it.time = 0;
    const kept = open({ until: 7 });
    const step = { get: (key) => kept.get(key), set: (key, value) => { it.time++; kept.set(key, value); } };
    try {
      work(step, names);
      kept.close();
      break;
    } catch (error) {
      assert.ok(error instanceof NotYet);
    }
  }
  assert.equal(calls, 3, 'eight answers in each command');
});

test('who had to stop says how far it was', () => {
  const { it, open } = place();
  const kept = open({ until: 0 });
  kept.set('a', 1);
  kept.far('goals for 1 of 9 races');
  it.time = 1;
  assert.throws(() => kept.set('b', 2), (error) => error instanceof NotYet && error.message === 'goals for 1 of 9 races, 2 test games so far');
});

test('answers are written on the way, for a command that is cut off', () => {
  const { it, open } = place();
  const kept = open({ every: 5 });
  for (let i = 0; i < 12; i++) { it.time++; kept.set(`n${i}`, i); }
  assert.equal(it.writes, 2);
  assert.equal(work(open(), ['n0', 'n9']), 0);
});

test('a damaged file, or one of another version, counts as empty', () => {
  for (const text of ['', '{', 'null', '7', '{"version":"1"}', '{"version":"1","all":7}', '{"version":"0","all":{"a":1}}']) assert.equal(place(text).open().get('a'), undefined, text);
  assert.equal(place('{"version":"1","all":{}}').open().get('constructor'), undefined);
});
