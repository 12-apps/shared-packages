/**
 * The number of the pressed current page reads on the fill under it at the
 * theme's declared ratio, as the web's hovered one does (FUT-8028). It painted
 * `primary.dark`, which a dark theme's dark ink does not always read on.
 */
import { describe, expect, it } from 'vitest';

import { itemInk, itemStyle } from './Pagination.look.native';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';

const SEEDS = [undefined, '#0E9F6E', '#D42B1F', '#1565C0'];
const PRESSED = { selected: true, disabled: false, pressed: true };

describe.each(['light', 'dark'] as const)('the pressed current page, %s', (mode) => {
  const rows = [4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ text, seed: primary ?? 'the default seed', primary })));

  it.each(rows)('holds $text, $seed', ({ text, primary }) => {
    const theme = createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} });
    for (const variant of ['default', 'rounded'] as const) {
      const fill = String(itemStyle(theme, { variant, size: 'md', color: 'primary' }, PRESSED).backgroundColor);
      expect(exactSeen(itemInk(theme, variant, PRESSED), fill)).toBeGreaterThanOrEqual(text);
    }
  });
});
