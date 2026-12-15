import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Card } from './Card';

/**
 * The accent card reproduces the admin's setup block (`setup-block.tsx`) and
 * install prerequisite (`install-prerequisites.tsx`) cards: these read what
 * emotion painted against the default MUI theme (4px base radius, 8px spacing):
 * the corner is 1.5 base radii, which is 12px on a host whose base is 8px.
 */
describe('Card accent (web)', () => {
  it('draws the divider border, the 4px warning edge, a 1.5-radius corner and 14px by 16px of padding', () => {
    render(
      <Card accent="warning" dataTestId="setup">
        Falta ativar o caixa
      </Card>,
    );
    const card = screen.getByTestId('setup');
    const theme = createTheme();
    const painted = getComputedStyle(card);
    expect(card).toHaveStyle({ borderTopColor: theme.palette.divider, borderTopStyle: 'solid' });
    expect({
      borderLeftWidth: painted.borderLeftWidth,
      borderLeftColor: painted.borderLeftColor,
      borderRadius: painted.borderRadius,
      padding: [painted.paddingTop, painted.paddingRight, painted.paddingBottom, painted.paddingLeft],
      backgroundColor: painted.backgroundColor,
      boxShadow: painted.boxShadow,
    }).toEqual({
      // 4px at the 16px root: the edge is drawn through the type scale.
      borderLeftWidth: '0.25rem',
      borderLeftColor: 'rgb(237, 108, 2)',
      borderRadius: '6px',
      padding: ['14px', '16px', '14px', '16px'],
      backgroundColor: 'rgb(255, 255, 255)',
      boxShadow: 'none',
    });
  });

  it('is the element it is asked to be, named by aria-labelledby', () => {
    render(
      <>
        <h2 id="t">Caixa</h2>
        <Card accent="warning" as="section" aria-labelledby="t" dataTestId="s">
          x
        </Card>
      </>,
    );
    const card = screen.getByTestId('s');
    expect(card.tagName).toBe('SECTION');
    expect(screen.getByRole('region', { name: 'Caixa' })).toBe(card);
  });

  it('draws on whatever is under it with surface="transparent", as a list item', () => {
    render(
      <ul>
        <Card accent="warning" surface="transparent" as="li" dataTestId="li">
          x
        </Card>
      </ul>,
    );
    const card = screen.getByTestId('li');
    expect(card.tagName).toBe('LI');
    expect(card).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0)' });
  });

  it('takes each accent colour and the host theme\'s radius and spacing', () => {
    const host = createTheme({ shape: { borderRadius: 4 }, spacing: 4 });
    render(
      <ThemeProvider theme={host}>
        {(['warning', 'info', 'success', 'error'] as const).map((accent) => (
          <Card key={accent} accent={accent} dataTestId={accent}>
            x
          </Card>
        ))}
      </ThemeProvider>,
    );
    for (const accent of ['warning', 'info', 'success', 'error'] as const) {
      const card = screen.getByTestId(accent);
      expect(card).toHaveStyle({ borderLeftColor: host.palette[accent].main });
      const painted = getComputedStyle(card);
      expect([painted.borderLeftWidth, painted.borderRadius, painted.paddingTop, painted.paddingLeft]).toEqual(['0.25rem', '6px', '7px', '8px']);
    }
  });

  it('leaves a card with no accent as it was', () => {
    render(<Card dataTestId="plain">x</Card>);
    expect(screen.getByTestId('plain')).not.toHaveStyle({ borderLeftWidth: '0.25rem' });
  });
});
