/**
 * `inputRef` IS A HANDLE ON THE `<input>` (FUT-8311).
 *
 * `ref` reaches the text field's ROOT `<div>`, which takes no focus: a form that
 * sends the caret back to an empty required field called `focus()` on the div
 * and nothing happened. `inputRef` is the handle on the element itself.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Input } from '../Input';

describe('Input: inputRef reaches the input element', () => {
  it('hands the input element, so focus() puts the caret in the field', () => {
    const field = React.createRef<HTMLInputElement>();
    render(<Input data-testid="email" label="E-mail" inputRef={field} />);

    expect(field.current).toBe(screen.getByTestId('email'));
    field.current?.focus();
    expect(document.activeElement).toBe(screen.getByTestId('email'));
  });
});
