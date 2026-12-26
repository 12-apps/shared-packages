import { createTheme } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button';
import { BUTTON_DENSE_PADDING, BUTTON_SIZES } from './Button.metrics';
import { buttonShape } from './Button.styles';

const SQUARE_44 = { width: '2.75rem', height: '2.75rem', minWidth: 0, minHeight: 0, padding: 0 };

describe('Button tapSize (web)', () => {
  it('draws a text-labelled button as a square of that many px, with no padding and no minimum', () => {
    render(
      <Button variant="outline" size="sm" tapSize={44} dataTestId="plus">
        +
      </Button>,
    );
    expect(screen.getByTestId('plus')).toHaveStyle({ width: '2.75rem', height: '2.75rem', minWidth: '0', minHeight: '0', padding: '0px' });
  });

  it('draws an icon-only button as that square too, not the size\'s own', () => {
    render(<Button size="sm" tapSize={44} icon={<i />} aria-label="Mais" dataTestId="icon" />);
    expect(screen.getByTestId('icon')).toHaveStyle({ width: '2.75rem', height: '2.75rem', minWidth: '0', minHeight: '0' });
  });

  it('wins over minTapHeight and fullWidth', () => {
    render(
      <Button size="sm" tapSize={32} minTapHeight={48} fullWidth dataTestId="small">
        +
      </Button>,
    );
    expect(screen.getByTestId('small')).toHaveStyle({ width: '2rem', height: '2rem', minHeight: '0' });
  });

  it('goes through the type scale, wins over dense, and is ignored by an inline button', () => {
    const theme = createTheme();
    expect(buttonShape('sm', { tapSize: 44 })(theme)).toEqual(SQUARE_44);
    expect(buttonShape('sm', { tapSize: 44, dense: true })(theme)).toEqual(SQUARE_44);
    expect(buttonShape('sm', { tapSize: 44, dense: true, inline: true })(theme)).toEqual({});
    const large = createTheme({ typography: { fontSize: 28 } });
    expect(buttonShape('sm', { tapSize: 44 })(large)).toMatchObject({ width: '5.5rem', height: '5.5rem' });
  });

  it('is ignored, with dense, by a rendered inline button', () => {
    render(
      <>
        <Button variant="text" inline tapSize={44} dense dataTestId="inline-shaped">
          Copiar
        </Button>
        <Button variant="text" inline dataTestId="inline-plain">
          Copiar
        </Button>
      </>,
    );
    const shaped = getComputedStyle(screen.getByTestId('inline-shaped'));
    const plain = getComputedStyle(screen.getByTestId('inline-plain'));
    expect(screen.getByTestId('inline-shaped')).not.toHaveStyle({ width: '2.75rem' });
    expect(screen.getByTestId('inline-shaped')).not.toHaveStyle({ height: '2.75rem' });
    for (const key of ['width', 'height', 'minWidth', 'minHeight', 'paddingLeft', 'paddingRight', 'paddingTop'] as const) {
      expect([key, shaped[key]]).toEqual([key, plain[key]]);
    }
    expect(plain.paddingLeft).toBe('0px');
  });

  it('leaves a button without it as it was', () => {
    render(<Button size="sm" dataTestId="plain">+</Button>);
    expect(screen.getByTestId('plain')).toHaveStyle({ minHeight: '2.5rem', padding: '0px 0.75rem' });
    expect(screen.getByTestId('plain')).not.toHaveStyle({ width: '2.75rem' });
    expect(buttonShape('md', {})(createTheme())).toEqual({});
  });
});

describe('Button dense (web)', () => {
  it('draws the size\'s inline padding one step down and keeps its height and type', () => {
    render(
      <>
        <Button variant="text" size="sm" dense minTapHeight={40} dataTestId="dense">
          Relatar problema
        </Button>
        <Button variant="text" size="sm" minTapHeight={40} dataTestId="plain">
          Relatar problema
        </Button>
      </>,
    );
    const dense = screen.getByTestId('dense');
    expect(dense).toHaveStyle({ paddingLeft: '0.5rem', paddingRight: '0.5rem', paddingTop: '0px', paddingBottom: '0px', fontSize: '0.875rem' });
    expect(dense).toHaveStyle({ minHeight: 'max(2.5rem, 2.5rem)' });
    expect(screen.getByTestId('plain')).toHaveStyle({ paddingLeft: '0.75rem', paddingRight: '0.75rem' });
  });

  it('reads each size\'s number from the shared metrics, under the size\'s own', () => {
    const theme = createTheme();
    for (const size of ['xs', 'sm', 'md', 'lg', 'xl'] as const) {
      const inline = theme.typography.pxToRem(BUTTON_DENSE_PADDING[size]);
      expect(buttonShape(size, { dense: true })(theme), size).toEqual({ paddingLeft: inline, paddingRight: inline });
      expect(BUTTON_DENSE_PADDING[size], size).toBeLessThan(BUTTON_SIZES[size].paddingHorizontal);
    }
    expect(BUTTON_DENSE_PADDING.sm).toBe(BUTTON_SIZES.xs.paddingHorizontal);
  });

  it('does nothing on an icon-only or an inline button', () => {
    const theme = createTheme();
    expect(buttonShape('sm', { dense: true, iconOnly: true })(theme)).toEqual({});
    expect(buttonShape('sm', { dense: true, inline: true })(theme)).toEqual({});
    render(<Button size="sm" dense icon={<i />} aria-label="Mais" dataTestId="icon" />);
    expect(screen.getByTestId('icon')).toHaveStyle({ padding: '0px', minWidth: '2.5rem' });
  });
});

describe('Button noWrap (web)', () => {
  it('keeps the label on one line, where a button without it lets the label break', () => {
    render(
      <>
        <Button noWrap dataTestId="one-line">
          Trocar de faixa
        </Button>
        <Button dataTestId="plain">Trocar de faixa</Button>
      </>,
    );
    expect(screen.getByTestId('one-line')).toHaveStyle({ whiteSpace: 'nowrap' });
    expect(screen.getByTestId('plain')).not.toHaveStyle({ whiteSpace: 'nowrap' });
  });

  it('wins over wrapLabel, and on an inline button too', () => {
    render(
      <>
        <Button noWrap wrapLabel dataTestId="both">
          Trocar de faixa
        </Button>
        <Button variant="text" inline noWrap dataTestId="inline">
          Trocar de faixa
        </Button>
      </>,
    );
    expect(screen.getByTestId('both')).toHaveStyle({ whiteSpace: 'nowrap' });
    expect(screen.getByTestId('inline')).toHaveStyle({ whiteSpace: 'nowrap' });
  });
});

describe('Button shape props (web)', () => {
  it('never reach the element', () => {
    const consoleError = vi.spyOn(console, 'error');
    render(
      <Button tapSize={44} dense noWrap dataTestId="all">
        +
      </Button>,
    );
    const element = screen.getByTestId('all');
    for (const name of ['tapsize', 'dense', 'nowrap']) expect(element, name).not.toHaveAttribute(name);
    expect(consoleError).not.toHaveBeenCalled();
    consoleError.mockRestore();
  });
});
