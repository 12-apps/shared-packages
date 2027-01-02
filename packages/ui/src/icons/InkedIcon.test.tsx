import { createTheme, ThemeProvider } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Icon } from './Icon';
import { InkedIcon } from './InkedIcon';

const theme = createTheme({ palette: { success: { main: '#2b6e3e' }, text: { disabled: '#999999' } } });
const drawn = (icon: React.ReactElement): string => {
  render(<ThemeProvider theme={theme}>{icon}</ThemeProvider>);
  return getComputedStyle(screen.getByTestId('icon')).color;
};

describe('InkedIcon (web)', () => {
  it("gives any icon with no colour of its own the role's main", () => {
    expect(drawn(<InkedIcon color="success"><svg data-testid="icon" /></InkedIcon>)).toBe('rgb(43, 110, 62)');
  });

  it('gives the house Icon the same', () => {
    render(
      <ThemeProvider theme={theme}>
        <InkedIcon color="success" dataTestId="ink"><Icon name="Info" /></InkedIcon>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('ink')).toHaveStyle({ color: 'rgb(43, 110, 62)' });
    expect(screen.getByTestId('ink')).toContainElement(screen.getByTestId('icon-Info'));
  });

  it("draws the theme's disabled ink when the control is off", () => {
    expect(drawn(<InkedIcon color="success" disabled><svg data-testid="icon" /></InkedIcon>)).toBe('rgb(153, 153, 153)');
  });

  it('draws the ink that reads on a control filled with the role', () => {
    expect(drawn(<InkedIcon color="success" ink="onFill"><svg data-testid="icon" /></InkedIcon>)).toBe('rgb(255, 255, 255)');
  });

  it('holds any icon at the size asked for, in px, and leaves it its own with none', () => {
    render(
      <ThemeProvider theme={theme}>
        <InkedIcon color="success" size="px(22)"><svg data-testid="held" width={40} height={40} /></InkedIcon>
        <InkedIcon color="success"><svg data-testid="own" /></InkedIcon>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('held')).toHaveStyle({ width: '22px', height: '22px' });
    expect(getComputedStyle(screen.getByTestId('own')).width).not.toBe('22px');
    const { display, flexShrink } = getComputedStyle(screen.getByTestId('held').parentElement!);
    expect([display, flexShrink]).toEqual(['inline-flex', '0']);
  });

  it('leaves an icon with its own colour', () => {
    expect(drawn(<InkedIcon color="success"><svg data-testid="icon" style={{ color: 'rgb(1, 2, 3)' }} /></InkedIcon>)).toBe('rgb(1, 2, 3)');
  });
});
