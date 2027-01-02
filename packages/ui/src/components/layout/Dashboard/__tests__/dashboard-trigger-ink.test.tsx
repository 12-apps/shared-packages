import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, expect, it } from 'vitest';

import { alpha, createTheme, ThemeProvider, useTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { blend } from '../../../../tokens/color';
import { resolveContrast } from '../../../../tokens/contrast.core';
import { paintedOver, rgbaValues, worstRatio } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { statedMark } from '../../../../tokens/words-on-fill';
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

const solid = (mode: 'light' | 'dark', text: number, nonText: number, fill: string) =>
  [`stock ${mode} at ${text}`, `a Box of ${fill}`, createUiTheme({ mode, contrast: { text, nonText }, palette: { primary: fill } }), { bg: 'primary', bgStep: 'solid' }] as const;

/** Every theme on every ground, and the fills where no one shade shows both bare and under the pointer. */
const CASES = [
  ...THEMES.flatMap(([name, theme]) => Object.entries(AROUND).map(([place, around]) => [name, place, theme, around] as const)),
  ...['#a16207', '#e11d48', '#e80b2a'].map((fill) => solid('dark', 7, 4.5, fill)),
  solid('light', 7, 4.5, '#777777'),
  // The primary shows on the fill, and not on the ground of the button whose filters are shown: a tap takes that ground away.
  ['stock dark at 7', 'a Box of #cc025e', createUiTheme({ mode: 'dark', contrast: { text: 7, nonText: 4.5 }, palette: { primary: '#7ffeda', danger: '#cc025e' } }), AROUND['a danger Box']] as const,
];

/** How much of a button's own ink MUI lays on its ground while it is pressed, or has the keyboard. */
const RIPPLE = 0.3;

/** `ink` in one notation, whichever a browser or a theme writes it in. */
const written = (ink: string): string => alpha(ink, rgbaValues(ink)[3] ?? 1);

/** The inks these icons had before one was calculated for each ground: the muted one, held on what lies around, and the role as typed. */
const Before = (): React.JSX.Element => {
  const theme = useTheme();
  return (
    <>
      <i data-testid="muted" style={{ color: statedMark(theme, theme.palette.text.secondary) }} />
      <i data-testid="primary" style={{ color: theme.palette.primary.main }} />
    </>
  );
};

/** The ink `part` takes while `:hover` holds, on a screen whose `(hover)` is the one given: jsdom points at nothing. */
const hoverInk = (part: Element, hover: 'hover' | 'none'): string => {
  const own = (rules: CSSRuleList): string[] =>
    [...rules].flatMap((rule) => {
      if (rule instanceof CSSMediaRule) return rule.media.mediaText === `(hover: ${hover})` ? own(rule.cssRules) : [];
      return rule instanceof CSSStyleRule && rule.selectorText === `.${[...part.classList].at(-1)}:hover` ? [rule.style.color] : [];
    });
  return [...document.styleSheets].flatMap((sheet) => own(sheet.cssRules)).filter(Boolean).at(-1) ?? getComputedStyle(part).color;
};

/** FUT-8236: a button that is only its icon shows at rest, focused, pressed, under the pointer and after a tap, and never less than it did, whatever the dashboard stands on. */
it.each(CASES)('draws the icons of the header so that they show, %s, on %s', (_name, _place, theme, around) => {
  const mui = createTheme(muiThemeOptionsFrom(theme));
  const { action, background } = mui.palette;
  render(
    <FreshStyles>
      <ThemeProvider theme={mui}>
        <Box {...around} dataTestId="around">
          <Before />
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
  const { nonText } = resolveContrast(theme.contrast);
  const colorOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
  const under = paintedOver([getComputedStyle(screen.getByTestId('around')).backgroundColor], [background.default, background.paper]);
  const over = paintedOver([alpha(action.active, action.hoverOpacity)], under);
  const parts = [...screen.getAllByRole('button'), ...screen.getAllByRole('link')];
  expect(parts).toHaveLength(8);
  for (const part of parts) {
    const { backgroundColor: rest, color } = getComputedStyle(part);
    const before = colorOf(part.getAttribute('aria-pressed') === 'true' ? 'primary' : 'muted');
    const pointed = hoverInk(part, 'hover');
    // The pointer's ground takes the place of the button's own, and a touch screen paints none.
    const states = { 'at rest': [color, paintedOver([rest], under)], pointed: [pointed, over], tapped: [hoverInk(part, 'none'), under] } as const;
    for (const [state, [ink, grounds]] of Object.entries(states)) {
      expectRead(theme, 'nonText', ink, [...grounds]);
      for (const ground of grounds) {
        const shows = (shade: string, share: number): number => worstRatio(shade, [blend(ground, shade, share)], nonText);
        // Pressed under the pointer, an ink that did not show before the press gave way to one that does.
        const gaveWay = state === 'pointed' && shows(before, 0) < nonText;
        for (const share of gaveWay ? [0] : [0, RIPPLE]) {
          expect(shows(ink, share), `${state}, ${ink} on ${ground}, ripple ${share}, before ${before}`).toBeGreaterThanOrEqual(Math.min(nonText, shows(before, share)) - 0.01);
        }
      }
    }
    // The pointer changes the ink only where the one at rest does not show there.
    if (worstRatio(color, over, nonText) >= nonText) expect(written(pointed)).toBe(written(color));
  }
});

const FILLS = ['#a16207', '#e11d48', '#777777', '#c2410c', '#0e7490', '#ffd54f', '#1b2a4a'];

/** A wash no ratio can be read from is see-through all the same: what shows through it is the fill. */
it.each((['light', 'dark'] as const).flatMap((mode) => FILLS.map((fill) => [mode, fill] as const)))('holds the icon under the pointer on the fill where %s `action.active` is unreadable, on %s', (mode, fill) => {
  const theme = createUiTheme({ mode, contrast: { text: 7, nonText: 4.5 }, palette: { primary: fill } });
  const active = 'color(display-p3 0.2 0.2 0.2)';
  const mui = createTheme(muiThemeOptionsFrom(theme), { palette: { action: { active } } });
  render(
    <FreshStyles>
      <ThemeProvider theme={mui}>
        <Box bg="primary" bgStep="solid" dataTestId="around">
          <Dashboard defaultFiltersVisible>
            <DashboardInfo title="t" ariaLabel="about">a</DashboardInfo>
            <DashboardFilterToggle hideLabel="shown" showLabel="hidden" />
          </Dashboard>
        </Box>
      </ThemeProvider>
    </FreshStyles>,
  );
  const ground = getComputedStyle(screen.getByTestId('around')).backgroundColor;
  for (const part of screen.getAllByRole('button')) expectRead(theme, 'nonText', hoverInk(part, 'hover'), [ground]);
});
