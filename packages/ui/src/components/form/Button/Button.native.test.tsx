import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import { BUTTON_SIZES } from './Button.metrics';
import { Icon } from '../../../icons/Icon.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { disabledInk } from '../../../tokens/disabled-ink';
import { createUiTheme } from '../../../tokens/theme';
import { DEFAULT_FIELD_HEIGHT, fieldHeightPx } from '../../../tokens/field-height.core';

const theme = createUiTheme();

/** The label text node inside the button with this test id. */
const labelOf = (testId: string): HTMLElement =>
  screen.getByTestId(testId).querySelector('div, span') as HTMLElement;

describe('Button (native)', () => {
  it('renders a button role with its label under the default test id', () => {
    render(<Button>Salvar</Button>);
    const button = screen.getByRole('button');
    expect(button).toHaveAttribute('data-testid', 'button');
    expect(button).toHaveTextContent('Salvar');
  });

  it('fires onClick and onPress, both spelled', () => {
    const onClick = vi.fn();
    const onPress = vi.fn();
    render(
      <Button dataTestId="go" onClick={onClick} onPress={onPress}>
        Ir
      </Button>,
    );
    fireEvent.click(screen.getByTestId('go'));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire while disabled or loading', () => {
    const onClick = vi.fn();
    render(
      <>
        <Button dataTestId="off" disabled onClick={onClick}>
          x
        </Button>
        <Button dataTestId="busy" loading onClick={onClick}>
          x
        </Button>
      </>,
    );
    fireEvent.click(screen.getByTestId('off'));
    fireEvent.click(screen.getByTestId('busy'));
    expect(onClick).not.toHaveBeenCalled();
    expect(screen.getByTestId('off')).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByTestId('busy')).toHaveAttribute('aria-busy', 'true');
  });

  // FUT-3646: the spinner used to REPLACE the label, so a loading button had
  // no accessible name. The label stays, unseen, and names the button.
  it('keeps its name under the spinner while loading', () => {
    render(
      <Button dataTestId="save" loading>
        Salvar
      </Button>
    );
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveAttribute('aria-busy', 'true');
    // Laid out (the width holds) but unseen: the view around the text is transparent.
    expect(screen.getByTestId('save-busy-label')).toHaveStyle({ opacity: '0' });
    expect(screen.getByTestId('save-busy-label')).toHaveTextContent('Salvar');
    expect(screen.getByTestId('save-loading')).toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });

  it('names the busy spinner with the caller loadingLabel, else with its own text', () => {
    const { rerender } = render(<Button dataTestId="save" loading loadingLabel="Carregando">Salvar</Button>);
    expect(screen.getByTestId('save-loading')).toHaveAttribute('aria-label', 'Carregando');
    rerender(<Button dataTestId="save" loading>Salvar</Button>);
    expect(screen.getByTestId('save-loading')).toHaveAttribute('aria-label', 'Salvar');
    // The words alone do not say it waits: the button's own state does.
    expect(screen.getByTestId('save')).toHaveAttribute('aria-busy', 'true');
    expect(screen.getByTestId('save')).toHaveAttribute('aria-disabled', 'true');
  });

  it('names the busy spinner of an icon alone "loading", having no text to take', () => {
    render(<Button dataTestId="save" loading aria-label="Salvar" icon={<span />} />);
    expect(screen.getByTestId('save-loading')).toHaveAttribute('aria-label', 'loading');
    expect(screen.getByRole('button', { name: 'Salvar' })).toHaveAttribute('aria-busy', 'true');
  });

  it('names itself from a label built of text and numbers while loading', () => {
    const count = 3;
    render(
      <Button dataTestId="pay" loading>
        Pagar {count}
      </Button>,
    );
    expect(screen.getByRole('button', { name: 'Pagar 3' })).toHaveAttribute('aria-label', 'Pagar 3');
  });

  it('keeps its icon, unseen, while loading, and lets an aria-label name it', () => {
    render(
      <Button dataTestId="add" icon={<Icon name="Add" />} aria-label="Adicionando" loading>
        Novo
      </Button>,
    );
    expect(screen.getByTestId('add-icon')).toHaveStyle({ opacity: '0' });
    expect(screen.getByRole('button', { name: 'Adicionando' })).toHaveAttribute('aria-busy', 'true');
  });

  it('wraps the icon under a derived test id, on the side asked for', () => {
    const { rerender } = render(
      <Button dataTestId="add" icon={<Icon name="Add" />}>
        Novo
      </Button>,
    );
    const icon = screen.getByTestId('add-icon');
    expect(icon.nextElementSibling).toHaveTextContent('Novo');
    rerender(
      <Button dataTestId="add" icon={<Icon name="Add" />} iconPosition="right">
        Novo
      </Button>,
    );
    expect(screen.getByText('Novo').nextElementSibling).toBe(screen.getByTestId('add-icon'));
  });

  it('hugs its label by default and spans its container with fullWidth (FUT-7131)', () => {
    render(
      <>
        <Button dataTestId="hug">Depois</Button>
        <Button dataTestId="wide" fullWidth>
          Trocar para esta loja
        </Button>
      </>,
    );
    expect(getComputedStyle(screen.getByTestId('hug')).alignSelf).toBe('flex-start');
    expect(getComputedStyle(screen.getByTestId('wide')).alignSelf).toBe('stretch');
    expect(screen.getByTestId('wide')).not.toHaveAttribute('fullWidth');
  });

  it('is a field-height square when it carries only an icon', () => {
    render(<Button dataTestId="close" icon={<Icon name="Close" />} />);
    const style = screen.getByTestId('close').style;
    // 2.5 × the 16dp default font size, on both sides (FUT-2555).
    expect(style.minWidth).toBe('40px');
    expect(style.minHeight).toBe('40px');
    expect(style.padding).toBe('0px');
  });

  it.each(['xs', 'sm', 'md', 'lg', 'xl'] as const)('size %s stands, pads and types like the web', (size) => {
    render(
      <Button dataTestId={size} size={size}>
        x
      </Button>,
    );
    const metrics = BUTTON_SIZES[size];
    const style = screen.getByTestId(size).style;
    // The theme's field height for the size, the label centred in it.
    expect(style.minHeight).toBe(`${fieldHeightPx(DEFAULT_FIELD_HEIGHT, size)}px`);
    expect(style.paddingTop).toBe('0px');
    expect(style.paddingLeft).toBe(`${metrics.paddingHorizontal}px`);
    expect(labelOf(size).style.fontSize).toBe(`${metrics.fontSize}px`);
  });

  it('paints the variants from the same palette arithmetic as the web', () => {
    render(
      <>
        <Button dataTestId="solid">x</Button>
        <Button dataTestId="outline" variant="outline">x</Button>
        <Button dataTestId="ghost" variant="ghost">x</Button>
        <Button dataTestId="danger" color="danger">x</Button>
        <Button dataTestId="neutral" color="neutral">x</Button>
      </>,
    );
    // FUT-8028: a brand is painted as typed; white on #6366F1 is 4.47:1, so its label is dark.
    expect(screen.getByTestId('solid')).toHaveStyle({ backgroundColor: '#6366F1' });
    expect(labelOf('solid')).toHaveStyle({ color: theme.palette.primary.contrastText });
    expect(theme.palette.primary.contrastText).toBe('#000');
    // react-native-web writes the longhands.
    expect(screen.getByTestId('outline')).toHaveStyle({ borderTopColor: 'rgb(99, 102, 241)', borderTopWidth: '1px' });
    // quietInk: darken(main, 0.3) -> rgb(69, 71, 168)
    expect(labelOf('ghost')).toHaveStyle({ color: 'rgb(69, 71, 168)' });
    expect(screen.getByTestId('danger')).toHaveStyle({ backgroundColor: theme.palette.danger.main });
    expect(screen.getByTestId('neutral')).toHaveStyle({ backgroundColor: theme.palette.grey[700] });
  });

  it('writes a neutral outline in the theme\'s text ink, as the web does', () => {
    render(
      <Button dataTestId="neutral-outline" variant="outline" color="neutral">
        x
      </Button>,
    );
    expect(labelOf('neutral-outline')).toHaveStyle({ color: theme.palette.text.primary });
  });

  it('rounds to one spacing unit and types at weight 500', () => {
    render(<Button dataTestId="r">x</Button>);
    expect(screen.getByTestId('r')).toHaveStyle({ borderTopLeftRadius: '8px', borderBottomRightRadius: '8px' });
    expect(labelOf('r').style.fontWeight).toBe('500');
  });

  it('greys out when disabled', () => {
    render(
      <Button dataTestId="d" disabled>
        x
      </Button>,
    );
    expect(screen.getByTestId('d')).toHaveStyle({ backgroundColor: theme.palette.action.disabledBackground });
    expect(labelOf('d')).toHaveStyle({ color: disabledInk(theme, { filled: true }) });
  });

  it('reads the provider theme', () => {
    render(
      <UiProvider theme={{ palette: { primary: '#00897b' } }}>
        <Button dataTestId="t">x</Button>
      </UiProvider>,
    );
    // FUT-8028: white on #00897b is under 4.5:1, so the label turns dark and the fill stays as typed.
    expect(screen.getByTestId('t')).toHaveStyle({ backgroundColor: '#00897b' });
  });

  it('renders a pulse ring only while pulsing and enabled', async () => {
    const { rerender } = render(<Button pulse>x</Button>);
    expect(screen.getByTestId('button-pulse')).toHaveAttribute('aria-hidden', 'true');
    expect(screen.getByTestId('button-pulse')).toHaveStyle({ backgroundColor: theme.palette.primary.main });
    rerender(<Button>x</Button>);
    await waitFor(() => expect(screen.queryByTestId('button-pulse')).not.toBeInTheDocument());
    rerender(
      <Button pulse disabled>
        x
      </Button>,
    );
    await waitFor(() => expect(screen.queryByTestId('button-pulse')).not.toBeInTheDocument());
  });

  it('keepFocus does nothing on native: the press still fires and the prop stays off the element', () => {
    const onClick = vi.fn();
    render(
      <Button dataTestId="keeps" keepFocus onClick={onClick}>
        Pesar
      </Button>,
    );
    const button = screen.getByTestId('keeps');
    expect(button).not.toHaveAttribute('keepFocus');
    expect(button).not.toHaveAttribute('keepfocus');
    fireEvent.click(button);
    expect(onClick).toHaveBeenCalledTimes(1);
  });
  it('underline: the label is underlined in the plain label type, greys when disabled, and stays off the element', () => {
    render(
      <>
        <Button variant="text" dataTestId="plain">
          Desfazer
        </Button>
        <Button variant="text" underline dataTestId="under">
          Desfazer
        </Button>
        <Button variant="text" disabled dataTestId="plain-off">
          Desfazer
        </Button>
        <Button variant="text" underline disabled dataTestId="under-off">
          Desfazer
        </Button>
      </>,
    );
    const type = (testId: string) => {
      const { fontWeight, letterSpacing, lineHeight, fontSize, color } = labelOf(testId).style;
      return { fontWeight, letterSpacing, lineHeight, fontSize, color };
    };
    // react-native-web writes `textDecorationLine` as the `text-decoration` shorthand.
    expect(labelOf('under').style.textDecoration).toBe('underline');
    expect(labelOf('plain').style.textDecoration).toBe('');
    expect(type('under')).toEqual(type('plain'));
    expect(labelOf('under-off').style.textDecoration).toBe('underline');
    expect(type('under-off')).toEqual(type('plain-off'));
    expect(type('under-off').color).not.toBe(type('under').color);
    expect(screen.getByTestId('under')).not.toHaveAttribute('underline');
  });

  it('inline: its own 40px line, as wide as its label, and the prop stays off the element', () => {
    render(
      <Button variant="text" size="sm" inline underline dataTestId="copy">
        Copiar endereço
      </Button>,
    );
    const copy = screen.getByTestId('copy');
    expect(copy).toHaveStyle({ minHeight: `${Math.max(fieldHeightPx(DEFAULT_FIELD_HEIGHT, 'sm'), 40)}px`, alignSelf: 'flex-start', minWidth: '0px' });
    expect(copy).not.toHaveAttribute('inline');
    expect(labelOf('copy').style.textDecoration).toBe('underline');
  });

  it('inline with a minTapWidth keeps a short label that wide; any other button ignores it', () => {
    render(
      <>
        <Button variant="text" size="sm" inline minTapWidth={40} dataTestId="wide">
          Sul
        </Button>
        <Button variant="text" size="sm" inline minTapHeight="px(40)" minTapWidth="px(44)" dataTestId="exact">
          Sul
        </Button>
        <Button variant="text" size="sm" minTapWidth={80} dataTestId="not-inline">
          Sul
        </Button>
      </>,
    );
    expect(screen.getByTestId('wide')).toHaveStyle({ minWidth: '40px', alignSelf: 'flex-start' });
    expect(screen.getByTestId('exact')).toHaveStyle({ minWidth: '44px', minHeight: '40px' });
    expect(screen.getByTestId('not-inline')).toHaveStyle({ minWidth: '64px' });
    expect(screen.getByTestId('wide')).not.toHaveAttribute('mintapwidth');
  });

  it('inline with a taller minTapHeight keeps the caller floor; a shorter one keeps the 40px line', () => {
    render(
      <>
        <Button variant="text" size="sm" inline minTapHeight={48} dataTestId="tall">
          Copiar endereço
        </Button>
        <Button variant="text" size="sm" inline minTapHeight={24} dataTestId="short">
          Copiar endereço
        </Button>
      </>,
    );
    expect(screen.getByTestId('tall')).toHaveStyle({ minHeight: `${Math.max(fieldHeightPx(DEFAULT_FIELD_HEIGHT, 'sm'), 48)}px` });
    expect(screen.getByTestId('short')).toHaveStyle({ minHeight: `${Math.max(fieldHeightPx(DEFAULT_FIELD_HEIGHT, 'sm'), 40)}px` });
  });

  it('underline while loading: the spinner stands over the transparent label', () => {
    render(
      <Button variant="text" underline loading dataTestId="busy">
        Desfazer
      </Button>,
    );
    expect(screen.getByTestId('busy-loading')).toBeInTheDocument();
    expect(screen.getByTestId('busy-busy-label')).toHaveStyle({ opacity: '0' });
    expect(screen.getByTestId('busy-busy-label')).toHaveTextContent('Desfazer');
  });
});
