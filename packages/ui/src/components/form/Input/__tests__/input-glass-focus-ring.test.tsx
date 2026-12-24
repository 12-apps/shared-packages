/**
 * THE WEB GLASS FOCUS RING (FUT-8116, round-1 F13).
 *
 * The glass root drew its own border and a `boxShadow` ring on focus, straight
 * through the floated label, and in primary even on an error field. Its edge is
 * now MUI's notched outline (the `fieldset`, which leaves the label a gap): the
 * root keeps a transparent 1px border for its size and no shadow, and the ring
 * is a `drop-shadow` on the fieldset in the field's own tone.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from '../Input';

const theme = createTheme();
/** The ring: a soft halo, its radius the theme's rem of 2px, in the tone at alpha 0.1. */
const ringOf = (ink: string): RegExp => {
  const hex = ink.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((at) => Number.parseInt(hex.slice(at, at + 2), 16));
  return new RegExp(String.raw`^drop-shadow\(0 0 [\d.]+rem rgba\(${r}, ${g}, ${b}, 0\.1\)\)$`);
};

function renderFocused(props: { error?: boolean; tone?: 'warning' }): { root: HTMLElement; outline: HTMLElement } {
  render(
    <ThemeProvider theme={theme}>
      <Input data-testid="g" variant="glass" label="CEP" {...props} />
    </ThemeProvider>,
  );
  const input = screen.getByTestId('g');
  fireEvent.focusIn(input);
  const root = input.closest('.MuiInputBase-root') as HTMLElement;
  return { root, outline: root.querySelector('fieldset') as HTMLElement };
}

describe('web glass Input: the focus ring follows the tone and leaves the label notch clear', () => {
  it.each([
    ['no tone', {}, theme.palette.primary.main],
    ['error', { error: true }, theme.palette.error.main],
    ['warning', { tone: 'warning' as const }, theme.palette.warning.main],
  ] as const)('%s: ring in the tone on the notched outline', async (_name, props, ink) => {
    const { root, outline } = renderFocused(props);
    await waitFor(() => expect(root).toHaveClass('Mui-focused'));
    expect(getComputedStyle(outline).filter).toMatch(ringOf(ink));
  });

  it('draws nothing of its own across the label: a transparent root border and no shadow', async () => {
    const { root } = renderFocused({ error: true });
    await waitFor(() => expect(root).toHaveClass('Mui-focused'));
    const style = getComputedStyle(root);
    expect(style.borderTopColor).toBe('rgba(0, 0, 0, 0)');
    expect(style.boxShadow).toBe('');
    expect(style.borderTopWidth).toBe('1px');
  });
});
