/** A colour typed for the glyph is held on the fill of the `Box` around it, not on the page (FUT-8236). */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { AnimatedIcon } from './AnimatedIcon';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';

const NAVY = '#1b2a4a';
const LEVELS = [{ text: 4.5, nonText: 3 }, { text: 7, nonText: 4.5 }];
const cases = (['light', 'dark'] as const).flatMap((mode) => LEVELS.map((contrast) => [mode, contrast.text, contrast] as const));

it.each(cases)('keeps a typed white white inside a dark filled Box, %s at %s', (mode, _text, contrast) => {
  const ui = createUiTheme({ mode, contrast, palette: { primary: { main: NAVY } } });
  const icon = (id: string) => (
    <AnimatedIcon variant="none" color="#ffffff" dataTestId={id}>
      <svg />
    </AnimatedIcon>
  );
  render(
    <ThemeProvider theme={createTheme(muiThemeOptionsFrom(ui))}>
      {icon('page')}
      <Box bg="primary" dataTestId="box">{icon('filled')}</Box>
    </ThemeProvider>,
  );
  const inkOf = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
  expect(getComputedStyle(screen.getByTestId('box')).backgroundColor).toBe('rgb(27, 42, 74)');
  expect(inkOf('filled')).toBe('rgb(255, 255, 255)');
  // On a light page the same white is not drawn: the fill is what keeps it.
  expect(inkOf('page') === 'rgb(255, 255, 255)').toBe(mode === 'dark');
});
