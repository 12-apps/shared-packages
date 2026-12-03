import { expect } from 'vitest';

/**
 * Asserts that `run` grows linearly with its input, not quadratically.
 *
 * A wall-clock ceiling fails on a slow CI runner while proving nothing on a fast
 * laptop, so the bound is relative: the same work on an 8x larger input may cost
 * at most 32x (linear is ~8x, quadratic ~64x). The gap is wide on purpose: a CI
 * runner measured 17.7x for a linear scan at a 4x step, and 26.6x at
 * this 8x step (FUT-6161), so 24x was too tight. Each size is timed
 * as the best of three samples, each the mean of the runs that fill 25 ms, which
 * damps scheduler and GC noise and keeps a sub-millisecond input measurable. An absolute ceiling still catches a hang.
 * `build(2)` is the largest input; `build(0.25)` is one eighth of it. Half the
 * megabyte the redactor is specified for, so a case's scans fit a busy
 * runner (FUT-6161: at 1 MB they passed vitest's 5 s default on main's CI).
 */

/** A per-test timeout for these cases: elapsed time is what they measure, not what they are allowed. */
export const LINEAR_TIME_TIMEOUT_MS = 60_000;

/** How long one timing sample runs the scan for, repeating it as needed. */
const BATCH_MS = 25;

export function expectLinearTime(build: (scale: number) => string, run: (text: string) => void): void {
  const small = build(0.25);
  const large = build(2);
  run(small); // warm the JIT so the first measurement is not the compile
  run(large);
  // One sample is the mean of as many runs as fill BATCH_MS (at least one), so an
  // input that scans in a tenth of a millisecond is timed over hundreds of runs
  // instead of being one timer tick: FUT-6161 measured 45.6x on main's runner
  // when the small case was a single sub-millisecond run against a 0.5 ms floor.
  const sample = (text: string): number => {
    let runs = 0;
    // eslint-disable-next-line test-flakiness/no-random-data -- the growth of the elapsed time IS the requirement (B1)
    const started = performance.now();
    let elapsed = 0;
    do {
      run(text);
      runs += 1;
      // eslint-disable-next-line test-flakiness/no-random-data -- see above
      elapsed = performance.now() - started;
    } while (elapsed < BATCH_MS);
    return elapsed / runs;
  };
  const best = (text: string): number => Math.min(sample(text), sample(text), sample(text));
  const smallMs = best(small);
  const largeMs = best(large);
  expect(largeMs).toBeLessThan(10_000);
  expect(largeMs / smallMs).toBeLessThan(32);
}
