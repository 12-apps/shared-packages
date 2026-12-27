import { createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { blend, getContrastRatio } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import { accentInk } from '../accent-ink';
import { ACCENT_ALPHA, TRIGGER_CLEAR } from '../CategorySelect.metrics';
import { triggerClearSx, triggerSx } from '../CategorySelect.styles';

// FUT-9251: the selected trigger wrote its label and × in `primary.dark` in both modes, which on the
// dark field read 3.1:1 and about 1.8:1.
describe.each(['light', 'dark'] as const)('the selected trigger in %s mode', (mode) => {
  const theme = createUiTheme({ mode });
  const ground = blend(theme.palette.background.paper, theme.palette.primary.main, ACCENT_ALPHA.soft);
  const ink = accentInk(theme.palette);

  it('writes its label at 4.5:1 or more on its tinted ground', () => {
    expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it('draws its clear × at 3:1 or more, faded as the web draws it', () => {
    const cross = blend(ground, ink, TRIGGER_CLEAR.opacity);
    expect(getContrastRatio(cross, ground)).toBeGreaterThanOrEqual(3);
  });
});

describe.each(['light', 'dark'] as const)('the web trigger in %s mode', (mode) => {
  const theme = createTheme({ palette: { mode } });

  it('writes the selected label, and so its ×, in the accent ink', () => {
    expect(triggerSx(theme, true, false).color).toBe(accentInk(theme.palette));
  });

  it('rests the × at the fade the contrast floor was measured at', () => {
    expect(triggerClearSx(theme).opacity).toBe(TRIGGER_CLEAR.opacity);
  });
});
