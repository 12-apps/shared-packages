/**
 * Poll `read()` until it stops changing for `quietMs`, or give up at
 * `timeoutMs` and return whatever it last read. A POSITIVE wait — for an
 * in-flight animation (the strip's own smooth `scrollTo`) to finish — belongs
 * here, polling, rather than behind one fixed delay plus a single sample:
 * FUT-2882 found that exact shape flakes under a loaded CI runner, because
 * the animation's real length is outside this file's control.
 */
export async function waitForSettled(read: () => Promise<number>, timeoutMs = 5000, quietMs = 200): Promise<number> {
  const deadline = Date.now() + timeoutMs;
  let last = await read();
  let lastChangedAt = Date.now();
  while (Date.now() < deadline) {
    // eslint-disable-next-line no-await-in-loop -- polling is sequential by nature: each read must follow the previous
    await new Promise((resolve) => {
      setTimeout(resolve, 50);
    });
    // eslint-disable-next-line no-await-in-loop -- see above
    const current = await read();
    if (current !== last) {
      last = current;
      lastChangedAt = Date.now();
    } else if (Date.now() - lastChangedAt >= quietMs) {
      return last;
    }
  }
  return last;
}
