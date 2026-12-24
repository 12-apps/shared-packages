import Inventory2Icon from '@mui/icons-material/Inventory2';
import CssBaseline from '@mui/material/CssBaseline/index.js';
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import type * as React from 'react';

const theme = createTheme();

interface Drawn<Children> {
  /** The look on the web; a device takes its own from the theme. */
  webStyle: React.CSSProperties;
  children: Children;
}

/** What stands around the palette in its stories. */
export const PalettePage = ({ webStyle, children }: Drawn<React.ReactNode>): React.JSX.Element => (
  <ThemeProvider theme={theme}>
    <CssBaseline />
    <div style={webStyle}>{children}</div>
  </ThemeProvider>
);

/** The icon that leads a result with no picture. */
export const ResultIcon = (): React.JSX.Element => <Inventory2Icon fontSize="small" />;

/** What the palette says before anything is typed. */
export const EmptyHint = ({ webStyle, children }: Drawn<string>): React.JSX.Element => (
  <div style={webStyle}>{children}</div>
);
