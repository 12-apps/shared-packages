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

  it('leaves an icon with its own colour', () => {
    expect(drawn(<InkedIcon color="success"><svg data-testid="icon" style={{ color: 'rgb(1, 2, 3)' }} /></InkedIcon>)).toBe('rgb(1, 2, 3)');
  });
});
