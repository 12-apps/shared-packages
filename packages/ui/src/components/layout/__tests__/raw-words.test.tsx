import { afterEach } from 'vitest';

import { rawWordsCases } from './raw-words.cases';
import { createTheme, ThemeProvider } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { Ledger, TagList } from '../../data-display/CardKit/list-card-parts';
import { Stepper } from '../../data-display/Stepper/Stepper';
import { clearStyles, FreshStyles } from '../Box/__tests__/FreshStyles';
import { Box } from '../Box/Box';
import type { BoxProps } from '../Box/Box.types';
import { Dashboard } from '../Dashboard/Dashboard';
import { Drawer } from '../Drawer/Drawer';

afterEach(clearStyles);

rawWordsCases(
  'web',
  { Box, Stepper, Ledger, TagList, Dashboard, DashboardHeader: Dashboard.Header, Drawer },
  (around, children) => <Box {...(around as Omit<BoxProps, 'ref'>)} dataTestId="around">{children}</Box>,
  (theme, children) => <FreshStyles><ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>{children}</ThemeProvider></FreshStyles>,
);
