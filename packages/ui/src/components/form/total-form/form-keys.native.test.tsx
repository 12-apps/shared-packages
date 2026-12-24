/**
 * THE KEYBOARD'S OWN KEY: "next" goes to the next field, and "done" on the last
 * one sends the form through the same submit as the button.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { giveFocus, settle } from './__tests__/drive-form';
import { layFieldsOut } from './__tests__/lay-fields-out';
import { Fields, FormContainer, SelectField, SubmitButton, TextField, useFormHold } from './index.native';
import type { TextFieldProps } from './index.native';
import { Button } from '../Button/index.native';
import { PT_BR_CEP_FIELD_COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';

const onSubmit = vi.fn();
const UNITS = [{ value: 'kg', label: 'Quilo' }, { value: 'un', label: 'Unidade' }];
const form = (fields: React.ReactNode, submit: React.ReactNode = <SubmitButton>Enviar</SubmitButton>): React.JSX.Element => (
  <UiProvider>
    <FormContainer<Record<string, string>> initialValues={{}} onSubmit={onSubmit}>
      {fields}
      {submit}
    </FormContainer>
  </UiProvider>
);
const field = (name: string): HTMLElement => screen.getByTestId(`total-form-field-${name}`);
const keyOf = (name: string): string | null => field(name).getAttribute('enterkeyhint');
async function enter(name: string): Promise<void> {
  fireEvent.keyDown(field(name), { key: 'Enter' });
  await settle();
}
const two = (first: Partial<TextFieldProps> = {}): React.JSX.Element => (
  <>
    <TextField name="first" {...first} />
    <TextField name="last" />
  </>
);

beforeEach(() => {
  onSubmit.mockReset();
  layFieldsOut();
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the key of a text field (native)', () => {
  it('says next, and done on the last field', async () => {
    render(form(two()));
    await waitFor(() => expect(keyOf('last')).toBe('done'));
    expect(keyOf('first')).toBe('next');
  });

  it('goes to the next field, and sends the form from the last', async () => {
    render(form(two()));
    giveFocus(field('first'));
    await enter('first');
    await waitFor(() => expect(field('last')).toHaveFocus());
    expect(onSubmit).not.toHaveBeenCalled();
    fireEvent.change(field('last'), { target: { value: 'Ana' } });
    await enter('last');
    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({ last: 'Ana' }, expect.anything());
  });

  it('goes to a select, and a select drawn last keeps every text field at next', async () => {
    render(form(<><Fields.CepField copy={PT_BR_CEP_FIELD_COPY} name="cep" /><SelectField name="unit" label="Unidade" options={UNITS} /></>));
    await waitFor(() => expect(keyOf('cep')).toBe('next'));
    await enter('cep');
    await waitFor(() => expect(screen.getByRole('combobox')).toHaveFocus());
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it('sends the form from a CepField drawn last', async () => {
    render(form(<Fields.CepField copy={PT_BR_CEP_FIELD_COPY} name="cep" />));
    await waitFor(() => expect(keyOf('cep')).toBe('done'));
    await enter('cep');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('passes by a field that is off', async () => {
    render(form(<>{two()}<TextField name="off" inputProps={{ disabled: true }} /></>));
    await waitFor(() => expect(keyOf('last')).toBe('done'));
    await enter('last');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('does nothing in a field that is off', async () => {
    render(form(<>{two()}<TextField name="fixed" inputProps={{ readOnly: true }} /></>));
    await enter('fixed');
    expect(onSubmit).not.toHaveBeenCalled();
    await waitFor(() => expect(document.body).toHaveFocus());
  });

  it.each<[string, (extra: boolean) => React.JSX.Element]>([
    ['is added', (extra) => <>{two()}{extra ? <TextField name="extra" /> : null}</>],
    ['is turned on', (extra) => <>{two()}<TextField name="extra" inputProps={{ disabled: !extra }} /></>],
  ])('turns from done to next when a field after it %s, and back', async (_how, fields) => {
    const { rerender } = render(form(fields(false)));
    await waitFor(() => expect(keyOf('last')).toBe('done'));
    rerender(form(fields(true)));
    await waitFor(() => expect(keyOf('last')).toBe('next'));
    rerender(form(fields(false)));
    await waitFor(() => expect(keyOf('last')).toBe('done'));
  });

  it('turns from done to next when the fields change places', async () => {
    render(form(two()));
    await waitFor(() => expect(keyOf('last')).toBe('done'));
    layFieldsOut({ last: { row: 0 }, first: { row: 1 } });
    // A look at the form is asked for when a field takes the focus.
    giveFocus(field('last'));
    await waitFor(() => expect(keyOf('last')).toBe('next'));
    expect(keyOf('first')).toBe('done');
  });
});

describe('the key a caller sets itself', () => {
  it.each<[string, TextFieldProps['inputProps']]>([['enterKeyHint', { enterKeyHint: 'search' }], ['returnKeyType', { returnKeyType: 'search' }]])('keeps its %s', async (_name, inputProps) => {
    render(form(two({ inputProps })));
    await waitFor(() => expect(keyOf('last')).toBe('done'));
    expect(keyOf('first')).toBe('search');
  });

  it("runs the caller's onSubmitEditing first, and moves on after it", async () => {
    const mine = vi.fn();
    render(form(two({ inputProps: { onSubmitEditing: mine } })));
    await enter('first');
    expect(mine).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(field('last')).toHaveFocus());
  });

  it('leaves Enter to a field of many lines', async () => {
    render(form(two({ inputProps: { multiline: true } })));
    await waitFor(() => expect(keyOf('last')).toBe('done'));
    expect(keyOf('first')).not.toBe('next');
    await enter('first');
    await waitFor(() => expect(document.body).toHaveFocus());
  });
});

describe('what "done" sends, as a browser does for Enter', () => {
  function Upload(): null {
    useFormHold('photo', true);
    return null;
  }

  it('the form of a screen with no submit button', async () => {
    render(form(<TextField name="only" />, null));
    await enter('only');
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it.each<[string, React.ReactNode, number]>([
    ['nothing with its submit button off', <SubmitButton key="s" disabled>Enviar</SubmitButton>, 0],
    ['the form with one of two on', <React.Fragment key="s"><SubmitButton disabled>Salvar</SubmitButton><SubmitButton>Enviar</SubmitButton></React.Fragment>, 1],
  ])('%s', async (_what, submit, times) => {
    render(form(<TextField name="only" />, submit));
    await enter('only');
    expect(onSubmit).toHaveBeenCalledTimes(times);
  });

  const ON = <Button type="submit">Enviar</Button>;
  it.each<[string, React.ReactNode, React.ReactNode, number]>([
    ['nothing once its submit button is turned off', <SubmitButton key="s">Enviar</SubmitButton>, <SubmitButton key="s" disabled>Enviar</SubmitButton>, 0],
    ['the form once its submit button is turned on', <SubmitButton key="s" disabled>Enviar</SubmitButton>, <SubmitButton key="s">Enviar</SubmitButton>, 1],
    ['nothing once the button that was on is gone and one that is off is left', <>{ON}<SubmitButton disabled>Salvar</SubmitButton></>, <>{null}<SubmitButton disabled>Salvar</SubmitButton></>, 0],
    ['the form once the button that was off is gone', <SubmitButton key="s" disabled>Enviar</SubmitButton>, null, 1],
  ])('%s', async (_what, before, after, times) => {
    const { rerender } = render(form(<TextField name="only" />, before));
    rerender(form(<TextField name="only" />, after));
    await enter('only');
    expect(onSubmit).toHaveBeenCalledTimes(times);
  });

  it('nothing while an upload holds the form', async () => {
    render(form(<><TextField name="only" /><Upload /></>, null));
    await enter('only');
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
