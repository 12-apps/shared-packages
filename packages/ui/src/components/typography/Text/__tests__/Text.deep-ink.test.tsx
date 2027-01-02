import { createTheme, ThemeProvider, type Theme } from '@mui/material/styles/index.js';
import * as React from 'react';
import { describe } from 'vitest';

import { Text } from '../Text';
import { deepInkCases, deepTexts } from './Text.deep-ink.cases';

describe('Text (web): ink="deep" (FUT-9324)', () => {
  deepInkCases(
    (mode, main) => createTheme({ palette: { mode, warning: { main } } }),
    (theme, text) => <ThemeProvider theme={theme as Theme}>{deepTexts(text)}</ThemeProvider>,
    Text,
  );
});
