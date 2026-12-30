import { describe, expect, it } from 'vitest';

import { ANY_SEED, READS_FOR_SURE } from './any-seed';
import { exactSeen } from './measure';
import type { UiContrastOptions } from '../contrast.core';
import { createUiTheme, type UiTheme } from '../theme';

/** One brand solid as a component paints it, and which of the theme's numbers its ink answers to. */
export interface Painted {
  what: string;
  fill: unknown;
  ink: unknown;
  hover?: unknown;
  as: 'brand' | 'text';
}

const best = (fill: string): number => Math.max(exactSeen('#000000', fill), exactSeen('#ffffff', fill));

/** What is wrong with `painted` for a brand typed as `seed`, or nothing. */
const faultOf = (seed: string, { what, fill, ink, hover, as }: Painted, contrast: Required<UiContrastOptions>): string | undefined => {
  const read = exactSeen(String(ink), seed);
  const asked = contrast[as];
  if (fill !== seed) return `${seed} ${what}: painted ${String(fill)}`;
  if (read < asked && read * READS_FOR_SURE < best(seed)) return `${seed} ${what}: ${String(ink)} reads ${read.toFixed(3)}, asked ${asked}`;
  // The light ink is the first asked: a dark one is drawn only where white misses the number.
  if (exactSeen('#ffffff', seed) >= asked * READS_FOR_SURE && exactSeen(String(ink), '#ffffff') > 1.01) return `${seed} ${what}: white reads, and ${String(ink)} was drawn`;
  if (hover === undefined) return undefined;
  const hovered = exactSeen(String(ink), String(hover));
  return hovered * READS_FOR_SURE < Math.min(asked, read) ? `${seed} ${what}: hover ${String(hover)} reads ${hovered.toFixed(3)}` : undefined;
};

/** Every brand colour is painted as typed by whatever `paintsOf` asks, under an ink that reads at the declared number or is the better of the two. */
export function brandFillCases(renderer: string, paintsOf: (theme: UiTheme) => readonly Painted[]): void {
  const settings = (['light', 'dark'] as const).flatMap((mode) => [3, 4.5, 7].flatMap((text) => [undefined, 3].map((brand) => [mode, text, brand] as const)));

  describe(`a brand colour is painted as typed, ${renderer} (FUT-8028)`, () => {
    it.each(settings)('%s, text %s, brand %s', (mode, text, brand) => {
      const contrast = { text, large: 3, nonText: 3, brand: brand ?? text };
      const faults = ANY_SEED.flatMap((seed) => {
        const theme = createUiTheme({ mode, contrast: { text, ...(brand === undefined ? {} : { brand }) }, palette: { primary: seed, secondary: seed } });
        const { primary, secondary } = theme.palette;
        const own = [primary, secondary].map((role, i): Painted => ({ what: `theme ${i}`, fill: role.main, ink: role.contrastText, hover: role.hover, as: 'brand' }));
        return [...own, ...paintsOf(theme)].flatMap((painted) => faultOf(seed, painted, contrast) ?? []);
      });
      expect({ count: faults.length, first: faults.slice(0, 5) }).toEqual({ count: 0, first: [] });
    });
  });
}
