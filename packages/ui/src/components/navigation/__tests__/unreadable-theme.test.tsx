import { extendTheme, type Theme, ThemeProvider, useTheme } from '@mui/material/styles/index.js';

import { drawsWhatItCannotRead } from './unreadable-theme.cases';
import type { Shell } from '../../../test-utils/__tests__/contrast-grid';
import { webShell } from '../../../test-utils/__tests__/contrast-shell';
import { createUiTheme } from '../../../tokens/theme';
import { Stepper } from '../../data-display/Stepper/Stepper';
import { Accordion, AccordionActions, AccordionDetails, AccordionSummary } from '../../layout/Accordion/Accordion';
import { WorkflowStep } from '../../utility/WorkflowStep/WorkflowStep';
import { Breadcrumbs } from '../Breadcrumbs/Breadcrumbs';
import { Pagination } from '../Pagination/Pagination';
import { Tabs } from '../Tabs/Tabs';

/**
 * MUI builds no theme from a colour it cannot read, so the host lays its own over one it could, as a `cssVariables` theme does:
 * with `theme.vars` there, MUI's own styles read the variables and mix nothing.
 */
const { vars } = extendTheme();

const shell: Shell = {
  ...webShell,
  wrap: (theme, children) => {
    const { mode, primary, text, background, divider } = theme.palette;
    const over = (built: Theme): Theme => {
      const palette = { ...built.palette, primary, text: { ...built.palette.text, ...text }, background: { ...built.palette.background, ...background }, divider };
      return Object.assign({}, built, { palette, vars: { ...vars, palette: { ...vars.palette, ...palette } } });
    };
    return webShell.wrap(createUiTheme({ mode, contrast: { text: 7, nonText: 4.5 } }), <ThemeProvider theme={over}>{children}</ThemeProvider>);
  },
};

drawsWhatItCannotRead(shell, useTheme, { Tabs, Pagination, Breadcrumbs, Stepper, WorkflowStep, accordion: { Accordion, AccordionSummary, AccordionDetails, AccordionActions } });
