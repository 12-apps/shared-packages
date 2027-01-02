/** The ring of a tab's close button, which the browser left unseen in the dark (FUT-8234). */
import { describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { worstRatio } from '../../../../tokens/hold-contrast';
import { groundsUnder } from '../../../../tokens/ink-for';
import { createUiTheme } from '../../../../tokens/theme';
import { closeRing, tabGround, tabInk, type TabUnder } from '../Tabs.inks';

const MODES = ['light', 'dark'] as const;
const VARIANTS = ['default', 'pills', 'underline', 'enclosed'] as const;
const PLACES: TabUnder[] = VARIANTS.flatMap((variant) => [true, false].map((selected) => ({ variant, selected, hot: false })));

describe('a tab', () => {
  it.each(MODES)('rings its close button by %s in a line that is seen', (mode) => {
    const theme = createUiTheme({ mode });
    for (const place of PLACES) {
      const ground = place.variant === 'pills' && place.selected ? theme.palette.primary.main : theme.palette.background.default;
      expect(exactSeen(closeRing(theme, place), ground)).toBeGreaterThanOrEqual(3);
    }
  });

  it.each(['rest', 'hot'] as const)('reads at 7 on a grey fill while it is idle and enclosed, %s', (at) => {
    const theme = { ...createUiTheme({ mode: 'light', contrast: { text: 7 } }), washes: ['#808080'] };
    const place = { variant: 'enclosed', selected: false } as const;
    const grounds = groundsUnder(theme, [...theme.washes, tabGround(theme, place)[at]]);
    expect(worstRatio(tabInk(theme, place)[at], grounds, 7)).toBeGreaterThanOrEqual(7);
  });
});
