import { describe, expect, it } from 'vitest';

import { BACKDROP, CONTROL_GROUND, DISABLED_INK, glyphInk, THUMBNAIL_TILE, WORDS_GROUND, wordsInk } from './Lightbox.paint.native';
import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const GLYPH_INK = glyphInk(createUiTheme());
const WORDS_INK = wordsInk(createUiTheme());

const PHOTOS = ['#ffffff', '#808080', '#000000'] as const;

const opacityOf = (color: string): number => decomposeColor(color).values[3] ?? 1;

/** What the eye gets of `layers`, the lowest first. */
const seen = (...layers: string[]): string => layers.reduce((under, layer) => blend(under, layer.replace(/, ?[\d.]+\)$/, ')').replace('rgba', 'rgb'), opacityOf(layer)));

// One set of colours for light and dark, over any page and any photo, at the theme's ratios.
describe.each(PHOTOS)('what the native Lightbox paints reads over %s', (photo) => {
  it('the caption and the counter', () => {
    const ground = seen(photo, WORDS_GROUND);
    expect(getContrastRatio(WORDS_INK, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('the words that stand in for a photo, on the backdrop over any page', () => {
    expect(getContrastRatio(WORDS_INK, seen(photo, BACKDROP))).toBeGreaterThanOrEqual(4.5);
  });

  it('a control\'s glyph, at rest and pressed, and the current thumbnail\'s border', () => {
    expect(getContrastRatio(GLYPH_INK, seen(photo, CONTROL_GROUND))).toBeGreaterThanOrEqual(3);
    expect(getContrastRatio(GLYPH_INK, seen(photo, WORDS_GROUND))).toBeGreaterThanOrEqual(3);
  });

  it('the glyph of a video\'s thumbnail, on its tile', () => {
    expect(getContrastRatio(GLYPH_INK, seen(photo, CONTROL_GROUND, THUMBNAIL_TILE))).toBeGreaterThanOrEqual(3);
  });
});

it('a disabled glyph is fainter than an enabled one', () => {
  expect(opacityOf(DISABLED_INK)).toBeLessThan(opacityOf(GLYPH_INK));
});
