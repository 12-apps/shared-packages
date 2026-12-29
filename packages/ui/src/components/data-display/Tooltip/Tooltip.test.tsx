/**
 * The web `light` bubble is white in both modes, so its text is chosen against
 * that white: `text.primary` is white in a dark theme (FUT-7239).
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { Tooltip } from './Tooltip';
import { getContrastRatio } from '../../../tokens/color';

afterEach(cleanup);

const paintedLight = (theme: ReturnType<typeof createTheme>) => {
  render(
    <ThemeProvider theme={theme}>
      <Tooltip title="Mesa sem pedidos" variant="light" open>
        <span>Mesa 4</span>
      </Tooltip>
    </ThemeProvider>,
  );
  const style = getComputedStyle(document.querySelector('.MuiTooltip-tooltip') as HTMLElement);
  return { ink: style.color, ground: style.backgroundColor };
};

describe('the web light variant', () => {
  it('keeps its text readable on its white bubble in a dark theme', () => {
    const { ink, ground } = paintedLight(createTheme({ palette: { mode: 'dark' } }));
    expect(getContrastRatio(ink, ground)).toBeGreaterThanOrEqual(4.5);
  });

  it.each([
    ['the stock', 'rgba(0, 0, 0, 0.87)'],
    ["a host's own", 'rgb(71, 85, 105)'],
  ])('paints %s text colour of a light theme as it is', (_whose, primary) => {
    const { ink } = paintedLight(createTheme({ palette: { text: { primary } } }));
    expect(ink).toBe(primary);
  });
});

it('names its trigger with a title that is a string', () => {
  render(<Tooltip title="Mesa sem pedidos"><button type="button">4</button></Tooltip>);
  expect(screen.getByRole('button', { name: 'Mesa sem pedidos' })).toBeTruthy();
});
