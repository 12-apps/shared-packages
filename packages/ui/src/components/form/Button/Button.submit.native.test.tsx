import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';
import { FormScopeProvider } from '../../../platform/form-scope.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { FormHoldProvider, useFormHold } from '../FormHold/FormHold';

/** A field with an upload running. */
function Upload(): null {
  useFormHold('photo', true);
  return null;
}

function inForm(props: Partial<ButtonProps>, submit: () => void, fields?: React.ReactNode): React.JSX.Element {
  return (
    <UiProvider>
      <FormHoldProvider>
        <FormScopeProvider value={{ submit }}>
          {fields}
          <Button dataTestId="save" {...props}>
            Salvar
          </Button>
        </FormScopeProvider>
      </FormHoldProvider>
    </UiProvider>
  );
}
const press = (): boolean => fireEvent.click(screen.getByTestId('save'));

describe('Button type="submit" inside a form (native)', () => {
  it('sends the form after its own handlers', () => {
    const order: string[] = [];
    render(
      inForm(
        { type: 'submit', onClick: () => order.push('onClick'), onPress: () => order.push('onPress') },
        () => order.push('submit'),
      ),
    );
    press();
    expect(order).toEqual(['onClick', 'onPress', 'submit']);
  });

  it.each(['onClick', 'onPress'] as const)('does not send it when %s prevents the default', (handler) => {
    const submit = vi.fn();
    render(inForm({ type: 'submit', [handler]: (event: { preventDefault: () => void }) => event.preventDefault() }, submit));
    press();
    expect(submit).not.toHaveBeenCalled();
  });

  it.each(['button', 'reset', undefined] as const)('sends nothing from a button of type %s', (type) => {
    const submit = vi.fn();
    render(inForm({ type }, submit));
    press();
    expect(submit).not.toHaveBeenCalled();
  });

  it.each([{ disabled: true }, { loading: true }])('sends nothing while the button is off: %o', (off) => {
    const submit = vi.fn();
    render(inForm({ type: 'submit', ...off }, submit));
    press();
    expect(submit).not.toHaveBeenCalled();
  });

  it('sends nothing while a field holds the form', () => {
    const submit = vi.fn();
    render(inForm({ type: 'submit' }, submit, <Upload />));
    press();
    expect(submit).not.toHaveBeenCalled();
  });

  it('runs only its handlers outside a form', () => {
    const onClick = vi.fn();
    render(
      <UiProvider>
        <Button dataTestId="save" type="submit" onClick={onClick}>
          Salvar
        </Button>
      </UiProvider>,
    );
    press();
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
