import { expect } from 'vitest';

import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import type { UiPalette } from '../../../../tokens/theme';
import { greyedOf } from '../../../../tokens/toggle-group-paint';
import type { ToggleGroupLook, ToggleGroupTone } from '../ToggleGroup.base';

interface OffLook {
  look?: ToggleGroupLook;
  tone?: ToggleGroupTone;
  selection?: 'fill' | 'quiet';
}

const surface = (palette: UiPalette): string => greyedOf(palette, 'surface').chosenGround;

/**
 * THE GROUND OF A CHOSEN PART WHILE IT IS OFF, BOTH RENDERERS' (FUT-7809); none where the look washes the page.
 *
 * The web's test and the native one read their own drawn part against this one
 * table, so neither can move without the other. A grouped choice keeps the
 * ground it has while on; the framed and joined looks grey it.
 */
export const OFF_LOOKS: [string, OffLook, (palette: UiPalette) => string | undefined][] = [
  ['plain', {}, ({ primary }) => primary.main],
  ['quiet', { selection: 'quiet' }, () => undefined],
  ['framed', { look: 'framed' }, surface],
  ['framed and quiet', { look: 'framed', selection: 'quiet' }, surface],
  ['segmented', { look: 'segmented' }, surface],
  ['segmented, field tone', { look: 'segmented', tone: 'field' }, (palette) => greyedOf(palette, 'field').chosenGround],
  ['fit', { look: 'fit' }, surface],
];

/** The chosen part alone off, then the whole group. */
export const OFF_WAYS = [
  ['its part off', { options: [{ value: 'unit', label: 'Por unidade' }, { value: 'kg', label: 'Por kg', disabled: true }] }],
  ['the group off', { disabled: true, options: [{ value: 'unit', label: 'Por unidade' }, { value: 'kg', label: 'Por kg' }] }],
] as const;

/** A colour as the DOM spells it. */
export function css(colour: string): string {
  const probe = document.createElement('div');
  probe.style.color = colour;
  return probe.style.color;
}

/** One colour laid over an opaque one, its alpha included. */
const over = (under: string, colour: string): string => blend(under, colour, decomposeColor(colour).values[3] ?? 1);

/** How far the drawn ink clears the drawn ground, each laid over what is under it. */
export function drawnContrast(ink: string, ground: string, page: string): number {
  const under = over(page, ground);
  return getContrastRatio(over(under, ink), under);
}

/** A disabled ink is dim and still legible (FUT-9516): 2.8 to 3.2, and the rounding of a colour's channels. */
export function contrastRange(ink: string, ground: string, page: string): void {
  const drawn = drawnContrast(ink, ground, page);
  expect(drawn).toBeGreaterThanOrEqual(2.75);
  expect(drawn).toBeLessThanOrEqual(3.3);
}
