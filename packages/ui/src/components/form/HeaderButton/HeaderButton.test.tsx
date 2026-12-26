import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { HeaderButton } from './HeaderButton';
import { HEADER_CONTROL, HEADER_CONTROL_XXS_MAX_WIDTH } from './HeaderButton.metrics';
import { BUTTON_LINE_HEIGHT } from '../Button/Button.metrics';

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

  it('is the header-control size: one 16px line (28px) and 8px above and below, 44', () => {
    render(<HeaderButton text="Voltar" icon={icon} />);

    expect(screen.getByRole('button')).toHaveStyle({ paddingTop: '8px', paddingBottom: '8px', fontSize: '1rem' });
    expect(HEADER_CONTROL.size).toBe(8 + 16 * BUTTON_LINE_HEIGHT + 8);
  });

  it('keeps its 44 on the narrowest phones, where the token says 40 (a known divergence, FUT-8746)', () => {
    render(<HeaderButton text="Voltar" icon={icon} />);

    // No rule of its own below HEADER_CONTROL_XXS_MAX_WIDTH: the padding, and so the 44, stay.
    const css = [...document.querySelectorAll('style')].map((tag) => tag.textContent ?? '').join('\n');
    expect(css).not.toContain(`max-width:${HEADER_CONTROL_XXS_MAX_WIDTH}`);
    expect(screen.getByRole('button')).toHaveStyle({ paddingTop: '8px', paddingBottom: '8px' });
  });
});
