import { describe, expect, it } from 'vitest';

import { expectLinearTime } from './linear-time';

describe('expectLinearTime', () => {
  it('gives the event loop a turn after every sample, so a slow scan still answers vitest', async () => {
    let turns = 0;
    let next = setImmediate(function turn() {
      turns += 1;
      next = setImmediate(turn);
    });
    await expectLinearTime((scale) => 'x'.repeat(8_000 * scale), (text) => void text.split(''));
    clearImmediate(next);

    // Seven pairs of a small and a large sample.
    expect(turns).toBeGreaterThanOrEqual(14);
  });

  it('fails a scan that grows with the square of its input', async () => {
    const quadratic = (text: string): void => {
      let sum = 0;
      for (const outer of text) for (const inner of text) sum += outer.length * inner.length;
      if (sum !== text.length ** 2) throw new Error('the scan was skipped');
    };
    await expect(expectLinearTime((scale) => 'x'.repeat(400 * scale), quadratic)).rejects.toThrow(/median large\/small ratio/);
  });
});
