import { expect } from 'vitest';

/**
 * Asserts that `run` grows linearly with its input, not quadratically.
 *
 * A wall-clock ceiling fails on a slow CI runner while proving nothing on a fast
 * laptop, so the bound is relative: the same work on a 4x larger input may cost
 * at most 10x (linear is ~4x, quadratic ~16x). The best of three runs per size
 * damps scheduler noise. A generous absolute ceiling still catches a hang.
 */
export function expectLinearTime(build: (scale: number) => string, run: (text: string) => void): void {
  const small = build(1);
  const large = build(4);
  run(small); // warm the JIT so the first measurement is not the compile
  const once = (text: string): number => {
    // eslint-disable-next-line test-flakiness/no-random-data -- the growth of the elapsed time IS the requirement (B1)
    const started = performance.now();
    run(text);
    // eslint-disable-next-line test-flakiness/no-random-data -- see above
    return performance.now() - started;
  };
  const best = (text: string): number => Math.min(once(text), once(text), once(text));
  const smallMs = Math.max(best(small), 1);
  const largeMs = best(large);
  expect(largeMs).toBeLessThan(10_000);
  expect(largeMs / smallMs).toBeLessThan(10);
}
