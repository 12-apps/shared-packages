/**
 * The value bubble writes the ink of the fill it paints (FUT-8028). It kept
 * MUI's fixed white, which a dark theme's lighter primary leaves near 2.5:1.
 */
import { describe, expect, it } from 'vitest';

import { sliderSx } from './Slider.styles';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';

const SEEDS = [undefined, '#0E9F6E', '#D42B1F', '#1565C0'];

describe.each(['light', 'dark'] as const)('the value bubble, %s', (mode) => {
  const rows = [4.5, 7].flatMap((text) => SEEDS.map((primary) => ({ text, seed: primary ?? 'the default seed', primary })));
  const bubble = (text: number, primary: string | undefined, gradient: boolean) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })));
    const sx = sliderSx(theme, { gradient }) as Record<string, Record<string, string>>;
    return { theme, part: sx['& .MuiSlider-valueLabel'] ?? {} };
  };

  it.each(rows)('reads $text on its fill, $seed', ({ text, primary }) => {
    const { part } = bubble(text, primary, false);
    expect(exactSeen(String(part['color']), String(part['backgroundColor']))).toBeGreaterThanOrEqual(text);
  });

  it.each(rows)('reads no lower on the light end of its gradient than white did, declared $text, $seed', ({ text, primary }) => {
    const { part, theme } = bubble(text, primary, true);
    const { light, main } = theme.palette.primary;
    expect(exactSeen(String(part['color']), light)).toBeGreaterThanOrEqual(exactSeen(theme.palette.common.white, light));
    expect(exactSeen(String(part['color']), main)).toBeGreaterThanOrEqual(text);
  });
});
