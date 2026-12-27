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
  const Label = () => 'Mesa';

  it('puts the label in a span that ends in an ellipsis, and never cuts its height', () => {
    render(<Button noWrap icon={icon}>Atendido</Button>);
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
    expect(screen.getByRole('button').querySelectorAll('[aria-hidden]')).toHaveLength(0);
  });

  /** The empty items beside the label: what an over-long one gains of the padding. */
  const roomsOf = (id: string) => Array.from(screen.getByTestId(id).children).filter((part): part is HTMLElement => part instanceof HTMLElement && part.style.order !== '');

  it('gives an over-long label the side padding before the ellipsis, and a fitting one nothing', () => {
    render(<Button variant="outline" size="sm" noWrap icon={icon} dataTestId="room">Entregar</Button>);
    expect(getComputedStyle(screen.getByTestId('room')).getPropertyValue('--button-label-room')).toBe('0.59375rem');
    const rooms = roomsOf('room');
    expect(rooms.map((room) => room.style.order)).toEqual(['-1', '1']);
    for (const room of rooms) {
      expect(room.style.width).toBe('max(0px, var(--button-label-room, -1 * 1px) + 1px)');
      // Taken back by the margin, so the natural width and a fitting label do not move.
      expect(room.style.marginInlineEnd).toBe(`calc(-1 * ${room.style.width})`);
      expect(room).toHaveStyle({ minWidth: '0', flexShrink: '1000000' });
      expect(room).toHaveAttribute('aria-hidden', 'true');
    }
  });

  it('leaves the same few px at the edge of a button with no line of its own', () => {
    render(<Button variant="solid" noWrap dataTestId="solid">Entregar</Button>);
    expect(roomsOf('solid')[0]?.style.width).toBe('max(0px, var(--button-label-room, -1 * 0px) + 0px)');
  });

  it('gives the start\'s room a line of its own for the baseline, a spinner\'s height before one, and the text no character', () => {
    render(
      <>
        <Button noWrap dataTestId="words">Entregar</Button>
        <Button noWrap dataTestId="spinning" progress={{ fraction: null, label: 'Enviando' }} />
      </>,
    );
    expect(roomsOf('words')[0]?.firstElementChild).toHaveStyle({ display: 'inline-block' });
    expect(screen.getByTestId('words').textContent).toBe('Entregar');
    expect(roomsOf('spinning')[0]).toHaveStyle({ height: '1rem' });
    expect(roomsOf('spinning')[0]?.childElementCount).toBe(0);
  });

  it('draws room only for a label that is all text, and any other as given, loading or not', () => {
    const roomsFor = (children: React.ReactNode, props: Partial<React.ComponentProps<typeof Button>> = {}) => {
      const { unmount } = render(<Button noWrap dataTestId="drawn" {...props}>{children}</Button>);
      const orders = roomsOf('drawn').map((room) => room.style.order);
      unmount();
      return orders;
    };
    for (const loading of [false, true]) {
      for (const given of [<b>Mesa</b>, <><b>Mesa</b> 12</>, <>Mesa <b>12</b></>, <><Label /> 12</>, ' ', undefined]) expect(roomsFor(given, { loading, icon })).toEqual([]);
      expect(roomsFor(<>Mesa {12}</>, { loading }), 'text in a fragment').toEqual(['-1', '1']);
    }
  });

  it.each([
    ['text first', <>Mesa <b>12</b></>, 'Mesa <b>12</b>'],
    ['an element first', <><b>Mesa</b> 12</>, '<b>Mesa</b> 12'],
    ['a component that returns text', <><Label /> 12</>, 'Mesa 12'],
    ['an element alone', <b>Mesa</b>, '<b>Mesa</b>'],
  ])('draws a label with an element in it with no span and no clip: %s', (_, label, html) => {
    const { rerender } = render(<Button noWrap dataTestId="given">{label}</Button>);
    expect(screen.getByTestId('given').innerHTML).toMatch(new RegExp(`^${html}(<span class="MuiTouchRipple|$)`));
    rerender(<Button noWrap loading dataTestId="given">{label}</Button>);
    expect(screen.getByTestId('given-busy-label')).toHaveAttribute('style', 'opacity: 0;');
  });

  it('keeps a start-aligned label at the start: only the end has room to give', () => {
    render(<Button noWrap labelAlign="start" dataTestId="start">Entregar</Button>);
    expect(roomsOf('start').map((room) => room.style.order)).toEqual(['1']);
  });

  it('says the padding the label may use wherever the padding is said, and none where there is none', () => {
    const theme = createTheme();
    const padding = (shape: Parameters<typeof buttonShape>[1]) => (buttonShape('sm', shape)(theme) as Record<string, unknown>)['--button-label-room'];
    expect(padding({ noWrap: true })).toBe('0.59375rem');
    expect(padding({ noWrap: true, dense: true })).toBe('0.34375rem');
    expect(padding({ dense: true })).toBeUndefined();
    for (const none of [{ inline: true }, { iconOnly: true }, { tapSize: 44 }]) expect(padding({ noWrap: true, ...none })).toBeUndefined();
  });

  it.each(['left', 'right'] as const)('keeps the icon at its size on the %s', (iconPosition) => {
    render(<Button noWrap icon={icon} iconPosition={iconPosition}>Atendido</Button>);
    const slot = screen.getByTestId('glyph').closest('.MuiButton-startIcon, .MuiButton-endIcon');
    expect(slot).toHaveStyle({ flexShrink: '0' });
  });

  it('reads text, numbers and fragments as one label', () => {
    render(<Button noWrap><>Mesa {12}</></Button>);
    expect(screen.getByText('Mesa 12')).toHaveStyle(cut);
  });

  it('cuts the label of a loading button too, so the button keeps its width', () => {
    render(<Button noWrap loading dataTestId="busy">Atendido</Button>);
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
