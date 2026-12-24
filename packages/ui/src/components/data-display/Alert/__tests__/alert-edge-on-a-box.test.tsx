import * as React from 'react';

import { type AlertEdgeParts, describeAlertEdge } from './alert-edge-on-a-box.suite';
import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import type { UiTheme } from '../../../../tokens/theme';
import { Box } from '../../../layout/Box/Box';
import { Alert } from '../Alert';

const Provider = ({ theme, children }: { theme: UiTheme; children: React.ReactNode }): React.JSX.Element => <ThemeProvider theme={createTheme(muiThemeOptionsFrom(theme))}>{children}</ThemeProvider>;

describeAlertEdge('web', { Provider, Box, Alert, id: 'data-testid' } as unknown as AlertEdgeParts);
