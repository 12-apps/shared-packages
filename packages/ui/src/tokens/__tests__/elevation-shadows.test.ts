import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { ELEVATION_SHADOWS } from '../ink.core';

describe('ELEVATION_SHADOWS', () => {
  const { shadows } = createTheme();

  it.each([1, 2, 3, 4, 6, 8, 16] as const)("holds MUI's shadows[%i]", (step) => {
    expect(ELEVATION_SHADOWS[step]).toBe(shadows[step]);
  });
});
