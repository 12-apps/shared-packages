import { expect } from 'vitest';

/**
 * Asserts that `run` grows linearly with its input, not quadratically.
 *
 * A wall-clock ceiling fails on a slow CI runner while proving nothing on a fast
 * laptop, so the bound is relative: the same work on an 8x larger input may cost
 * at most 32x (linear is ~8x, quadratic ~64x). The gap is wide on purpose: a CI
 * runner measured 17.7x for a linear scan at a 4x step, and 26.6x at
 * this 8x step (FUT-6161), so 24x was too tight. The best of five runs
 * per size damps scheduler and GC noise. An absolute ceiling still catches a hang.
 * `build(2)` is the largest input; `build(0.25)` is one eighth of it. Half the
 * megabyte the redactor is specified for, so the twelve scans of a case fit a busy
 * runner (FUT-6161: at 1 MB they passed vitest's 5 s default on main's CI).
 */

/** A per-test timeout for these cases: elapsed time is what they measure, not what they are allowed. */
export const LINEAR_TIME_TIMEOUT_MS = 60_000;
export function expectLinearTime(build: (scale: number) => string, run: (text: string) => void): void {
  const small = build(0.25);
  const large = build(2);
  run(small); // warm the JIT so the first measurement is not the compile
  run(large);
  const once = (text: string): number => {
    // eslint-disable-next-line test-flakiness/no-random-data -- the growth of the elapsed time IS the requirement (B1)
    const started = performance.now();
    run(text);
    // eslint-disable-next-line test-flakiness/no-random-data -- see above
    return performance.now() - started;
  };
  const best = (text: string): number => Math.min(once(text), once(text), once(text), once(text), once(text));
  const smallMs = Math.max(best(small), 0.5);
  const largeMs = best(large);
  expect(largeMs).toBeLessThan(10_000);
  expect(largeMs / smallMs).toBeLessThan(32);
}
