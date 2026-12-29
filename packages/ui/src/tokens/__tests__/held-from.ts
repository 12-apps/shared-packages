import { expect } from 'vitest';

import { exactSeen } from './measure';

const worst = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

/**
 * `drawn` is the colour the theme names wherever that one reads on every ground, byte for byte; where
 * it does not, the shade drawn instead does, and stops near the number rather than at white or black.
 */
export const expectHeldFrom = (drawn: unknown, named: string, grounds: readonly string[], min = 4.5): void => {
  if (worst(named, grounds) >= min) {
    expect(drawn).toBe(named);
    return;
  }
  expect(worst(String(drawn), grounds)).toBeGreaterThanOrEqual(min);
  expect(worst(String(drawn), grounds)).toBeLessThan(min + 1);
};

/** `quiet` reads softer than `full`, and still at `min` or more. */
export const expectQuieter = (quiet: string, full: string, ground: string, min = 4.5): void => {
  expect(exactSeen(quiet, ground)).toBeLessThan(exactSeen(full, ground));
  expect(exactSeen(quiet, ground)).toBeGreaterThanOrEqual(min);
};
