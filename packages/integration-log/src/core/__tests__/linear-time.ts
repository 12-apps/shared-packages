import { setImmediate as eventLoopTurn } from 'node:timers/promises';

import { expect } from 'vitest';

/**
 * Asserts that `run` grows linearly with its input, not quadratically.
 *
 * A wall-clock ceiling fails on a slow CI runner while proving nothing on a fast
 * laptop, so the bound is relative: the same work on a 16x larger input may cost
 * at most 64x (linear is ~16x, quadratic ~256x). The gap is wide on purpose: a
 * CI runner measured 17.7x for a linear scan at a 4x step, and 26.6x, 33.5x and
 * 37.9x at an 8x step (FUT-6161), so an 8x step left a quadratic scan (64x)
 * too close to noise to tell apart. An absolute ceiling still catches a hang.
 * `build(2)` is the largest input; `build(0.125)` is one sixteenth of it. Half the
 * megabyte the redactor is specified for, so a case's scans fit a busy
 * runner (FUT-6161: at 1 MB they passed vitest's 5 s default on main's CI).
 *
 * The ratio is the MEDIAN of PAIRS interleaved pairs (small, large, small,
 * large…), each pair's ratio its own large sample over its own small one, and
 * each sample at least MIN_RUNS runs and BATCH_MS long (FUT-6274). The helper
 * before took the best of three small samples and then three large ones back to
 * back, and the slowest case (key-value noise, ~5.7 ms small, ~85 ms large) made
 * each large sample ONE run: a single GC pause or co-tenant burst on that one
 * window read 75.7x (2026-12-04) and 66.8x (2026-12-26) on main's runner for a
 * scan that measures 14.7x-23.6x idle and 17-25x under 8 busy loops. Now a burst
 * moves at most the pairs it lands on, and the median ignores up to three of
 * seven; a quadratic scan moves every pair, so it still fails.
 *
 * The scans are synchronous, so after each sample the event loop gets a turn,
 * outside the timed window. Without it a file of these cases held its worker for
 * 65 s on a loaded runner, and vitest failed the run with `Timeout calling
 * "onTaskUpdate"` although every test passed (FUT-9346).
 */

/** A per-test timeout for these cases: elapsed time is what they measure, not what they are allowed. */
export const LINEAR_TIME_TIMEOUT_MS = 60_000;

/** The least time one timing sample runs the scan for. */
const BATCH_MS = 25;
/** The least runs in one timing sample, so a slow input is never timed by a single run. */
const MIN_RUNS = 3;
/** Interleaved small/large pairs; the median ignores a burst on up to PAIRS / 2 of them. */
const PAIRS = 7;

interface LinearTimeMeasure {
  /** The median of the pairs' large/small ratios: what the assertion bounds. */
  readonly ratio: number;
  /** Every pair's large/small ratio, in the order measured. */
  readonly ratios: readonly number[];
  /** The median time of one run of the large input, in ms. */
  readonly largeMs: number;
}

const median = (values: readonly number[]): number => {
  const sorted = [...values].sort((a, b) => a - b);
  return sorted[Math.floor(sorted.length / 2)] ?? Number.NaN;
};

/** Times `run` on `build(0.125)` and `build(2)` as PAIRS interleaved pairs. */
async function measureLinearTime(build: (scale: number) => string, run: (text: string) => void): Promise<LinearTimeMeasure> {
  const small = build(0.125);
  const large = build(2);
  run(small); // warm the JIT so the first measurement is not the compile
  run(large);
  // One sample is the mean of as many runs as fill BATCH_MS, and at least
  // MIN_RUNS, so an input that scans in a tenth of a millisecond is timed over
  // hundreds of runs instead of being one timer tick (FUT-6161 measured 45.6x
  // when the small case was a single sub-millisecond run against a 0.5 ms floor).
  const sample = (text: string): number => {
    // eslint-disable-next-line test-flakiness/no-random-data -- the growth of the elapsed time IS the requirement (B1)
    const started = performance.now();
    for (let runs = 1; ; runs++) {
      run(text);
      // eslint-disable-next-line test-flakiness/no-random-data -- see above
      const elapsed = performance.now() - started;
      if (runs >= MIN_RUNS && elapsed >= BATCH_MS) return elapsed / runs;
    }
  };
  const ratios: number[] = [];
  const larges: number[] = [];
  for (let pair = 0; pair < PAIRS; pair++) {
    const smallMs = sample(small);
    await eventLoopTurn();
    const largeMs = sample(large);
    await eventLoopTurn();
    ratios.push(largeMs / smallMs);
    larges.push(largeMs);
  }
  return { ratio: median(ratios), ratios, largeMs: median(larges) };
}

export async function expectLinearTime(build: (scale: number) => string, run: (text: string) => void): Promise<void> {
  const { ratio, ratios, largeMs } = await measureLinearTime(build, run);
  const pairs = ratios.map((value) => value.toFixed(1)).join(', ');
  expect(largeMs, `one run of the large input, in ms (pair ratios: ${pairs})`).toBeLessThan(10_000);
  expect(ratio, `the median large/small ratio of ${String(PAIRS)} pairs: ${pairs}`).toBeLessThan(64);
}
