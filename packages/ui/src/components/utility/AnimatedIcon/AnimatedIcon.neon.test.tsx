/** The light of a `neon` icon stops where its glyph would no longer read on the page (FUT-8236). */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { AnimatedIcon } from './AnimatedIcon';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { decomposeColor } from '../../../tokens/color';
import { worstRatio } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { emittedCss } from '../../layout/SettingCard/__tests__/emitted-css';

const LEVELS = [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }];
const BRANDS = ['#6366f1', '#ffd400', '#1b2a4a'];
const TYPED = [undefined, '#00ff00', '#00ffff', '#ff00ff', '#ffffff', '#123456'];
const cases = (['light', 'dark'] as const).flatMap((mode) => LEVELS.flatMap((contrast) => BRANDS.map((main) => [mode, contrast.text, main, contrast] as const)));

const clamp = (value: number): number => Math.min(255, Math.max(0, Math.round(value)));
/** The colour a browser paints under each filter. */
const painted = (color: string, brightness: number, contrast: number): string =>
  `rgb(${decomposeColor(color).values.slice(0, 3).map((value) => clamp((clamp(value * brightness) - 127.5) * contrast + 127.5)).join()})`;

describe.each(cases)('a neon icon, %s at %s, brand %s', (mode, _text, main, contrast) => {
  const ui = createUiTheme({ mode, contrast, palette: { primary: { main } } });
  const { paper, default: page } = ui.palette.background;

  it.each(TYPED)('reads at rest and hovered, typed %s', (color) => {
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>
        <AnimatedIcon variant="none" neon color={color} dataTestId="icon"><svg /></AnimatedIcon>
      </ThemeProvider>,
    );
    const icon = screen.getByTestId('icon');
    const filters = [...emittedCss(icon).matchAll(/filter:\s*(none|brightness\(([\d.]+)\) contrast\(([\d.]+)\))/gu)];
    expect(filters.length).toBeGreaterThanOrEqual(2);
    for (const [filter, , brightness = '1', raised = '1'] of filters) {
      const ink = painted(getComputedStyle(icon).color, Number(brightness), Number(raised));
      expect(worstRatio(ink, [paper, page], contrast.nonText), `${ink} under ${filter}`).toBeGreaterThanOrEqual(contrast.nonText);
    }
  });
});

it('keeps the whole light where the glyph reads under it', () => {
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark' })))}>
      <AnimatedIcon variant="none" neon color="#00ffff" dataTestId="icon"><svg /></AnimatedIcon>
    </ThemeProvider>,
  );
  expect(emittedCss(screen.getByTestId('icon'))).toContain('brightness(1.2) contrast(1.2)');
});
