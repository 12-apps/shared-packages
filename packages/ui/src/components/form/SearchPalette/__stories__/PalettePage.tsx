import Inventory2Icon from '@mui/icons-material/Inventory2';
import CssBaseline from '@mui/material/CssBaseline/index.js';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import type * as React from 'react';

const theme = createTheme();

/** What stands around the palette in its stories. */
export const PalettePage = ({ children }: { children: React.ReactNode }): React.JSX.Element => (
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <div style={{ maxWidth: 640, padding: 24, background: '#f1f3f4' }}>{children}</div>
  </ThemeProvider>
);

/** The icon that leads a result with no picture. */
export const ResultIcon = (): React.JSX.Element => <Inventory2Icon fontSize="small" />;

/** What the palette says before anything is typed. */
export const EmptyHint = ({ children }: { children: string }): React.JSX.Element => (
  <div style={{ padding: '8px 16px', color: '#5f6368', fontSize: 13 }}>{children}</div>
);
