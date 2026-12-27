/**
 * THE BROWSER'S OWN × FOLLOWS THE THEME (FUT-9251).
 *
 * A `type="search"` field gets a clear × the browser draws itself. With no
 * `color-scheme` Chromium draws its light-scheme glyph, a dark blue that reads
 * 3.7:1 at most on the dark field. The field declares the theme's mode on its
 * input, so a dark theme gets the light glyph (18.7:1 in the Submit story) and
 * a light theme keeps the dark one even on a page that declares dark.
 */
import { ThemeProvider, createTheme } from '@mui/material/styles';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from '../Input';
import { Input as OutlinedInput } from '../outlined';

/** The CSS the field's emotion classes generated, as one string. */
const cssOf = (): string =>
  Array.from(document.querySelectorAll('style'))
    .map((el) => el.textContent ?? '')
    .join('\n');

/** The `color-scheme` the field's own class gives its input element, or null. */
function inputSchemeOf(input: HTMLElement): string | null {
  const root = input.closest('.MuiFormControl-root') as HTMLElement;
  const css = cssOf();
  for (const name of Array.from(root.classList).filter((c) => c.startsWith('css-'))) {
    const rule = new RegExp(`\\.${name} \\.MuiInputBase-input\\{[^}]*color-scheme:(\\w+)`).exec(css);
    if (rule) return rule[1] ?? null;
  }
  return null;
}

describe.each([
  ['generic', Input],
  ['outlined', OutlinedInput],
] as const)('Input browser controls (%s entry)', (_name, Field) => {
  it.each(['dark', 'light'] as const)('declares color-scheme %s on the input under a %s theme', (mode) => {
    render(
      <ThemeProvider theme={createTheme({ palette: { mode } })}>
        <Field data-testid="f" type="search" label="Buscar unidade" defaultValue="Centro" />
      </ThemeProvider>,
    );
    const input = screen.getByTestId('f');
    expect(input).toHaveAttribute('type', 'search');
    expect(inputSchemeOf(input)).toBe(mode);
  });
});
