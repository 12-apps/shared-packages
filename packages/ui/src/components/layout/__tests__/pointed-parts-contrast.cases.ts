import { expect } from 'vitest';

import type { BoxBaseProps } from '../Box/Box.base';
import { paintedOver, worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

/** The default brand, one too light for a light page, and one too dark for a dark page. */
const BRANDS = ['#6366f1', '#ffd54f', '#1b2a4a'];
const LEVELS = [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }];

export const THEMES = (['light', 'dark'] as const).flatMap((mode) =>
  LEVELS.flatMap((contrast) => BRANDS.map((primary) => [`${mode}, ${primary}, at ${contrast.text}`, createUiTheme({ mode, contrast, palette: { primary } })] as const)),
);

/** What a part is drawn in: the page, the brand's fill, a signal's solid one. */
export const FILLS: readonly (Pick<BoxBaseProps, 'bg' | 'bgStep'> | undefined)[] = [undefined, { bg: 'primary' }, { bg: 'danger', bgStep: 'solid' }];

/** The grounds around a part: the two of the page, or the one the filled `Box` around it painted. */
export const groundsOf = (theme: UiTheme, around: Element, filled: boolean): string[] => {
  const { background } = theme.palette;
  return filled ? [getComputedStyle(around).backgroundColor] : [background.default, background.paper];
};

/** `ink` reads at the theme's number on each of `grounds` under `layers`, or at the best any ink makes there. */
export const expectRead = (theme: UiTheme, as: 'text' | 'nonText', ink: string, grounds: string[], layers: string[] = ['transparent']): void => {
  const min = (theme.contrast as { text: number; nonText: number })[as];
  const on = paintedOver(layers, grounds);
  const best = Math.max(...['#ffffff', '#000000'].map((absolute) => worstRatio(absolute, on, min)));
  expect(worstRatio(ink, on, min), `${ink} on ${on.join(', ')}`).toBeGreaterThanOrEqual(Math.min(min, best));
};
