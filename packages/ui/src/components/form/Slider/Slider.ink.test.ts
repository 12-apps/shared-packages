/**
 * The value bubble of the gradient look writes the ink of the fill it paints
 * (FUT-8028). It kept MUI's fixed white, which a dark theme's lighter primary
 * leaves near 2.5:1. Without `gradient` the bubble paints no fill, so the ink
 * of the role's fill has no place on it.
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
  const bubble = (text: number, primary: string | undefined, flags: { gradient?: boolean; glass?: boolean }) => {
    const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })));
    const sx = sliderSx(theme, flags) as Record<string, Record<string, string>>;
    return sx['& .MuiSlider-valueLabel'] ?? {};
  };

  it.each(rows)('holds $text at each stop of its gradient, $seed', ({ text, primary }) => {
    const part = bubble(text, primary, { gradient: true });
    const stops = String(part['background']).match(/#[0-9a-f]{6}|rgba?\([^)]*\)/gi) ?? [];
    expect(stops).toHaveLength(2);
    for (const stop of stops) expect(exactSeen(String(part['color']), stop)).toBeGreaterThanOrEqual(text);
  });

  it.each([{ look: 'plain', flags: {} }, { look: 'glass', flags: { glass: true } }])('paints no fill in the $look look, and takes no ink from one', ({ flags }) => {
    const part = bubble(4.5, undefined, flags);
    expect(part['background']).toBe('unset');
    expect(part['color']).toBeUndefined();
  });
});
