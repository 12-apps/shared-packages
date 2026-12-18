/**
 * THE WARNING TONE (FUT-7404).
 *
 * `tone="warning"` paints the outline, the label and the helper text in the
 * theme's warning colour and is NOT announced as invalid. `error` is unchanged
 * and wins when both are set.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from '../Input';
import { Input as OutlinedInput } from '../outlined';

const rootOf = (input: HTMLElement) => input.closest('.MuiFormControl-root') as HTMLElement;

/** The CSS the field's emotion class generated, as one string. */
const cssOf = (): string =>
  Array.from(document.querySelectorAll('style'))
    .map((el) => el.textContent ?? '')
    .join('\n');

const WARNING = '#ed6c02';

const withTheme = (ui: React.ReactElement) => (
  <ThemeProvider theme={createTheme({ palette: { warning: { main: WARNING } } })}>{ui}</ThemeProvider>
);

describe.each([
  ['generic', Input],
  ['outlined', OutlinedInput],
] as const)('Input tone (%s entry)', (_name, Field) => {
  it('draws the border, label and helper text in the warning colour', () => {
    render(withTheme(<Field data-testid="f" label="CEP" tone="warning" helperText="In doubt" />));
    const css = cssOf();
    expect(css).toContain(`border-color:${WARNING}`);
    expect(css).toMatch(/\.MuiInputLabel-root[^{]*\{[^}]*color:#ed6c02/);
    expect(css).toMatch(/\.MuiFormHelperText-root[^{]*\{[^}]*color:#ed6c02/);
    expect(screen.getByText('In doubt')).toBeInTheDocument();
  });

  it('is not announced as invalid and adds no error class', () => {
    render(<Field data-testid="f" label="CEP" tone="warning" helperText="In doubt" />);
    const input = screen.getByTestId('f');
    expect(input).not.toHaveAttribute('aria-invalid', 'true');
    expect(rootOf(input).querySelectorAll('.Mui-error')).toHaveLength(0);
  });

  it('lets error win when both are set', () => {
    render(<Field data-testid="f" label="CEP" tone="warning" error helperText="Bad" />);
    const input = screen.getByTestId('f');
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(rootOf(input).querySelectorAll('.Mui-error').length).toBeGreaterThan(0);
  });

  it('does not put tone on the DOM', () => {
    render(<Field data-testid="f" tone="warning" />);
    expect(rootOf(screen.getByTestId('f')).outerHTML).not.toMatch(/tone=|warning=/);
  });
});

describe('Input without a tone', () => {
  it('emits no warning rule', () => {
    render(withTheme(<Input data-testid="f" label="CEP" helperText="ok" />));
    // Earlier renders leave their rules in the document: read only this field's.
    const cls = rootOf(screen.getByTestId('f')).className.split(' ').find((c) => c.startsWith('css-')) ?? '';
    const own = cssOf()
      .split('\n')
      .filter((line) => line.includes(`.${cls}`));
    expect(own.length).toBeGreaterThan(0);
    expect(own.join('\n')).not.toContain(WARNING);
  });
});
