/**
 * A TOP-LEVEL `maxLength` reaches the field the text is typed into (FUT-7302).
 *
 * `Input` puts every attribute it does not recognise on the text field's root
 * `<div>`, where a length limit does nothing: the browser let every letter in,
 * and a caller that cut the text itself lost the last one and the caret.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from '../Input';
import type { InputVariant } from '../Input.types';
import { Input as OutlinedInput } from '../outlined';
import type { OutlinedInputVariant } from '../outlined';

const rootOf = (input: HTMLElement) => input.closest('.MuiFormControl-root') as HTMLElement;

const VARIANTS: InputVariant[] = ['outlined', 'filled', 'underline', 'glass', 'gradient'];
const OUTLINED_VARIANTS: OutlinedInputVariant[] = ['outlined', 'glass', 'gradient'];

/** Not in the contract, but the text field takes it and callers reach it by spreading. */
const MULTILINE = { multiline: true, rows: 3 };

/** The limit is on the field itself and nowhere above it. */
function expectLimit(tag: 'INPUT' | 'TEXTAREA', limit: string): void {
  const field = screen.getByTestId('campo');
  expect(field.tagName).toBe(tag);
  expect(field).toHaveAttribute('maxlength', limit);
  expect(rootOf(field)).not.toHaveAttribute('maxlength');
}

describe('Input: a top-level maxLength lands on the field', () => {
  it.each(VARIANTS)('%s: on the input, not the root', (variant) => {
    render(<Input data-testid="campo" variant={variant} maxLength={6} />);
    expectLimit('INPUT', '6');
  });

  it.each(VARIANTS)('%s, multiline: on the textarea, not the root', (variant) => {
    render(<Input data-testid="campo" variant={variant} maxLength={6} {...MULTILINE} />);
    expectLimit('TEXTAREA', '6');
  });
});

describe('outlined Input: a top-level maxLength lands on the field', () => {
  it.each(OUTLINED_VARIANTS)('%s: on the input, not the root', (variant) => {
    render(<OutlinedInput data-testid="campo" variant={variant} maxLength={6} />);
    expectLimit('INPUT', '6');
  });

  it.each(OUTLINED_VARIANTS)('%s, multiline: on the textarea, not the root', (variant) => {
    render(<OutlinedInput data-testid="campo" variant={variant} maxLength={6} {...MULTILINE} />);
    expectLimit('TEXTAREA', '6');
  });
});

describe('Input: maxLength beside inputProps', () => {
  it("lets a caller's inputProps.maxLength win over the top-level one", () => {
    render(<Input data-testid="campo" maxLength={6} inputProps={{ maxLength: 3 }} />);
    expectLimit('INPUT', '3');
  });

  it('sets no limit when none is given', () => {
    render(<Input data-testid="campo" />);
    expect(screen.getByTestId('campo')).not.toHaveAttribute('maxlength');
  });
});
