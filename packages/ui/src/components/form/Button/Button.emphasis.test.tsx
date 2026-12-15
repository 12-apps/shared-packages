import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';
import { buttonEmphasis } from './Button.styles';

describe('Button weight and minTapHeight (web)', () => {
  it('draws the label in the theme\'s bold', () => {
    render(
      <Button weight="bold" dataTestId="b">
        Ativar
      </Button>,
    );
    expect(screen.getByTestId('b')).toHaveStyle({ fontWeight: '700' });
  });

  it('keeps the house weight without it', () => {
    render(<Button dataTestId="m">Ativar</Button>);
    expect(screen.getByTestId('m')).toHaveStyle({ fontWeight: '500' });
  });

  it('floors the height at the larger of the size and the asked px, through the type scale', () => {
    const theme = createTheme();
    expect(buttonEmphasis('md', 'bold', 40)(theme)).toEqual({
      fontWeight: theme.typography.fontWeightBold,
      minHeight: 'max(2.5rem, 2.5rem)',
    });
    expect(buttonEmphasis('xs', undefined, 40)(theme)).toEqual({ minHeight: 'max(2rem, 2.5rem)' });
    expect(buttonEmphasis('xl', undefined, 40)(theme)).toEqual({ minHeight: 'max(3.5rem, 2.5rem)' });
    expect(buttonEmphasis('md', undefined, undefined)(theme)).toEqual({});
  });
});
