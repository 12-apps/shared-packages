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

describe('Button noWrap label giving way (web)', () => {
  /** What lets a label shrink and end in an ellipsis. */
  const cut = { minWidth: '0', textOverflow: 'ellipsis' };
  const icon = <svg data-testid="glyph" />;

  it('puts the label in a span that ends in an ellipsis, and never cuts its height', () => {
    render(
      <Button noWrap icon={icon}>
        Atendido
      </Button>,
    );
    const label = screen.getByText('Atendido');
    expect(label.tagName).toBe('SPAN');
    expect(label).toHaveStyle(cut);
    expect(label.style.overflowX).toBe('clip');
    expect(label.style.overflowY).toBe('visible');
    // Room for the ink an "f" draws past its advance, given back by the margin.
    expect(label).toHaveStyle({ paddingInline: '0.25em', marginInline: '-0.25em' });
    expect(screen.getByRole('button', { name: 'Atendido' })).toContainElement(label);
  });

  it('leaves a button without it with the same DOM: the text is the button\'s own', () => {
    render(<Button>Atendido</Button>);
    expect(screen.getByText('Atendido')).toBe(screen.getByRole('button'));
  });

  it.each(['left', 'right'] as const)('keeps the icon at its size on the %s', (iconPosition) => {
    render(
      <Button noWrap icon={icon} iconPosition={iconPosition}>
        Atendido
      </Button>,
    );
    const slot = screen.getByTestId('glyph').closest('.MuiButton-startIcon, .MuiButton-endIcon');
    expect(slot).toHaveStyle({ flexShrink: '0' });
  });

  it('reads text, numbers and fragments as one label', () => {
    render(
      <Button noWrap>
        <>Mesa {12}</>
      </Button>,
    );
    expect(screen.getByText('Mesa 12')).toHaveStyle(cut);
  });

  it('draws an element child as given, and adds no span for the space beside it', () => {
    render(
      <Button noWrap dataTestId="mixed">
        <b>Mesa</b> <i>12</i>
      </Button>,
    );
    const parts = Array.from(screen.getByTestId('mixed').children, (part) => part.tagName);
    expect(parts.slice(0, 2)).toEqual(['B', 'I']);
    expect(screen.getByText('Mesa')).not.toHaveStyle({ textOverflow: 'ellipsis' });
  });

  it('cuts the label of a loading button too, so the button keeps its width', () => {
    render(
      <Button noWrap loading dataTestId="busy">
        Atendido
      </Button>,
    );
    expect(screen.getByTestId('busy-busy-label')).toHaveStyle({ ...cut, opacity: '0' });
  });

  it('cuts the progress label and keeps its spinner', () => {
    render(<Button noWrap dataTestId="sending" progress={{ fraction: null, label: 'Enviando foto' }} />);
    expect(screen.getByText('Enviando foto')).toHaveStyle(cut);
    expect(screen.getByTestId('sending-progress-label')).toHaveStyle({ minWidth: '0' });
    expect(screen.getByTestId('sending-progress-spinner')).toHaveStyle({ flexShrink: '0' });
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
