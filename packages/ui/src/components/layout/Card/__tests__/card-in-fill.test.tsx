import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { expectCardRead, IN_FILL, SEEN_THROUGH } from './card-in-fill.cases';
import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { clearStyles, FreshStyles } from '../../Box/__tests__/FreshStyles';
import { Box } from '../../Box/Box';
import { emittedCss } from '../../SettingCard/__tests__/emitted-css';
import { THEMES } from '../../__tests__/pointed-parts-contrast.cases';
import { Card } from '../Card';

afterEach(() => {
  cleanup();
  clearStyles();
});

/** The ground the Card's rule for a pointer gives it. */
const hovered = (): string => {
  const rule = emittedCss(screen.getByTestId('part')).split('}').find((block) => block.includes(':hover{')) ?? '';
  return /[{;]background-color:([^;]+)/u.exec(rule)?.[1] ?? 'no ground under a pointer';
};

describe.each(THEMES)('a Card a filled Box shows through, %s', (_name, theme) => {
  it.each(SEEN_THROUGH)('reads at the number the theme asks for: %o', (look) => {
    for (const fill of IN_FILL) {
      render(
        <FreshStyles>
          <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>
            <Box {...fill} dataTestId="around"><Card {...look} dataTestId="part">Delivery</Card></Box>
          </ThemeProvider>
        </FreshStyles>,
      );
      const { color, backgroundColor, opacity } = getComputedStyle(screen.getByTestId('part'));
      const grounds = look.interactive ? [backgroundColor, hovered()] : [backgroundColor];
      expectCardRead(theme, getComputedStyle(screen.getByTestId('around')).backgroundColor, { ink: color, grounds, opacity: Number(opacity) });
      cleanup();
    }
  });

  it('is as faint as ever on the page', () => {
    render(<ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}><Card loading dataTestId="part">Delivery</Card></ThemeProvider>);
    expect(getComputedStyle(screen.getByTestId('part')).opacity).toBe('0.6');
  });
});
