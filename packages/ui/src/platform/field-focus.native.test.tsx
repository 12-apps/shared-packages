import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { FieldFocusProvider, useFieldLabel, useFieldMessage, useLabelledBy } from './field-focus.native';

function Label({ htmlFor, text = 'CEP' }: { htmlFor?: string; text?: string }): React.JSX.Element {
  const press = useFieldLabel(htmlFor, text);
  return (
    <button data-testid="label" data-inert={press === undefined} onClick={press}>
      {text}
    </button>
  );
}

function Message({ id, text }: { id: string; text: string }): React.JSX.Element {
  useFieldMessage(id, text);
  return <p>{text}</p>;
}

function Field({ id, describedBy, focus }: { id?: string; describedBy?: string; focus?: () => void }): React.JSX.Element {
  const { label, hint } = useLabelledBy({ id, describedBy, focus });
  return <output data-testid={`field-${id ?? 'none'}`}>{`${label ?? '-'} / ${hint ?? '-'}`}</output>;
}

const press = (): void => void fireEvent.click(screen.getByTestId('label'));

describe('the field a label points at', () => {
  it('takes the focus when the label is pressed, and only that one', () => {
    const [cep, street] = [vi.fn(), vi.fn()];
    render(
      <FieldFocusProvider>
        <Label htmlFor="cep" />
        <Field id="street" focus={street} />
        <Field id="cep" focus={cep} />
      </FieldFocusProvider>,
    );
    press();
    expect(cep).toHaveBeenCalledTimes(1);
    expect(street).not.toHaveBeenCalled();
  });

  it('is the first of two under one id, and the second once the first is gone', () => {
    const [first, second] = [vi.fn(), vi.fn()];
    const tree = (both: boolean): React.JSX.Element => (
      <FieldFocusProvider>
        <Label htmlFor="cep" />
        {both ? <Field key="first" id="cep" focus={first} /> : null}
        <Field key="second" id="cep" focus={second} />
      </FieldFocusProvider>
    );
    const { rerender } = render(tree(true));
    press();
    rerender(tree(false));
    press();
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).toHaveBeenCalledTimes(1);
  });

  it('is reached from a label outside an inner provider', () => {
    const focus = vi.fn();
    render(
      <FieldFocusProvider>
        <Label htmlFor="cep" />
        <FieldFocusProvider>
          <Field id="cep" focus={focus} />
        </FieldFocusProvider>
      </FieldFocusProvider>,
    );
    press();
    expect(focus).toHaveBeenCalledTimes(1);
  });

  it('does nothing for an id nobody has, a field with no focus, or no provider', () => {
    const focus = vi.fn();
    const { rerender } = render(
      <FieldFocusProvider>
        <Label htmlFor="cidade" />
        <Field id="cep" focus={focus} />
        <Field id="cidade" />
      </FieldFocusProvider>,
    );
    press();
    rerender(<FieldFocusProvider><Label htmlFor="nobody" /></FieldFocusProvider>);
    press();
    expect(focus).not.toHaveBeenCalled();

    rerender(<Label htmlFor="cep" />);
    expect(screen.getByTestId('label')).toHaveAttribute('data-inert', 'true');
  });
});

describe('what a field reads of the text around it', () => {
  it('is the label pointing at it and the messages it lists, in the order it lists them', () => {
    render(
      <FieldFocusProvider>
        <Label htmlFor="cep" />
        <Field id="cep" describedBy="second  first missing" />
        <Message id="first" text="Oito números" />
        <Message id="second" text="CEP inválido" />
      </FieldFocusProvider>,
    );
    expect(screen.getByTestId('field-cep')).toHaveTextContent('CEP / CEP inválido Oito números');
  });

  it('follows a message that changes and one that leaves', () => {
    const tree = (text: string | null): React.JSX.Element => (
      <FieldFocusProvider>
        <Field id="cep" describedBy="status" />
        {text === null ? null : <Message id="status" text={text} />}
      </FieldFocusProvider>
    );
    const { rerender } = render(tree('Buscando'));
    expect(screen.getByTestId('field-cep')).toHaveTextContent('- / Buscando');
    act(() => rerender(tree('Não encontrado')));
    expect(screen.getByTestId('field-cep')).toHaveTextContent('- / Não encontrado');
    act(() => rerender(tree(null)));
    expect(screen.getByTestId('field-cep')).toHaveTextContent('- / -');
  });

  it('is nothing with no id, no list, or no provider', () => {
    render(
      <>
        <FieldFocusProvider>
          <Label htmlFor="cep" />
          <Field />
        </FieldFocusProvider>
        <Field id="cep" describedBy="status" />
      </>,
    );
    expect(screen.getByTestId('field-none')).toHaveTextContent('- / -');
    expect(screen.getByTestId('field-cep')).toHaveTextContent('- / -');
  });
});
