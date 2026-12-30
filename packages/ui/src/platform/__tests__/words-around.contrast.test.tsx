import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import * as React from 'react';

import { contrastCases, type Renderer } from './words-around.contrast.cases';
import { Box } from '../../components/layout/Box/Box';
import { Text } from '../../components/typography/Text/Text';

contrastCases({
  Box: Box as Renderer['Box'],
  Text: Text as Renderer['Text'],
  themed: (mode) => {
    const theme = createTheme({ palette: { mode } });
    return { page: theme.palette.background.default, wrap: (children) => <ThemeProvider theme={theme}>{children}</ThemeProvider> };
  },
});
