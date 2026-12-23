import { describe, expect, it } from 'vitest';

import { outputSize } from '../output-size';

const upright = { pixelAspect: 1, rotation: 0 };

describe('outputSize', () => {
  it.each([
    ['a landscape 4K clip', { ...upright, width: 3840, height: 2160 }, 1920, 1080],
    ['an upright phone clip, stored on its side', { width: 3840, height: 2160, pixelAspect: 1, rotation: -90 }, 608, 1080],
    ['the same turned the other way', { width: 1920, height: 1080, pixelAspect: 1, rotation: 270 }, 608, 1080],
    ['an upside-down clip', { width: 1920, height: 1080, pixelAspect: 1, rotation: 180 }, 1920, 1080],
    ['one wider than 16:9, held by its width', { ...upright, width: 3840, height: 1600 }, 1920, 800],
    ['a small one, never enlarged', { ...upright, width: 320, height: 240 }, 320, 240],
    ['odd sizes, rounded down to even ones', { ...upright, width: 321, height: 241 }, 320, 240],
    ['wide pixels, made square', { width: 1440, height: 1080, pixelAspect: 4 / 3, rotation: 0 }, 1920, 1080],
    ['wide pixels stored on their side', { width: 720, height: 480, pixelAspect: 1.5, rotation: 90 }, 480, 1080],
    ['an absurd pixel shape', { width: 320, height: 240, pixelAspect: 65535, rotation: 0 }, 1920, 2],
  ])('sizes %s', (_name, source, width, height) => {
    expect(outputSize(source, 1080)).toEqual({ width, height });
  });

  it('follows the height the host states, an odd one included', () => {
    const source = { ...upright, width: 1920, height: 1080 };
    expect(outputSize(source, 720)).toEqual({ width: 1280, height: 720 });
    expect(outputSize(source, 481).height).toBe(480);
  });
});
