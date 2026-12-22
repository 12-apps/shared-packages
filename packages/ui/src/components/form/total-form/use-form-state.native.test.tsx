import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { useFormState } from './use-form-state';
import type { FormStateOptions } from './use-form-state';
import { Button } from '../Button/Button.native';
import { FormHoldScope, useFormHold } from '../FormHold/FormHold';

type Values = { name: string };
const required = (value: string): string | undefined => (value ? undefined : 'Informe o nome');

const start = (options: Partial<FormStateOptions<Values>> = {}) =>
  renderHook(() =>
    useFormState<Values>({ initialValues: { name: '' }, schema: { name: [required] }, onSubmit: () => undefined, ...options }),
  );

describe('useFormState (the form state both renderers read)', () => {
  it('refuses an invalid submit, counts it, and clears the error when the field changes', async () => {
    const onSubmit = vi.fn();
    const { result } = start({ onSubmit });
    await act(() => result.current.submit());
    expect(onSubmit).not.toHaveBeenCalled();
    expect(result.current.contextValue.errors).toEqual({ name: 'Informe o nome' });
    expect(result.current.refusals).toBe(1);
    act(() => result.current.contextValue.setFieldValue('name', 'Ana'));
    expect(result.current.contextValue.errors).toEqual({});
    await act(() => result.current.submit());
    expect(onSubmit).toHaveBeenCalledWith({ name: 'Ana' }, expect.anything());
    expect(result.current.refusals).toBe(1);
  });

  it('is submitting while onSubmit runs, and takes the errors it hands back', async () => {
    const answer: (() => void)[] = [];
    const { result } = start({
      initialValues: { name: 'Ana' },
      onSubmit: async (_values, { setFieldErrors }) => {
        await new Promise<void>((resolve) => answer.push(resolve));
        setFieldErrors({ name: 'Nome em uso' });
      },
    });
    act(() => void result.current.submit());
    expect(result.current.contextValue.submitting).toBe(true);
    await act(async () => answer[0]?.());
    expect(result.current.contextValue.submitting).toBe(false);
    expect(result.current.contextValue.errors).toEqual({ name: 'Nome em uso' });
    expect(result.current.refusals).toBe(1);
  });

  it('holds a native submit button, and refuses a submit, while a field holds the form', async () => {
    const onSubmit = vi.fn();
    function Photo({ sending }: { sending: boolean }): null {
      useFormHold('photo', sending);
      return null;
    }
    function NativeForm({ sending }: { sending: boolean }): React.JSX.Element {
      const { hold, submit } = useFormState({ initialValues: {}, onSubmit });
      return (
        <FormHoldScope value={hold}>
          <Photo sending={sending} />
          <Button type="submit" dataTestId="save" onClick={() => void submit()}>
            Salvar
          </Button>
          <Button dataTestId="shortcut" onClick={() => void submit()}>
            Atalho
          </Button>
        </FormHoldScope>
      );
    }
    const { rerender } = render(<NativeForm sending />);
    fireEvent.click(screen.getByTestId('save'));
    fireEvent.click(screen.getByTestId('shortcut'));
    expect(screen.getByTestId('save')).toHaveAttribute('aria-disabled', 'true');
    expect(onSubmit).not.toHaveBeenCalled();
    rerender(<NativeForm sending={false} />);
    fireEvent.click(screen.getByTestId('save'));
    await waitFor(() => expect(onSubmit).toHaveBeenCalledTimes(1));
  });
});
