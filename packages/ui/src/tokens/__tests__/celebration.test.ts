/** A celebration's label reads on both of its ends, which move no further than that asks (FUT-8239). */
import { expect, it } from 'vitest';

import { exactSeen } from './measure';
import { celebrationPaint } from '../celebration';
import { CELEBRATION_GRADIENTS } from '../ink.core';

it.each([4.5, 7])('holds one ink on both ends of every celebration at %s', (text) => {
  for (const stops of Object.values(CELEBRATION_GRADIENTS)) {
    const { ink, fills } = celebrationPaint({ contrast: { text } }, stops);
    for (const fill of fills) expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(text);
  }
});

it('keeps white on the violet and moves its first end alone', () => {
  const { ink, fills } = celebrationPaint({}, CELEBRATION_GRADIENTS.violet);
  expect(ink).toMatch(/^#fff/i);
  expect(fills[0]).not.toBe(CELEBRATION_GRADIENTS.violet[0]);
  expect(fills[1]).toBe(CELEBRATION_GRADIENTS.violet[1]);
});

it('leaves both ends as typed, under white, beside one no ratio can be read from', () => {
  const stops = ['oklch(0.6 0.2 250)', CELEBRATION_GRADIENTS.violet[0]];
  expect(celebrationPaint({}, stops)).toEqual({ ink: '#fff', fills: stops });
});
