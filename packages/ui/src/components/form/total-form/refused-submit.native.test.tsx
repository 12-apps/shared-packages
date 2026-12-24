/**
 * A REFUSED SUBMIT TAKES THE PERSON TO THE PROBLEM, with no document to ask:
 * the first invalid field as it is drawn, not as it was mounted.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Keyboard, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { giveFocus, settle } from './__tests__/drive-form';
import { layFieldsOut } from './__tests__/lay-fields-out';
import type { FormSubmitHelpers } from './index.native';
import { CategoryField, Fields, FormContainer, SelectField, SubmitButton, TextField, useFormContext, useFormHold } from './index.native';
import { FormScopeProvider } from '../../../platform/form-scope.native';
import { PT_BR_CATEGORY_SELECT_COPY, PT_BR_CEP_FIELD_COPY } from '../../../pt-BR';
import { UiProvider } from '../../../provider/UiProvider.native';
import { AlertDialog } from '../../data-display/AlertDialog/index.native';
import { Screen } from '../../layout/Screen/index.native';

type Values = Record<string, string>;
type OnSubmit = (values: Values, helpers: FormSubmitHelpers) => void | Promise<void>;
const filled = (value: unknown): string | undefined => (String(value ?? '') === '' ? 'Obrigatório' : undefined);
const units = (disabled = false) => ['kg', 'un'].map((value) => ({ value, label: value, disabled }));

function form(fields: React.ReactNode, wanted: string[], { initial = {}, onSubmit = vi.fn() }: { initial?: Values; onSubmit?: OnSubmit } = {}) {
  return (
    <UiProvider>
      <FormContainer<Values> initialValues={initial} schema={Object.fromEntries(wanted.map((name) => [name, [filled]]))} onSubmit={onSubmit}>
        {fields}
        <SubmitButton>Enviar</SubmitButton>
      </FormContainer>
    </UiProvider>
  );
}
const three = (
  <>
    <TextField name="first" label="Primeiro" />
    <TextField name="second" label="Segundo" />
    <TextField name="third" label="Terceiro" />
  </>
);
const field = (name: string): HTMLElement => screen.getByTestId(`total-form-field-${name}`);
const press = (): boolean => fireEvent.click(screen.getByTestId('total-form-submit'));

beforeEach(() => layFieldsOut());
afterEach(() => {
  vi.restoreAllMocks();
});

describe('FormContainer (native): a refused submit focuses the first invalid field', () => {
  it('the first drawn, whatever the order of the schema', async () => {
    render(form(three, ['third', 'second'], { initial: { first: 'ok' } }));
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
    expect(field('second')).toHaveAttribute('aria-invalid', 'true');
    expect(field('first')).not.toHaveAttribute('aria-invalid', 'true');
  });

  it('the one a server refusal names', async () => {
    const onSubmit = vi.fn<OnSubmit>(async (_values, { setFieldErrors }) => {
      await Promise.resolve();
      setFieldErrors({ third: 'Já existe.' });
    });
    render(form(three, [], { onSubmit }));
    press();
    await waitFor(() => expect(field('third')).toHaveFocus());
    expect(onSubmit).toHaveBeenCalledTimes(1);
  });

  it('one that was mounted last and is drawn first', async () => {
    function Late(): React.JSX.Element {
      const [open, setOpen] = React.useState(false);
      return (
        <>
          {open ? <TextField name="late" label="Tarde" /> : null}
          <View {...{ onClick: () => setOpen(true) }} testID="open" />
          <TextField name="second" label="Segundo" />
        </>
      );
    }
    render(form(<Late />, ['late', 'second']));
    fireEvent.click(screen.getByTestId('open'));
    press();
    await waitFor(() => expect(field('late')).toHaveFocus());
  });

  it('row by row where two columns stand side by side, whatever a label adds to one of them', async () => {
    layFieldsOut({ first: { row: 1, left: 0 }, second: { row: 0.2, left: 200 }, third: { row: 0, left: 400 } });
    render(form(three, ['first', 'second', 'third']));
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
  });

  it('again, when the same submit is refused again', async () => {
    render(form(three, ['second']));
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
    giveFocus(field('first'));
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
  });

  it('and scrolls the screen it stands in to it', async () => {
    const { container } = render(<Screen>{form(three, ['third'])}</Screen>);
    const scroller = [...container.querySelectorAll('div')].find((node) => 'getInnerViewRef' in node) as HTMLElement;
    const scrollTo = vi.fn();
    Object.assign(scroller, { getBoundingClientRect: () => new DOMRect(0, 0, 320, 150), scrollTo });
    Object.assign(scroller.firstElementChild as Element, { getBoundingClientRect: () => new DOMRect(0, 0, 320, 1000) });
    press();
    await waitFor(() => expect(field('third')).toHaveFocus());
    await waitFor(() => expect(scrollTo.mock.lastCall?.[0].y).toBeGreaterThan(100));
  });
});

describe('FormContainer (native): a refused submit where the whole field does not fit', () => {
  const box = (node: Element, top: number, height: number): Element =>
    Object.assign(node, { getBoundingClientRect: () => new DOMRect(0, top, 320, height) });
  const scrollersOf = (node: Element | null): Element[] =>
    node === null ? [] : [...('getInnerViewRef' in node ? [node] : []), ...scrollersOf(node.parentElement)];
  /** Opens the form in a dialog whose words have `room`, the field 300 down them and 60 tall, and presses the button. */
  async function refuse(ui: React.ReactNode, room: number, control: () => Element, height = 38): Promise<ReturnType<typeof vi.fn>> {
    layFieldsOut({ unit: { row: 3 }, 'unit-trigger': { row: 3 } });
    render(<AlertDialog open title="Novo produto">{form(ui, ['unit'])}</AlertDialog>);
    const [words, column] = scrollersOf(screen.getByTestId('total-form-submit')) as [Element, Element];
    for (const node of [column, column.firstElementChild as Element]) box(node, 0, 640);
    box(words, 0, room);
    box(words.firstElementChild as Element, 0, 1000);
    // The label is over it, the message under it.
    box(control(), 322, height);
    const scrollTo = vi.fn();
    Object.assign(words, { scrollTo });
    press();
    await waitFor(() => expect(scrollTo).toHaveBeenCalled());
    return scrollTo;
  }

  const CONTROLS: Record<string, [React.ReactElement, () => Element]> = {
    'the text of a TextField': [<TextField key="t" name="unit" label="Unidade" />, () => field('unit')],
    'the options of a ToggleField': [<Fields.ToggleField key="g" name="unit" label="Unidade" options={units()} />, () => field('unit-item-kg')],
    'the combobox of a SelectField': [<SelectField key="s" name="unit" label="Unidade" options={units()} />, () => screen.getByRole('combobox', { name: 'Unidade' })],
    'the trigger of a CategoryField': [<CategoryField key="c" copy={PT_BR_CATEGORY_SELECT_COPY} name="unit" label="Categoria" options={[{ id: 'a', name: 'Bebidas' }]} />, () => screen.getByRole('button', { name: /Categoria/ })],
  };

  it.each(Object.entries(CONTROLS))('shows %s, not the label alone', async (_name, [ui, control]) => {
    const scrollTo = await refuse(ui, 50, control);
    expect(scrollTo.mock.lastCall?.[0].y).toBe(318);
  });

  it('shows it above the keyboard', async () => {
    Object.assign(Keyboard, { metrics: () => ({ screenY: 50 }) });
    try {
      const scrollTo = await refuse(<TextField name="unit" label="Unidade" />, 400, () => field('unit'));
      expect(scrollTo.mock.lastCall?.[0].y).toBe(318);
    } finally {
      Object.assign(Keyboard, { metrics: undefined });
    }
  });

  it('shows the top of the field when the control cannot be measured', async () => {
    const scrollTo = await refuse(<TextField name="unit" label="Unidade" />, 50, () => field('unit'), 0);
    expect(scrollTo.mock.lastCall?.[0].y).toBe(300);
  });

  it('shows the whole field where it does fit', async () => {
    const scrollTo = await refuse(<TextField name="unit" label="Unidade" />, 60, () => field('unit'));
    expect(scrollTo.mock.lastCall?.[0].y).toBe(300);
  });
});

describe('FormContainer (native): what takes no focus is passed by', () => {
  it('a field that takes no room', async () => {
    layFieldsOut({ first: { hidden: true } });
    render(form(three, ['first', 'second']));
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
  });

  it.each([{ disabled: true }, { editable: false }, { readOnly: true }])('a field turned off by %o', async (inputProps) => {
    render(form(<><TextField name="off" inputProps={inputProps} />{three}</>, ['off', 'second']));
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
    expect(field('off')).toBeDisabled();
  });

  it('a toggle whose every option is off', async () => {
    render(form(<><Fields.ToggleField name="unit" label="Unidade" options={units(true)} />{three}</>, ['unit', 'second']));
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
  });

  it('a field of another form', async () => {
    render(<>{form(<TextField name="a" />, ['a'])}{form(<TextField name="b" />, ['b'])}</>);
    const [first, second] = screen.getAllByTestId('total-form-submit');
    fireEvent.click(first as HTMLElement);
    await waitFor(() => expect(field('a')).toHaveFocus());
    fireEvent.click(second as HTMLElement);
    await waitFor(() => expect(field('b')).toHaveFocus());
  });

  it('a field an overlay takes out of the form', async () => {
    layFieldsOut({ over: { row: 0 }, second: { row: 5 } });
    render(form(<>{three}<FormScopeProvider value={null}><TextField name="over" /></FormScopeProvider></>, ['over', 'second']));
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
    expect(field('over')).toHaveAttribute('aria-invalid', 'true');
  });
});

describe('FormContainer (native): what moves nothing', () => {
  it.each<[string, OnSubmit]>([
    ['a submit that passes', () => undefined],
    ['a server answer that clears the errors', (_values, { setFieldErrors }) => setFieldErrors({})],
  ])('%s', async (_what, answer) => {
    const onSubmit = vi.fn(answer);
    render(form(three, [], { onSubmit }));
    press();
    await settle();
    expect(onSubmit).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(document.body).toHaveFocus());
  });

  it("an error set through the context's setFieldErrors", async () => {
    function Check(): React.JSX.Element {
      const { setFieldErrors } = useFormContext();
      return <View testID="check" {...{ onClick: () => setFieldErrors({ second: 'Curto demais' }) }} />;
    }
    render(form(<>{three}<Check /></>, []));
    fireEvent.click(screen.getByTestId('check'));
    await settle();
    expect(field('second')).toHaveAttribute('aria-invalid', 'true');
    await waitFor(() => expect(document.body).toHaveFocus());
  });
});

describe('FormContainer (native): the focus lands on a control that can take it', () => {
  const dismissed = (): ReturnType<typeof vi.spyOn> => vi.spyOn(Keyboard, 'dismiss');

  it('the combobox of a SelectField, with the keyboard sent away', async () => {
    const dismiss = dismissed();
    render(form(<SelectField name="unit" label="Unidade" options={units()} />, ['unit']));
    press();
    await waitFor(() => expect(screen.getByRole('combobox', { name: 'Unidade' })).toHaveFocus());
    expect(dismiss).toHaveBeenCalled();
  });

  it.each([['', 'kg'], ['un', 'un']])('the pressed segment of a ToggleField, or its first: %o', async (unit, wanted) => {
    const onSubmit: OnSubmit = (_values, { setFieldErrors }) => setFieldErrors({ unit: 'Não vendemos assim' });
    render(form(<Fields.ToggleField name="unit" label="Unidade" options={units()} />, [], { initial: { unit }, onSubmit }));
    press();
    await waitFor(() => expect(screen.getByTestId(`total-form-field-unit-item-${wanted}`)).toHaveFocus());
  });

  it('the trigger of a CategoryField', async () => {
    render(form(<CategoryField copy={PT_BR_CATEGORY_SELECT_COPY} name="cat" label="Categoria" options={[{ id: 'a', name: 'Bebidas' }]} />, ['cat']));
    press();
    await waitFor(() => expect(screen.getByRole('button', { name: /Categoria/ })).toHaveFocus());
  });

  it('the text of a CepField, with the keyboard left as it is', async () => {
    const dismiss = dismissed();
    render(form(<Fields.CepField copy={PT_BR_CEP_FIELD_COPY} name="cep" />, ['cep']));
    press();
    await waitFor(() => expect(field('cep')).toHaveFocus());
    expect(dismiss).not.toHaveBeenCalled();
  });
});

describe('FormContainer (native): a field held by an upload', () => {
  function Upload({ sending }: { sending: boolean }): null {
    useFormHold('photo', sending);
    return null;
  }
  const held = (sending: boolean): React.JSX.Element => form(<>{three}<Upload sending={sending} /></>, ['second']);

  it('is off, takes letters again once the upload ends, and is found by a refused submit', async () => {
    const { rerender } = render(held(true));
    for (const name of ['first', 'second', 'third']) expect(field(name)).toBeDisabled();
    rerender(held(false));
    fireEvent.change(field('first'), { target: { value: 'Ana' } });
    expect(field('first')).toHaveValue('Ana');
    press();
    await waitFor(() => expect(field('second')).toHaveFocus());
  });
});
