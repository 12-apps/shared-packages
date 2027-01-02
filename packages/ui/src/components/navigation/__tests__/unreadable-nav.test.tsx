import { extendTheme, type Theme, ThemeProvider, useTheme } from '@mui/material/styles/index.js';

import { drawsWhatItCannotRead } from './unreadable-nav.cases';
import type { Shell } from '../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../test-utils/__tests__/contrast-shell';
import { createUiTheme } from '../../../tokens/theme';
import { MENU, navWith, rail } from '../SectionNav/__tests__/section-nav-menus.cases';
import { SECTION_NAV_INKS, SECTION_NAV_MARKS } from '../SectionNav/__tests__/section-nav-unread.cases';

/** MUI builds no theme from a colour it cannot read, so the host lays its own over one it could, as a `cssVariables` theme does. */
const { vars } = extendTheme();

const shell: Shell = {
  ...webShell,
  wrap: ({ palette: { mode, primary, text, background, divider } }, children) => {
    const over = (built: Theme): Theme => {
      const palette = { ...built.palette, primary, text: { ...built.palette.text, ...text }, background: { ...built.palette.background, ...background }, divider };
      return Object.assign({}, built, { palette, vars: { ...vars, palette: { ...vars.palette, ...palette } } });
    };
    return webShell.wrap(createUiTheme({ mode, contrast: { text: 7, nonText: 4.5 } }), <ThemeProvider theme={over}>{children}</ThemeProvider>);
  },
};

drawsWhatItCannotRead(shell, useTheme, {
  draws: {
    'the bar and its sheet': { element: navWith({ layout: 'bar', more: MENU }), opens: '[data-testid="section-nav-more"]' },
    'the rail and its create menu': { element: rail(), opens: '[data-testid="section-nav-primary"]' },
  },
  marks: SECTION_NAV_MARKS,
  inks: SECTION_NAV_INKS,
});
