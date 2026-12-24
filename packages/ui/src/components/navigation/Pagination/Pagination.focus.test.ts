/**
 * A selected page under keyboard focus keeps the fill its ink reads on, and
 * shows the focus as a ring (FUT-8028). MUI's focus wash took the fill away and
 * left `contrastText` on a grey, 1.36:1 on a light page.
 */
import { describe, expect, it } from 'vitest';

import { paginationStyles } from './Pagination.styles';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';

type Rule = Record<string, unknown>;
const ruleOf = (rule: Rule, key: string): Rule => (rule[key] ?? {}) as Rule;

describe.each(['light', 'dark'] as const)('the focused selected page, %s', (mode) => {
  const cases = ['default', 'rounded'].flatMap((customVariant) =>
    [4.5, 7].flatMap((text) => [undefined, '#0E9F6E', '#D42B1F', '#1565C0'].map((primary) => ({ customVariant, text, seed: primary ?? 'the default seed', primary }))),
  );

  it.each(cases)('$customVariant keeps the fill and holds $text, $seed', ({ customVariant, text, primary }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })));
    const styles = paginationStyles({ theme, customVariant }) as Rule;
    const item = Object.values(styles).find((value) => typeof value === 'object' && value !== null && '&.Mui-selected' in value) as Rule;
    const selected = ruleOf(item, '&.Mui-selected');
    const focused = ruleOf(selected, '&.Mui-focusVisible');
    expect(focused.backgroundColor).toBe(selected.backgroundColor);
    expect(exactSeen(String(selected.color), String(focused.backgroundColor))).toBeGreaterThanOrEqual(text);
    expect(focused.outline).toContain(`solid ${theme.palette.primary.main}`);
  });
});
