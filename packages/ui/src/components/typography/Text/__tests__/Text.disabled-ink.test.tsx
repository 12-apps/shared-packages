import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import * as React from 'react';
import { describe } from 'vitest';

import { Text } from '../Text';
import { disabledInkCases } from './Text.disabled-ink.cases';

describe('Text (web): ink="disabled" (FUT-9324)', () => {
  disabledInkCases(
    (mode, disabled, children) => (
      <ThemeProvider theme={createTheme({ palette: { mode, text: { disabled } } })}>{children}</ThemeProvider>
    ),
    Text,
  );
});
