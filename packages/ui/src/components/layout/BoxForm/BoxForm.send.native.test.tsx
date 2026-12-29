import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { BoxForm } from './index.native';
import { Button } from '../../form/Button/Button.native';
import { Input } from '../../form/Input/index.native';
import { BoxButton } from '../BoxButton/index.native';

const enter = (init: object = {}): void => {
  fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter', ...init });
};
const press = (name: string): void => {
  fireEvent.click(screen.getByRole('button', { name }));
};

describe('BoxForm onSend (native)', () => {
  it('is run by a submit Button, a submitting BoxButton and the return key, once each', () => {
    const onSend = vi.fn();
    render(
      <BoxForm onSend={onSend}>
        <Input label="E-mail" />
        <Button type="submit">Send</Button>
        <Button>Plain</Button>
        <BoxButton type="submit">Save</BoxButton>
        <BoxButton type="button">Cancel</BoxButton>
      </BoxForm>,
    );
    press('Plain');
    press('Cancel');
    expect(onSend).not.toHaveBeenCalled();
    press('Send');
    press('Save');
    enter();
    expect(onSend).toHaveBeenCalledTimes(3);
  });

  it('is not run by the return key while every submit button is off, held with a modifier, or in a field that takes no typing', () => {
    const onSend = vi.fn();
    const screenOf = (off: boolean, readOnly: boolean): React.JSX.Element => (
      <BoxForm onSend={onSend}>
        <Input label="E-mail" readOnly={readOnly} />
        <Button type="submit" disabled={off}>Send</Button>
      </BoxForm>
    );
    const { rerender } = render(screenOf(true, false));
    enter();
    rerender(screenOf(false, false));
    enter({ ctrlKey: true });
    rerender(screenOf(false, true));
    enter();
    expect(onSend).not.toHaveBeenCalled();
    rerender(screenOf(false, false));
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it("a BoxButton that is off counts as an off submit button, and the field's own onSubmit still runs", () => {
    const onSend = vi.fn();
    const onSubmit = vi.fn();
    render(
      <BoxForm onSend={onSend}>
        <Input label="E-mail" onSubmit={onSubmit} />
        <BoxButton disabled>Save</BoxButton>
      </BoxForm>,
    );
    enter();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    expect(onSend).not.toHaveBeenCalled();
  });

  it('comes after onSubmit, and runs what the last render gave it', () => {
    const calls: string[] = [];
    const screenOf = (n: number): React.JSX.Element => (
      <BoxForm onSubmit={() => calls.push(`submit ${n}`)} onSend={() => calls.push(`send ${n}`)}>
        <Input label="E-mail" />
        <BoxButton>Save</BoxButton>
      </BoxForm>
    );
    const { rerender } = render(screenOf(1));
    rerender(screenOf(2));
    press('Save');
    enter();
    expect(calls).toEqual(['submit 2', 'send 2', 'send 2']);
  });

  it('may be stopped by onSubmit, as on the web', () => {
    const onSend = vi.fn();
    render(<BoxForm onSubmit={(event) => event.preventDefault()} onSend={onSend}><BoxButton>Save</BoxButton></BoxForm>);
    press('Save');
    expect(onSend).not.toHaveBeenCalled();
  });

  it('is run by the return key when the only button that is off is no submit button, or has left the form', () => {
    const onSend = vi.fn();
    const screenOf = (leaving: boolean): React.JSX.Element => (
      <BoxForm onSend={onSend}>
        <Input label="E-mail" />
        <BoxButton type="button" disabled>Cancel</BoxButton>
        {leaving ? <Button type="submit" disabled>Send</Button> : null}
      </BoxForm>
    );
    const { rerender } = render(screenOf(true));
    enter();
    expect(onSend).not.toHaveBeenCalled();
    rerender(screenOf(false));
    enter();
    expect(onSend).toHaveBeenCalledTimes(1);
  });

  it('of the form around is still run from inside a BoxForm that has none', () => {
    const onSend = vi.fn();
    render(
      <BoxForm onSend={onSend}>
        <BoxForm>
          <Button type="submit">Send</Button>
        </BoxForm>
      </BoxForm>,
    );
    press('Send');
    expect(onSend).toHaveBeenCalledTimes(1);
  });
});
