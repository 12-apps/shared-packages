import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { heldColors } from './Button.held.colors';
import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { FormHoldProvider, useFormHold } from '../FormHold/FormHold';

const theme = createUiTheme();

/** A field with an upload running. */
function Upload({ name, held = true }: { name: string; held?: boolean }): null {
  useFormHold(name, held);
  return null;
}

const form = (props: Partial<ButtonProps>, fields: React.ReactNode): React.JSX.Element => (
  <UiProvider theme={theme}>
    <FormHoldProvider>
      {fields}
      <Button dataTestId="save" {...props}>
        Salvar
      </Button>
    </FormHoldProvider>
  </UiProvider>
);
const save = (): HTMLElement => screen.getByTestId('save');

describe('a submit held by its form (native)', () => {
  it('takes no press, says disabled and not busy, and looks held', () => {
    const onClick = vi.fn();
    render(form({ type: 'submit', onClick }, <Upload name="photo" />));
    fireEvent.click(save());
    expect(onClick).not.toHaveBeenCalled();
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    expect(save()).not.toHaveAttribute('aria-busy', 'true');
    const { backgroundColor, color } = heldColors(theme);
    expect(save()).toHaveStyle({ backgroundColor });
    expect(screen.getByText('Salvar')).toHaveStyle({ color });
  });

  it.each(['button', 'reset', undefined] as const)('leaves a button of type %s pressable', (type) => {
    const onClick = vi.fn();
    render(form({ type, onClick }, <Upload name="photo" />));
    fireEvent.click(save());
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(save()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('stays held until the last of two holds is released', () => {
    const props = { type: 'submit' } as const;
    const fields = (a: boolean, b: boolean) => [<Upload key="a" name="a" held={a} />, <Upload key="b" name="b" held={b} />];
    const { rerender } = render(form(props, fields(true, true)));
    rerender(form(props, fields(false, true)));
    expect(save()).toHaveAttribute('aria-disabled', 'true');
    rerender(form(props, fields(false, false)));
    expect(save()).not.toHaveAttribute('aria-disabled', 'true');
  });

  it('is freed when the held field unmounts', () => {
    const onClick = vi.fn();
    const { rerender } = render(form({ type: 'submit', onClick }, <Upload name="photo" />));
    rerender(form({ type: 'submit', onClick }, null));
    fireEvent.click(save());
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is busy, not only held, while it loads or shows progress in a held form', () => {
    const { rerender } = render(form({ type: 'submit', loading: true }, <Upload name="photo" />));
    expect(save()).toHaveAttribute('aria-busy', 'true');
    rerender(form({ type: 'submit', progress: { fraction: 0.2, label: 'Enviando' } }, <Upload name="photo" />));
    expect(save()).toHaveAttribute('aria-busy', 'true');
    expect(save()).toHaveTextContent('Enviando');
  });

  it('is never held outside a form', () => {
    const onClick = vi.fn();
    render(
      <Button type="submit" dataTestId="save" onClick={onClick}>
        Salvar
      </Button>,
    );
    fireEvent.click(save());
    expect(onClick).toHaveBeenCalledTimes(1);
  });
});
