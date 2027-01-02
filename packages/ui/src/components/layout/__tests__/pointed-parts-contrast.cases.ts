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

type Level = 'text' | 'nonText';

const numberOf = (theme: UiTheme, as: Level): number => (theme.contrast as Record<Level, number>)[as];

const ABSOLUTES = ['#ffffff', '#000000'];

/** What an ink on `grounds` is asked for: the number, or the best any of `inks` makes there. */
const reachable = (grounds: string[], min: number, inks = ABSOLUTES): number => Math.min(min, Math.max(...inks.map((ink) => worstRatio(ink, grounds, min))));

/** `ink` reads at the theme's number on each of `grounds`, under `layers` where the part paints any, or at the best any ink makes there. */
export const expectRead = (theme: UiTheme, as: Level, ink: string, grounds: string[], layers?: string[]): void => {
  const on = layers ? paintedOver(layers, grounds) : grounds;
  const min = numberOf(theme, as);
  expect(worstRatio(ink, on, min), `${ink} on ${on.join(', ')}`).toBeGreaterThanOrEqual(reachable(on, min));
};

/**
 * The edge of a part that paints `own` inside `grounds`: its border reads on the part, and what lies around sees the part end, by
 * the border or by the part's own ground, as far as an ink that reads on the part can. No one ink reads on a white card and on the dark fill around it at every number.
 */
export const expectEdge = (theme: UiTheme, border: string, own: string, grounds: string[]): void => {
  const min = numberOf(theme, 'nonText');
  const inside = paintedOver([own], grounds);
  expectRead(theme, 'nonText', border, inside);
  const seen = Math.max(worstRatio(border, grounds, min), worstRatio(inside[0] as string, grounds, min));
  const onPart = ABSOLUTES.filter((ink) => worstRatio(ink, inside, min) >= reachable(inside, min));
  expect(seen, `${border} around ${own} on ${grounds.join(', ')}`).toBeGreaterThanOrEqual(reachable(grounds, min, onPart));
};
