/** A form sends the value under the field's `name`, so it is on the `<input>` and not on the root `<div>` (FUT-9319). */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from '../Input';
import type { InputVariant } from '../Input.types';

const VARIANTS: InputVariant[] = ['outlined', 'filled', 'underline', 'glass', 'gradient'];

describe('Input: name', () => {
  it.each(VARIANTS)('%s: a form sends the value under it', (variant) => {
    render(
      <form data-testid="form">
        <Input data-testid="email" variant={variant} name="email" defaultValue="ana@exemplo.com" />
      </form>,
    );
    const form = screen.getByTestId<HTMLFormElement>('form');
    expect([...new FormData(form).entries()]).toEqual([['email', 'ana@exemplo.com']]);
    expect(screen.getByTestId('email')).toHaveAttribute('name', 'email');
  });
});
