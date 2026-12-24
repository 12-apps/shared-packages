/**
 * A TOP-LEVEL `pattern` and `autoCapitalize` reach the `<input>` (FUT-1440).
 *
 * Both are declared by `InputProps`, so the natural spelling is the top level,
 * and both used to fall through to the text field's root `<div>`: `pattern`
 * validated nothing (`checkValidity()` passed any text) and `autoCapitalize`
 * left a phone keyboard capitalising e-mails and codes.
 */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from '../Input';
import { Input as OutlinedInput } from '../outlined';

const rootOf = (input: HTMLElement) => input.closest('.MuiFormControl-root') as HTMLElement;

describe.each([
  ['Input', Input],
  ['outlined Input', OutlinedInput],
])('%s: top-level pattern and autoCapitalize land on the <input>', (_name, Field) => {
  it('puts a top-level pattern on the input, where it validates', () => {
    render(<Field data-testid="cep" pattern="[0-9]{5}-[0-9]{3}" defaultValue="abc" />);
    const input = screen.getByTestId('cep') as HTMLInputElement;

    expect(input).toHaveAttribute('pattern', '[0-9]{5}-[0-9]{3}');
    expect(rootOf(input)).not.toHaveAttribute('pattern');
    expect(input.checkValidity()).toBe(false);
  });

  it('puts a top-level autoCapitalize on the input, not the root', () => {
    render(<Field data-testid="email" autoCapitalize="none" />);
    const input = screen.getByTestId('email');

    expect(input).toHaveAttribute('autocapitalize', 'none');
    expect(rootOf(input)).not.toHaveAttribute('autocapitalize');
  });

  it('lets inputProps win over the top-level pattern and autoCapitalize', () => {
    render(
      <Field
        data-testid="code"
        pattern="[a-z]+"
        autoCapitalize="none"
        inputProps={{ pattern: '[0-9]+', autoCapitalize: 'characters' }}
      />,
    );
    const input = screen.getByTestId('code');

    expect(input).toHaveAttribute('pattern', '[0-9]+');
    expect(input).toHaveAttribute('autocapitalize', 'characters');
  });

  it('writes neither attribute when neither is given', () => {
    render(<Field data-testid="plain" />);
    const input = screen.getByTestId('plain');

    expect(input).not.toHaveAttribute('pattern');
    expect(input).not.toHaveAttribute('autocapitalize');
  });
});
