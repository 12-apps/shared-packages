import Box from '@mui/material/Box/index.js';
import { ThemeProvider, createTheme, useTheme } from '@mui/material/styles/index.js';
import * as React from 'react';

interface TintedPageProps {
  /** The page's colour in each mode. */
  tint: { light: string; dark: string };
  children: React.ReactNode;
}

/** The theme around it with its page tinted, its paper left alone. */
export function TintedPage({ tint, children }: TintedPageProps): React.JSX.Element {
  const outer = useTheme();
  return (
    <ThemeProvider theme={createTheme(outer, { palette: { background: { default: tint[outer.palette.mode] } } })}>
      {children}
    </ThemeProvider>
  );
}

/** A page that holds a sheet of paper, then what stands straight on it. */
export function TwoGrounds({ paper, children }: { paper: React.ReactNode; children: React.ReactNode }): React.JSX.Element {
  return (
    <Box data-testid="grounds" sx={{ bgcolor: 'background.default', p: 2, display: 'flex', flexDirection: 'column', gap: 2 }}>
      <Box data-testid="ground-paper" sx={{ bgcolor: 'background.paper', p: 2 }}>
        {paper}
      </Box>
      <Box data-testid="ground-page">{children}</Box>
    </Box>
  );
}
