import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { controlNeutral, fieldWell } from './field-paint.native';
import { controlNeutral as webControlNeutral, fieldWell as webFieldWell } from './ink';
import { createUiTheme } from './theme';

describe.each(['light', 'dark'] as const)('the field paints native reads, in %s mode', (mode) => {
  const native = createUiTheme({ mode });
  const { background, grey } = native.palette;
  const web = createTheme({ palette: { mode, background, grey } });

  it('lays the same well under a field as the web', () => {
    expect(fieldWell(native)).toBe(webFieldWell(web));
  });

  it('draws the controls in the same grey as the web', () => {
    expect(controlNeutral(native).main).toBe(webControlNeutral(web).main);
  });
});
