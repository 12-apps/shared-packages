import { describe, expect, it } from 'vitest';

import { dragFrom } from '../mapState';

const START = { lat: 10, lng: 20 };

describe('dragFrom', () => {
  it('goes south as the pointer goes down, and north as it goes up', () => {
    expect(dragFrom(START, 0, 100).lat).toBeCloseTo(9.99, 6);
    expect(dragFrom(START, 0, -100).lat).toBeCloseTo(10.01, 6);
  });

  it('goes east as the pointer goes right, and west as it goes left', () => {
    expect(dragFrom(START, 100, 0)).toEqual({ lat: 10, lng: expect.closeTo(20.01, 6) });
    expect(dragFrom(START, -100, 0)).toEqual({ lat: 10, lng: expect.closeTo(19.99, 6) });
  });
});
