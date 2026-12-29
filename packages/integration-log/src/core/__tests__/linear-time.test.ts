import { describe, expect, it, vi } from 'vitest';

import { expectLinearTime } from './linear-time';

describe('expectLinearTime', () => {
  it('gives the event loop a turn after every sample, so a slow scan still answers vitest', async () => {
    const measured = new AbortController();
    const turn = vi.fn(() => {
      if (!measured.signal.aborted) setImmediate(turn);
    });
    setImmediate(turn);
    await expectLinearTime((scale) => 'x'.repeat(8_000 * scale), (text) => void text.split(''));
    measured.abort();

    // Seven pairs of a small and a large sample.
    expect(turn.mock.calls.length).toBeGreaterThanOrEqual(14);
  });

  it('fails a scan that grows with the square of its input, whatever else the turns spend', async () => {
    const quadratic = (text: string): void => {
      for (const outer of text) for (const inner of text) if (outer !== inner) throw new Error('the input is one repeated letter');
    };
    // Other work in every turn: timed by mistake, it would hide the growth.
    const measured = new AbortController();
    const otherWork = (): void => {
      Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 10); // holds the thread for 10 ms
      if (!measured.signal.aborted) setImmediate(otherWork);
    };
    setImmediate(otherWork);
    await expect(expectLinearTime((scale) => 'x'.repeat(400 * scale), quadratic)).rejects.toThrow(/median large\/small ratio/);
    measured.abort();
  });
});
