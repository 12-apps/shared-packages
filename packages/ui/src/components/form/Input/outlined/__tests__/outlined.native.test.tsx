import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { TextInput } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Input as GenericInput } from '../../Input.native';
import { Input, type InputProps } from '../index.native';

describe('Input/outlined (native)', () => {
  it.each(['outlined', 'glass', 'gradient'] as const)('draws %s exactly as the generic field does', (variant) => {
    const props = { variant, label: 'Nome do cliente', helperText: 'Como na comanda', dataTestId: 'f' } as const;
    const { container: slim } = render(<Input {...props} />);
    const { container: generic } = render(<GenericInput {...props} />);
    expect(slim.innerHTML).toBe(generic.innerHTML);
    expect(slim.querySelector('input')).not.toBeNull();
  });

  it('refuses the variants the web entry refuses', () => {
    // @ts-expect-error `filled` is not of the outlined family
    const filled: InputProps = { variant: 'filled' };
    // @ts-expect-error `underline` is not of the outlined family
    const underline: InputProps = { variant: 'underline' };
    expect([filled.variant, underline.variant]).toEqual(['filled', 'underline']);
  });

  it('leaves the props with no native meaning out of its types', () => {
    // @ts-expect-error MUI's inner `<input>` attributes
    const inputProps: InputProps = { inputProps: {} };
    // @ts-expect-error MUI's floating label
    const labelProps: InputProps = { InputLabelProps: {} };
    // @ts-expect-error MUI's style system
    const sx: InputProps = { sx: {} };
    expect([inputProps, labelProps, sx]).toHaveLength(3);
  });

  it('focuses the field through an object ref and hands a callback ref the same field', async () => {
    const ref = React.createRef<TextInput>();
    const seen = vi.fn();
    render(
      <>
        <Input ref={ref} dataTestId="a" />
        <Input ref={seen} dataTestId="b" />
      </>,
    );
    expect(seen).toHaveBeenCalledTimes(1);
    expect(seen).toHaveBeenCalledWith(screen.getByTestId('b'));
    act(() => {
      // eslint-disable-next-line test-flakiness/no-focus-check -- the rule flags every `.focus()` call; this call is what the case pins, inside `act`, and its assertion waits
      ref.current?.focus();
    });
    await waitFor(() => expect(screen.getByTestId('a')).toHaveFocus());
  });

  it('passes maxLength to the field', () => {
    render(<Input dataTestId="f" maxLength={6} />);
    expect(screen.getByTestId('f')).toHaveAttribute('maxlength', '6');
  });

  it('calls onChange once, with the text under target.value and nativeEvent.text', () => {
    const onChange = vi.fn();
    const onChangeText = vi.fn();
    render(<Input dataTestId="f" onChange={onChange} onChangeText={onChangeText} />);
    fireEvent.change(screen.getByTestId('f'), { target: { value: 'Ana' } });
    expect(onChange).toHaveBeenCalledTimes(1);
    const event = onChange.mock.calls[0]?.[0];
    // Not the DOM's `<input>`, which has a `value` of its own and proves nothing.
    expect(event.target).toEqual({ value: 'Ana' });
    expect(event.nativeEvent.text).toBe('Ana');
    expect(onChangeText).toHaveBeenCalledWith('Ana');
  });

  it('focuses the field when its label is pressed', async () => {
    const onFocus = vi.fn();
    render(<Input dataTestId="f" label="Nome" required onFocus={onFocus} />);
    fireEvent.click(screen.getByText('Nome *'));
    await waitFor(() => expect(screen.getByTestId('f')).toHaveFocus());
    expect(onFocus).toHaveBeenCalledTimes(1);
  });

  it.each([{ disabled: true }, { loading: true }])('leaves an inert field alone when its label is pressed: %o', (inert) => {
    render(<Input dataTestId="f" label="Nome" {...inert} />);
    // The call itself: jsdom never focuses a disabled input, so the focus alone would prove nothing.
    const focus = vi.spyOn(screen.getByTestId('f'), 'focus');
    fireEvent.click(screen.getByText('Nome'));
    expect(focus).not.toHaveBeenCalled();
  });

  it('keeps a pressable end adornment pressable', () => {
    const onClear = vi.fn();
    render(<Input dataTestId="f" endAdornment={<button type="button" onClick={onClear}>x</button>} />);
    fireEvent.click(screen.getByText('x'));
    expect(onClear).toHaveBeenCalledTimes(1);
  });
});
