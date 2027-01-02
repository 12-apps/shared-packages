import { cleanup, render, screen } from '@testing-library/react';
import { afterEach } from 'vitest';

import { progressOnTrackCases } from './progress-on-track.cases';
import { createTheme, type Theme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import type { UiTheme } from '../../../tokens/theme';
import { clearStyles, FreshStyles } from '../../layout/Box/__tests__/FreshStyles';
import { Box } from '../../layout/Box/Box';
import { Progress } from '../Progress';
import { getColorFromTheme } from '../Progress/Progress.styles';

afterEach(() => {
  cleanup();
  clearStyles();
});

const COLOUR = /rgba?\([^)]+\)|#[\da-f]{6}/giu;

/** The colours of the bar as its own rules state them: jsdom lets MUI's weaker rule win, where a browser does not. */
const barColours = (root: HTMLElement): readonly string[] => {
  const rules = [...document.styleSheets]
    .flatMap((sheet) => [...sheet.cssRules])
    .filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && rule.selectorText === `.${[...root.classList].at(-1)} .MuiLinearProgress-bar`);
  const painted = rules.map(({ style }) => style.getPropertyValue('background') || style.getPropertyValue('background-color')).filter(Boolean);
  return painted.at(-1)?.match(COLOUR) ?? [];
};

const muiOf = (theme: UiTheme): Theme => createTheme(muiThemeOptionsFrom(theme));

progressOnTrackCases('web', (theme, color) => getColorFromTheme(muiOf(theme), color), (theme, around, props) => {
  render(
    <FreshStyles>
      <ThemeProvider theme={muiOf(theme)}>
        <Box {...around} dataTestId="around"><Progress {...props} dataTestId="p" /></Box>
      </ThemeProvider>
    </FreshStyles>,
  );
  const styleOf = (id: string): CSSStyleDeclaration => getComputedStyle(screen.getByTestId(id));
  const lies = { around: styleOf('around').backgroundColor };
  try {
    if (props.variant === 'circular') {
      const arc = styleOf('p-circular').color;
      const drawn = screen.getByTestId('p-circular').querySelector('circle')?.getAttribute('stroke') ?? '';
      const track = screen.queryByTestId('p-track')?.querySelector('circle')?.getAttribute('stroke') ?? undefined;
      return { ...lies, fills: [arc, drawn], track };
    }
    return { ...lies, fills: barColours(screen.getByTestId('p-linear')), track: styleOf('p-linear').backgroundColor };
  } finally {
    cleanup();
    clearStyles();
  }
});
