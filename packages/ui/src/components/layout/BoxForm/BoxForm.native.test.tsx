import { fireEvent, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import type { GestureResponderEvent, View } from 'react-native';
import { describe, expect, expectTypeOf, it, vi } from 'vitest';

import { BoxForm } from './index.native';
import { BoxButton } from '../BoxButton/index.native';
import { BoxInput } from '../BoxInput/index.native';
import { Button } from '../../form/Button/Button.native';

describe('BoxForm (native)', () => {
  it('runs onSubmit after the press of a submitting button, and not of a plain, a disabled or a prevented one', () => {
    const calls: string[] = [];
    const stop = (event: GestureResponderEvent): void => event.preventDefault();
    render(
      <BoxForm onSubmit={() => calls.push('submit')} noValidate>
        <BoxButton type="button" onClick={() => calls.push('cancel')}>Cancel</BoxButton>
        <BoxButton disabled>Off</BoxButton>
        <BoxButton type="submit" onClick={stop}>Stop</BoxButton>
        <BoxButton type="submit" onClick={() => calls.push('press')}>Save</BoxButton>
        <BoxButton>Untyped</BoxButton>
      </BoxForm>,
    );
    for (const name of ['Cancel', 'Off', 'Stop', 'Save', 'Untyped']) fireEvent.click(screen.getByRole('button', { name }));
    expect(calls).toEqual(['cancel', 'press', 'submit', 'submit']);
  });

  it('lets a press outside a form submit nothing', () => {
    const onClick = vi.fn();
    render(<BoxButton type="submit" onClick={onClick}>Save</BoxButton>);
    fireEvent.click(screen.getByRole('button'));
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('is not submitted by Enter in a field nor by a Button, which have their own handlers', () => {
    const onSubmit = vi.fn();
    const onSubmitEditing = vi.fn();
    const submit = { type: 'submit' } as const;
    const onClick = vi.fn();
    render(
      <BoxForm onSubmit={onSubmit}>
        <BoxInput aria-label="CEP" onSubmitEditing={onSubmitEditing} />
        <Button {...submit} onClick={onClick}>Send</Button>
      </BoxForm>,
    );
    fireEvent.keyDown(screen.getByRole('textbox', { name: 'CEP' }), { key: 'Enter' });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));
    expect(onSubmitEditing).toHaveBeenCalledTimes(1);
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("leaves bare text to the caller's own Text, as a Box does", () => {
    render(<BoxForm testID="form">Save</BoxForm>);
    expect(screen.getByText('Save')).toBe(screen.getByTestId('form'));
  });

  it('leaves each control inside it an element of its own for a screen reader', () => {
    render(
      <BoxForm testID="form" aria-label="Address" role={undefined} accessibilityRole={undefined}>
        <BoxInput aria-label="CEP" />
        <BoxButton>Save</BoxButton>
      </BoxForm>,
    );
    const form = screen.getByTestId('form');
    expect(form).not.toHaveAttribute('role');
    expect(form.tagName).toBe('DIV');
    expect(within(form).getByRole('textbox', { name: 'CEP' })).toBeInTheDocument();
    expect(within(form).getByRole('button', { name: 'Save' })).toBeInTheDocument();
  });

  it("takes the caller's role by either name", () => {
    render(
      <>
        <BoxForm testID="role" role="group" />
        <BoxForm testID="old" accessibilityRole="toolbar" />
      </>,
    );
    expect(screen.getByTestId('role')).toHaveAttribute('role', 'group');
    expect(screen.getByTestId('old')).toHaveAttribute('role', 'toolbar');
  });

  it('is a column with a gap, and puts the divider between the fields', () => {
    render(<BoxForm gap={1} divider={<hr />} testID="stack"><i /><i /></BoxForm>);
    expect(screen.getByTestId('stack')).toHaveStyle({ flexDirection: 'column', gap: '8px' });
    expect(screen.getByTestId('stack').innerHTML).toBe('<i></i><hr><i></i>');
  });

  it('types the shapes a shared screen writes', () => {
    const nodes = [
      <BoxForm
        ref={(el) => {
          expectTypeOf(el).toEqualTypeOf<View | null>();
        }}
        onSubmit={(event) => {
          event.preventDefault();
          expectTypeOf(event).toEqualTypeOf<GestureResponderEvent>();
        }}
      />,
      <BoxForm ref={React.createRef<View>()} onSubmit={(event: { preventDefault(): void }) => event.preventDefault()} />,
      // @ts-expect-error `sx` is the web's
      <BoxForm sx={{ p: 1 }} />,
    ];
    expect(nodes).toHaveLength(3);
  });
});
