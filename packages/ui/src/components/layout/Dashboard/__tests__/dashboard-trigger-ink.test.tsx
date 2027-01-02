import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { alpha, createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { blend } from '../../../../tokens/color';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { paintedOver, worstRatio } from '../../../../tokens/hold-contrast';
import { AROUND, THEMES } from '../../../data-display/__tests__/progress-on-track.cases';
import { expectRead } from '../../__tests__/pointed-parts-contrast.cases';
import { Box } from '../../Box/Box';
import { clearStyles, FreshStyles } from '../../Box/__tests__/FreshStyles';
import { Dashboard } from '../Dashboard';
import { DashboardFilterToggle, DashboardInfo, DashboardSettings } from '../DashboardParts';

afterEach(() => {
  cleanup();
  clearStyles();
});

const PLACES = Object.entries(AROUND);

/** How much of a button's own ink MUI lays on its ground while it is pressed. */
const RIPPLE = 0.3;

/** The ink of `part` under the pointer, from its own `:hover` rule: jsdom points at nothing. */
const pointedInk = (part: Element): string => {
  const rules = [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText === `.${[...part.classList].at(-1)}:hover`);
  return rules.map(({ style }) => style.color).filter(Boolean).at(-1) ?? getComputedStyle(part).color;
};

/** FUT-8236: a button that is only its icon shows at rest, under the pointer and while it is pressed in, whatever the dashboard stands on. */
it.each(THEMES.flatMap(([name, theme]) => PLACES.map(([place, around]) => [name, place, theme, around] as const)))(
  'draws the icons of the header so that they show, %s, on %s',
  (_name, _place, theme, around) => {
    const mui = createTheme(muiThemeOptionsFrom(theme));
    const { action, background } = mui.palette;
    render(
      <FreshStyles>
        <ThemeProvider theme={mui}>
          <Box {...around} dataTestId="around">
            {[true, false].map((shown) => (
              <Dashboard key={String(shown)} defaultFiltersVisible={shown}>
                <DashboardInfo title="t" ariaLabel="about">a</DashboardInfo>
                <DashboardFilterToggle hideLabel="shown" showLabel="hidden" />
                <DashboardSettings title="t" closeLabel="c" ariaLabel="settings">a</DashboardSettings>
                <DashboardSettings ariaLabel="route" href="#" />
              </Dashboard>
            ))}
          </Box>
        </ThemeProvider>
      </FreshStyles>,
    );
    const under = paintedOver([getComputedStyle(screen.getByTestId('around')).backgroundColor], [background.default, background.paper]);
    const pointed = alpha(action.active, action.hoverOpacity);
    const parts = [...screen.getAllByRole('button'), ...screen.getAllByRole('link')];
    expect(parts).toHaveLength(8);
    for (const part of parts) {
      const { backgroundColor: rest, color } = getComputedStyle(part);
      const still = paintedOver([rest], under);
      expectRead(theme, 'nonText', color, still);
      // The pointer's ground takes the place of the button's own, and a touch screen paints none.
      const ink = pointedInk(part);
      const own = part.getAttribute('aria-pressed') === 'true' ? mui.palette.primary.main : mui.palette.text.secondary;
      const over = paintedOver([pointed], under);
      expectRead(theme, 'nonText', ink, over);
      const { nonText } = resolveContrast(theme.contrast);
      for (const ground of [...under, ...over]) {
        const shows = (shade: string, share: number): number => worstRatio(shade, [blend(ground, shade, share)], nonText);
        for (const share of [0, RIPPLE]) {
          expect(shows(ink, share), `${ink} on ${ground}, pressed ${share}, beside ${own}`).toBeGreaterThanOrEqual(Math.min(nonText, shows(own, share)) - 0.01);
        }
      }
      // One ink serves both wherever one shows on both.
      const both = [...still, ...over];
      if (['#ffffff', '#000000'].some((shade) => worstRatio(shade, both, nonText) >= nonText)) expectRead(theme, 'nonText', color, both);
    }
  },
);
