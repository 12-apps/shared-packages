import { describe, expect, it } from 'vitest';

import { POLL_MAX_MS, pollDelay } from '../poll';

describe('pollDelay', () => {
  it('starts at a second, grows by half each time and stops growing at ten seconds', () => {
    expect([0, 1, 2, 3].map(pollDelay)).toEqual([1000, 1500, 2250, 3375]);
    expect(pollDelay(20)).toBe(POLL_MAX_MS);
    expect(pollDelay(1000)).toBe(POLL_MAX_MS);
  });
});
