/** The inks of a tab that stay as they were, and the one the browser left unseen in the dark (FUT-8234). */
import { describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../../tokens/theme';
import { closeRing, countLook, type TabUnder } from '../Tabs.inks';

const MODES = ['light', 'dark'] as const;
const VARIANTS = ['default', 'pills', 'underline', 'enclosed'] as const;
const PLACES: TabUnder[] = VARIANTS.flatMap((variant) => [true, false].map((selected) => ({ variant, selected, hot: false })));

describe('a tab', () => {
  it('writes the warning count by day in the dark shade of the warning, held at the number for text', () => {
    const theme = createUiTheme({ mode: 'light' });
    const { ink } = countLook(theme, 'warning', theme.palette.error, { variant: 'underline', selected: false, hot: false });
    expect(ink).toBe('rgb(184, 64, 0)');
  });

  it.each(MODES)('rings its close button by %s in a line that is seen', (mode) => {
    const theme = createUiTheme({ mode });
    for (const place of PLACES) {
      const ground = place.variant === 'pills' && place.selected ? theme.palette.primary.main : theme.palette.background.default;
      expect(exactSeen(closeRing(theme, place), ground)).toBeGreaterThanOrEqual(3);
    }
  });
});
