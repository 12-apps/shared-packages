import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { HeaderButton } from './HeaderButton';
import { HEADER_CONTROL, HEADER_CONTROL_XXS_MAX_WIDTH } from './HeaderButton.metrics';
import { BUTTON_LINE_HEIGHT } from '../Button/Button.metrics';
import { Text } from '../../typography/Text/Text';

const icon = <span data-testid="glyph">g</span>;

describe('HeaderButton', () => {
  it('is named by its text and draws the icon and the label', () => {
    render(<HeaderButton text="Voltar" icon={icon} dataTestId="back" />);

    const button = screen.getByRole('button', { name: 'Voltar' });
    expect(button).toBe(screen.getByTestId('back'));
    expect(screen.getByTestId('glyph')).toBeInTheDocument();
    expect(screen.getByText('Voltar')).toBeInTheDocument();
  });

  it('presses, and does not when disabled', () => {
    const onClick = vi.fn();
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} onClick={onClick} />);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);

    rerender(<HeaderButton text="Voltar" icon={icon} onClick={onClick} disabled />);
    expect(screen.getByRole('button')).toBeDisabled();
  });

  it('defaults to a contained primary button and takes another', () => {
    const { rerender } = render(<HeaderButton text="Voltar" icon={icon} />);
    expect(screen.getByRole('button')).toHaveClass('MuiButton-contained', 'MuiButton-colorPrimary');

    rerender(<HeaderButton text="Voltar" icon={icon} variant="text" color="inherit" />);
    expect(screen.getByRole('button')).toHaveClass('MuiButton-text', 'MuiButton-colorInherit');
  });

  it('with its label (md and up) is the header-control size: one 16px line (28px) and 8px above and below, 44', () => {
    render(<HeaderButton text="Voltar" icon={icon} />);

    expect(screen.getByRole('button')).toHaveStyle({ paddingTop: '8px', paddingBottom: '8px', fontSize: '1rem' });
    expect(HEADER_CONTROL.size).toBe(8 + 16 * BUTTON_LINE_HEIGHT + 8);
  });

  it('below md shows only its icon, so from 375 to 899 px it stays 8 + icon + 8 (40) where the token says 44 (a known divergence, FUT-8746)', () => {
    render(<HeaderButton text="Voltar" icon={icon} />);

    // The label is hidden below the collapse breakpoint (md, 900px), so the height is the padding plus the icon slot.
    const css = [...document.querySelectorAll('style')].map((tag) => tag.textContent ?? '').join('\n');
    const label = [...screen.getByText('Voltar').classList].map((name) => `.${name}`);
    expect(label.some((cls) => css.includes(`${cls}{display:none;}`))).toBe(true);
    expect(label.some((cls) => css.includes(`@media (min-width:900px){${cls}{display:inline;}}`))).toBe(true);
    expect(screen.getByRole('button')).toHaveStyle({ paddingTop: '8px', paddingBottom: '8px' });
    // No rule of its own at the xxs rung (HEADER_CONTROL_XXS_MAX_WIDTH): the same padding on every width.
    expect(css).not.toContain(`max-width:${HEADER_CONTROL_XXS_MAX_WIDTH}`);
  });
});

/** A glyph written as a word: `ink="onFill"` is calculated on what the button paints (FUT-8230). */
describe('HeaderButton: a word for a glyph', () => {
  const theme = createTheme({ palette: { primary: { main: '#1c2b4a', contrastText: '#ffffff' } } });
  const plus = <Text color="primary" ink="onFill" dataTestId="plus">+</Text>;
  const inkIn = (props: Partial<React.ComponentProps<typeof HeaderButton>>): string => {
    const view = render(<ThemeProvider theme={theme}><HeaderButton text="Nova mesa" icon={plus} {...props} /></ThemeProvider>);
    const { color } = getComputedStyle(screen.getByTestId('plus'));
    view.unmount();
    return color;
  };

  it('keeps the ink the brand typed for its fill on a contained button, and reads on the page elsewhere', () => {
    expect(inkIn({})).toBe('rgb(255, 255, 255)');
    expect(inkIn({ icon: undefined, endIcon: plus })).toBe('rgb(255, 255, 255)');
    for (const props of [{ variant: 'outlined' }, { variant: 'text' }, { color: 'inherit' }, { disabled: true }] as const) expect(inkIn(props), JSON.stringify(props)).not.toBe('rgb(255, 255, 255)');
  });
});
