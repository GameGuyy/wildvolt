// Work that can stop in the middle. A long job is a generator that yields every few milliseconds; whoever runs it decides
// whether to go straight on or to let the page draw first. The result is the same either way.

/** Runs a job to its end in one go. */
export function runNow(job) {
  for (;;) { const { done, value } = job.next(); if (done) return value; }
}
/** Runs a job in pieces of about `piece` milliseconds, and waits for `pause` between them. */
export async function runLater(job, { piece = 6, pause = () => new Promise((go) => { setTimeout(go); }), clock = () => performance.now() } = {}) {
  for (;;) {
    const from = clock();
    do { const { done, value } = job.next(); if (done) return value; } while (clock() - from < piece);
    await pause();
  }
}
/** Goes on with something that may be a job or may be finished already. */
export function* through(made) { return typeof made?.next === 'function' ? yield* made : made; }
