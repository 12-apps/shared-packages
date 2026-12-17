import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { AppFrame } from '../../layout/AppFrame';
import { appBottomInset, fixedLayerStyle } from './FixedLayer';
import { FixedLayer } from './index';

/**
 * THE LAYER AGAINST THE APP'S SHELL AND THE NOTCH (round 1, FUT-7331):
 * a bottom layer written inside `AppFrame.Column` stands on the column's docked
 * bottom bar (`--app-bottom-inset`) instead of covering it, and the edge's
 * safe-area strip is painted by the layer's `surface`, never see-through.
 */
const theme = createTheme();

function Shell({ inset, children }: { inset: string; children: React.ReactNode }): React.JSX.Element {
  return (
    <ThemeProvider theme={theme}>
      <AppFrame.Column bottomInset={inset} dataTestId="column">
        <div data-testid="page">
          <p>Pedido #12</p>
          {children}
        </div>
        <nav data-testid="nav">Pedidos</nav>
      </AppFrame.Column>
    </ThemeProvider>
  );
}

describe('FixedLayer in AppFrame.Column', () => {
  it('stands on the docked bar: bottom is the column bottomInset, not 0', () => {
    render(<Shell inset="60px"><FixedLayer dataTestId="bar">Desfazer</FixedLayer></Shell>);
    const bar = screen.getByTestId('bar');
    expect(document.body.contains(bar)).toBe(true);
    expect(screen.getByTestId('column').contains(bar)).toBe(false);
    expect(bar.style.bottom).toBe('60px');
  });

  it('reads the inset where it is written, through the elements between it and the column', () => {
    render(<Shell inset="60px"><span data-testid="deep" /></Shell>);
    const { value, setter } = appBottomInset(screen.getByTestId('deep'));
    expect(value).toBe('60px');
    expect(setter).toBe(screen.getByTestId('column'));
  });

  it('outside any AppFrame.Column there is nothing to clear: bottom stays 0', () => {
    render(<ThemeProvider theme={theme}><div><FixedLayer dataTestId="bar">Desfazer</FixedLayer></div></ThemeProvider>);
    expect(appBottomInset(document.body).value).toBe('');
    expect(screen.getByTestId('bar').style.bottom).toBe('0px');
  });

  it('a column with no bar (0px) leaves the layer on the screen edge', () => {
    render(<Shell inset="0px"><FixedLayer dataTestId="bar">Desfazer</FixedLayer></Shell>);
    expect(screen.getByTestId('bar').style.bottom).toBe('0px');
  });

  it('follows the bar when the column inset changes (the bar docks or folds)', () => {
    const { rerender } = render(<Shell inset="60px"><FixedLayer dataTestId="bar">Desfazer</FixedLayer></Shell>);
    expect(screen.getByTestId('bar').style.bottom).toBe('60px');
    rerender(<Shell inset="44px"><FixedLayer dataTestId="bar">Desfazer</FixedLayer></Shell>);
    act(() => {
      window.dispatchEvent(new Event('resize'));
    });
    expect(screen.getByTestId('bar').style.bottom).toBe('44px');
  });

  it('a top layer is not moved by the bottom bar: it holds the screen top, over the header', () => {
    render(<Shell inset="60px"><FixedLayer edge="top" dataTestId="bar">Sem conexão</FixedLayer></Shell>);
    const bar = screen.getByTestId('bar');
    expect(bar.style.top).toBe('0px');
    expect(bar.style.bottom).toBe('');
  });
});

describe('fixedLayerStyle clearance and surface', () => {
  it('stands clearance off the edge and pads only the safe area the bar does not already cover', () => {
    const style = fixedLayerStyle({ edge: 'bottom', box: null, zIndex: 1100, clearance: 'calc(3.25rem + env(safe-area-inset-bottom))' });
    expect(style.bottom).toBe('calc(3.25rem + env(safe-area-inset-bottom))');
    expect(style.paddingBottom).toBe(
      'max(0px, calc(env(safe-area-inset-bottom, 0px) - calc(3.25rem + env(safe-area-inset-bottom))))',
    );
  });

  it('with no clearance the edge is 0 and padded by its whole safe-area inset', () => {
    const style = fixedLayerStyle({ edge: 'bottom', box: null, zIndex: 1100 });
    expect(style.bottom).toBe(0);
    expect(style.paddingBottom).toBe('env(safe-area-inset-bottom, 0px)');
  });

  it('paints its background, so the padded safe-area strip is never see-through', () => {
    const style = fixedLayerStyle({ edge: 'top', box: null, zIndex: 1100, background: '#fff' });
    expect(style.backgroundColor).toBe('#fff');
    expect(style.paddingTop).toBe('env(safe-area-inset-top, 0px)');
  });

  it('with no background it stays see-through (a lone floating button)', () => {
    expect(fixedLayerStyle({ edge: 'bottom', box: null, zIndex: 1100 })).not.toHaveProperty('backgroundColor');
  });
});

describe('FixedLayer surface (web)', () => {
  it('surface="paper" paints the layer the paper colour, edge to edge', () => {
    render(<ThemeProvider theme={theme}><FixedLayer surface="paper" dataTestId="bar">Desfazer</FixedLayer></ThemeProvider>);
    expect(screen.getByTestId('bar').style.backgroundColor).toBe('rgb(255, 255, 255)');
  });

  it('surface="raised" paints the same colour a raised Box does', () => {
    render(<ThemeProvider theme={theme}><FixedLayer surface="raised" dataTestId="bar">Desfazer</FixedLayer></ThemeProvider>);
    expect(screen.getByTestId('bar').style.backgroundColor).not.toBe('');
  });

  it('no surface: nothing painted', () => {
    render(<ThemeProvider theme={theme}><FixedLayer dataTestId="bar">Desfazer</FixedLayer></ThemeProvider>);
    expect(screen.getByTestId('bar').style.backgroundColor).toBe('');
  });
});
