import { describe, expect, it } from 'vitest';

import { COLUMN_KEYS, ROW_KEYS, rovingTarget } from './roving-focus';

/** Stops 0, 2 and 3 are on; 1 is off. */
const on = [0, 2, 3];

describe('rovingTarget', () => {
  it('goes forward and back over a stop that is off, round the ends', () => {
    expect(rovingTarget(on, 0, 'ArrowDown', COLUMN_KEYS)).toBe(2);
    expect(rovingTarget(on, 3, 'ArrowDown', COLUMN_KEYS)).toBe(0);
    expect(rovingTarget(on, 2, 'ArrowUp', COLUMN_KEYS)).toBe(0);
    expect(rovingTarget(on, 0, 'ArrowUp', COLUMN_KEYS)).toBe(3);
  });

  it('goes to the first on Home and the last on End', () => {
    expect(rovingTarget(on, 2, 'Home', ROW_KEYS)).toBe(0);
    expect(rovingTarget(on, 0, 'End', ROW_KEYS)).toBe(3);
  });

  it('lands on the first going forward and the last going back with nothing focused', () => {
    expect(rovingTarget(on, -1, 'ArrowRight', ROW_KEYS)).toBe(0);
    expect(rovingTarget(on, -1, 'ArrowLeft', ROW_KEYS)).toBe(3);
  });

  it('does not move for a key of the other direction, another key, or no stop on', () => {
    expect(rovingTarget(on, 0, 'ArrowRight', COLUMN_KEYS)).toBeUndefined();
    expect(rovingTarget(on, 0, 'a', COLUMN_KEYS)).toBeUndefined();
    expect(rovingTarget([], 0, 'ArrowDown', COLUMN_KEYS)).toBeUndefined();
  });
});
