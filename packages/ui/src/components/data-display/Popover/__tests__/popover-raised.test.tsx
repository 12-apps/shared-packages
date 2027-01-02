import { alpha, createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Popover } from '../Popover';
import type { PopoverProps } from '../Popover.types';

/** `variant="raised"` on the web paper (FUT-9324). */
describe.each(['light', 'dark'] as const)('Popover raised (web), %s', (mode) => {
  const theme = createTheme({ palette: { mode } });
  const paper = (given: Partial<PopoverProps>, host: object = {}): CSSStyleDeclaration => {
    render(
      <ThemeProvider theme={{ ...theme, ...host }}>
        <Popover open anchorReference="none" PaperProps={{ 'data-testid': 'paper' } as never} {...given}>content</Popover>
      </ThemeProvider>,
    );
    return getComputedStyle(screen.getByTestId('paper'));
  };
  const flat = (colour: string): string => colour.replaceAll(' ', '');

  it('draws the raised surface, the whole divider, a round corner and a shadow in the ink', () => {
    const style = paper({ variant: 'raised' }, { uiSurfaces: { raised: 'rgb(1, 2, 3)' } });
    expect(style.backgroundColor).toBe('rgb(1, 2, 3)');
    expect(flat(style.borderTopColor)).toBe(flat(theme.palette.divider));
    expect(style.borderTopLeftRadius || style.borderRadius).toBe('0.75rem');
    expect(flat(style.boxShadow)).toContain(flat(alpha(theme.palette.text.primary, 0.22)));
  });

  it('leaves the default look on the plain paper and its faint edge', () => {
    const style = paper({}, { uiSurfaces: { raised: 'rgb(1, 2, 3)' } });
    expect(style.backgroundColor).not.toBe('rgb(1, 2, 3)');
    expect(flat(style.borderTopColor)).not.toBe(flat(theme.palette.divider));
  });
});
