import { describe, expect, it } from 'vitest';

import { playerFrameSize } from '../MediaStage.metrics';

const TV = { width: 1920, height: 1080 };
const STANDING = { width: 1080, height: 1920 };
const VERTICAL = { width: 720, height: 1280 };

describe('playerFrameSize', () => {
  it.each([
    ['contain', TV, undefined, { width: 1920, height: 1080 }],
    ['contain', TV, VERTICAL, { width: 607, height: 1080 }],
    ['contain', STANDING, undefined, { width: 1080, height: 607 }],
    ['contain', STANDING, VERTICAL, { width: 1080, height: 1920 }],
    ['cover', TV, undefined, { width: 1920, height: 1080 }],
    ['cover', TV, VERTICAL, { width: 1920, height: 3414 }],
    ['cover', STANDING, undefined, { width: 3414, height: 1920 }],
    ['cover', STANDING, VERTICAL, { width: 1080, height: 1920 }],
  ] as const)('%s in %o of a video of %o is %o', (fit, box, shape, frame) => {
    expect(playerFrameSize(box, fit, shape)).toEqual(frame);
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('is 16:9 for a shape with a side of %s', (side) => {
    expect(playerFrameSize(TV, 'contain', { width: side, height: 9 })).toEqual(TV);
    expect(playerFrameSize(TV, 'contain', { width: 9, height: side })).toEqual(TV);
  });

  it('is 16:9 past 10 to 1, which is no video, and the shape itself up to it', () => {
    expect(playerFrameSize(TV, 'contain', { width: 1, height: 11 })).toEqual(TV);
    expect(playerFrameSize(TV, 'contain', { width: 11, height: 1 })).toEqual(TV);
    expect(playerFrameSize(TV, 'contain', { width: 1, height: 10 })).toEqual({ width: 108, height: 1080 });
  });

  it('has none before the box is measured', () => {
    expect(playerFrameSize(null, 'contain', VERTICAL)).toBeNull();
    expect(playerFrameSize({ width: 0, height: 9 }, 'contain', VERTICAL)).toBeNull();
  });
});
