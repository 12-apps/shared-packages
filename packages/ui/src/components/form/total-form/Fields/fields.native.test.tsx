/** The five fields on a device: what they write in the form, what they are called, and how they say an error. */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layFieldsOut } from '../__tests__/lay-fields-out';
import { Fields, FormContainer, SubmitButton, useFormContext, useFormHold } from '../index.native';
import type { TextFieldProps } from '../index.native';
import { PT_BR_CATEGORY_SELECT_COPY, PT_BR_CEP_FIELD_COPY } from '../../../../pt-BR';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { createUiTheme } from '../../../../tokens/theme';
import { Button as ButtonModule } from '../../Button/Button.native';
import { FormMessage } from '../../Form/index.native';
import { Input as InputModule } from '../../Input/Input.native';
import { Select as SelectModule } from '../../Select/Select.native';
import { ToggleGroup as ToggleModule } from '../../ToggleGroup/ToggleGroup.native';

vi.mock('../../Button/Button.native', async (original) => spied(await original(), 'Button'));
vi.mock('../../Input/Input.native', async (original) => spied(await original(), 'Input'));
vi.mock('../../Select/Select.native', async (original) => spied(await original(), 'Select'));
vi.mock('../../ToggleGroup/ToggleGroup.native', async (original) => spied(await original(), 'ToggleGroup'));

/** The piece as it is, with what it was given kept: react-native-web draws no `accessibilityHint`. */
function spied(module: unknown, name: string): Record<string, unknown> {
  const pieces = module as Record<string, React.ElementType>;
  const Piece = pieces[name] as React.ElementType;
  return { ...pieces, [name]: Object.assign(vi.fn((props: object) => React.createElement(Piece, props)), { keepsItsTouch: true }) };
}
const hintOf = (piece: unknown, testId: string): unknown => {
  const drawn = vi.mocked(piece as ReturnType<typeof vi.fn>).mock.calls.map(([props]) => props as { dataTestId?: string; accessibilityHint?: string });
  return drawn.filter((props) => props.dataTestId === testId).at(-1)?.accessibilityHint;
};

const { CategoryField, CepField, SelectField, TextField, ToggleField } = Fields;
const UNITS = [{ value: 'kg', label: 'Quilo' }, { value: 'un', label: 'Unidade' }];
const CATEGORIES = [{ id: 'a', name: 'Bebidas' }];

function Values(): React.JSX.Element {
  return <FormMessage dataTestId="values">{JSON.stringify(useFormContext().values)}</FormMessage>;
}
function Refuse({ errors }: { errors: Record<string, string> }): null {
  const { setFieldErrors } = useFormContext();
  React.useEffect(() => setFieldErrors(errors), [setFieldErrors, errors]);
  return null;
}
function Held(): null {
  useFormHold('photo', true);
  return null;
}
const NONE = {};
const form = (fields: React.ReactNode, initial: Record<string, string> = NONE, errors: Record<string, string> = NONE, theme = createUiTheme()): React.JSX.Element => (
  <UiProvider theme={theme}>
    <FormContainer<Record<string, string>> initialValues={initial} onSubmit={vi.fn()}>
      {fields}
      <Refuse errors={errors} />
      <Values />
    </FormContainer>
  </UiProvider>
);
const field = (name: string): HTMLElement => screen.getByTestId(`total-form-field-${name}`);
const values = (): unknown => JSON.parse(screen.getByTestId('values').textContent ?? '');
const all = (
  <>
    <TextField name="text" label="Nome" />
    <SelectField name="select" label="Unidade" options={UNITS} />
    <ToggleField name="toggle" label="Venda" options={UNITS} />
    <CategoryField name="category" label="Categoria" copy={PT_BR_CATEGORY_SELECT_COPY} options={CATEGORIES} />
    <CepField name="cep" label="CEP da loja" copy={PT_BR_CEP_FIELD_COPY} />
  </>
);

beforeEach(() => layFieldsOut());
afterEach(() => {
  vi.restoreAllMocks();
});

describe('the fields of a form (native) write in it', () => {
  it('TextField and CepField as they are typed in', () => {
    render(form(all));
    fireEvent.change(field('text'), { target: { value: 'Ana' } });
    fireEvent.change(field('cep'), { target: { value: '01310100' } });
    expect(values()).toEqual({ text: 'Ana', cep: '01310-100' });
  });

  it('SelectField the option pressed', async () => {
    render(form(all));
    fireEvent.click(screen.getByRole('combobox', { name: 'Unidade' }));
    fireEvent.click(await screen.findByRole('option', { name: 'Unidade' }));
    expect(values()).toEqual({ select: 'un' });
  });

  it('ToggleField the segment pressed, and a press on the chosen one keeps it', () => {
    render(form(all));
    const kilo = screen.getByTestId('total-form-field-toggle-item-kg');
    fireEvent.click(kilo);
    expect(values()).toEqual({ toggle: 'kg' });
    fireEvent.click(kilo);
    expect(values()).toEqual({ toggle: 'kg' });
  });

  it('CategoryField the category pressed', async () => {
    render(form(all));
    fireEvent.click(screen.getByRole('button', { name: /Categoria/ }));
    fireEvent.click(await screen.findByText('Bebidas'));
    await waitFor(() => expect(values()).toEqual({ category: 'a' }));
  });

  it('CategoryField an empty text once it is cleared', () => {
    render(form(all, { category: 'a' }));
    fireEvent.click(screen.getByTestId('total-form-field-category-clear-trigger'));
    expect(values()).toEqual({ category: '' });
  });

  it('CepField autofills a postal code, or what it is told', () => {
    render(form(<><CepField name="a" copy={PT_BR_CEP_FIELD_COPY} /><CepField name="b" copy={PT_BR_CEP_FIELD_COPY} autoComplete="off" /></>));
    expect(field('a')).toHaveAttribute('autocomplete', 'postal-code');
    expect(field('b')).toHaveAttribute('autocomplete', 'off');
  });

  it('CepField fills the fields its answer names, and empties them for the next CEP', async () => {
    const lookup = vi.fn().mockResolvedValueOnce({ cep: '01310100', street: 'Avenida Paulista', city: 'São Paulo', state: 'SP', neighborhood: '' }).mockResolvedValue(null);
    render(form(<CepField name="cep" copy={PT_BR_CEP_FIELD_COPY} lookup={lookup} debounceMs={0} fills={{ street: 'rua' }} />));
    fireEvent.change(field('cep'), { target: { value: '01310100' } });
    await waitFor(() => expect(values()).toEqual({ cep: '01310-100', rua: 'Avenida Paulista' }));
    fireEvent.change(field('cep'), { target: { value: '99999999' } });
    await waitFor(() => expect(values()).toEqual({ cep: '99999-999', rua: '' }));
  });
});

describe('the fields of a form (native) while an upload holds it', () => {
  it('are all off', () => {
    render(form(<>{all}<Held /></>));
    expect(field('text')).toBeDisabled();
    expect(field('cep')).toBeDisabled();
    expect(screen.getByRole('combobox', { name: 'Unidade' })).toHaveAttribute('aria-disabled', 'true');
    expect(screen.getByRole('button', { name: /Categoria/ })).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(screen.getByTestId('total-form-field-toggle-item-kg'));
    expect(values()).toEqual({});
  });

  it.each(['light', 'dark'] as const)('keep the chosen option of ToggleField in the ink of its fill, %s theme', (mode) => {
    const theme = createUiTheme({ mode });
    render(form(<>{all}<Held /></>, { toggle: 'kg' }, NONE, theme));
    const chosen = screen.getByTestId('total-form-field-toggle-item-kg');
    expect(chosen).toHaveAttribute('aria-disabled', 'true');
    const { main, contrastText } = theme.palette.primary;
    expect(chosen).toHaveStyle({ backgroundColor: main });
    expect(screen.getByText('Quilo')).toHaveStyle({ color: contrastText });
  });
});

describe('an error of a field (native)', () => {
  const WRONG = { text: 'Informe o nome', select: 'Escolha a unidade', toggle: 'Escolha a venda' };

  it('is drawn under it, and a browser reads it with the field', async () => {
    render(form(all, NONE, WRONG));
    for (const [name, message] of Object.entries(WRONG)) {
      const drawn = await screen.findByTestId(`total-form-field-${name}-message`);
      expect(drawn).toHaveTextContent(message);
      expect(document.querySelector(`[aria-describedby="${drawn.id}"]`)).not.toBeNull();
    }
    expect(field('text')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('combobox', { name: 'Unidade' })).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByRole('group', { name: 'Venda' })).toHaveAttribute('aria-invalid', 'true');
  });

  it('is drawn by CategoryField and CepField themselves', async () => {
    render(form(all, NONE, { category: 'Escolha a categoria', cep: 'Informe o CEP' }));
    expect(await screen.findByText('Escolha a categoria')).toBeInTheDocument();
    expect(await screen.findByText('Informe o CEP')).toBeInTheDocument();
    expect(field('cep')).toHaveAttribute('aria-invalid', 'true');
  });

  it('is the hint a device says with each of the three, once', async () => {
    render(form(all, NONE, WRONG));
    await screen.findByTestId('total-form-field-text-message');
    expect(hintOf(InputModule, 'total-form-field-text')).toBe('Informe o nome');
    expect(hintOf(SelectModule, 'total-form-field-select')).toBe('Escolha a unidade');
    expect(hintOf(ToggleModule, 'total-form-field-toggle')).toBe('Escolha a venda');
  });

  it("comes after the caller's own words, and leaves them when it goes", async () => {
    render(form(
      <>
        <TextField name="text" inputProps={{ 'aria-describedby': 'help', accessibilityHint: 'Como no documento.' }} />
        <FormMessage id="help">Nome completo.</FormMessage>
      </>, NONE, { text: 'Informe o nome' },
    ));
    const drawn = await screen.findByTestId('total-form-field-text-message');
    expect(hintOf(InputModule, 'total-form-field-text')).toBe('Como no documento. Nome completo. Informe o nome');
    expect(field('text')).toHaveAttribute('aria-describedby', `help ${drawn.id}`);
    fireEvent.change(field('text'), { target: { value: 'Ana' } });
    expect(hintOf(InputModule, 'total-form-field-text')).toBe('Como no documento. Nome completo.');
    expect(field('text')).toHaveAttribute('aria-describedby', 'help');
  });

  it('wraps, and so does a long label', async () => {
    const long = 'Informe o nome completo do responsável pela loja como está no documento';
    render(form(<TextField name="text" label={long} />, NONE, { text: long }));
    await screen.findByTestId('total-form-field-text-message');
    for (const text of screen.getAllByText(long)) expect(getComputedStyle(text).whiteSpace).not.toBe('nowrap');
  });
});

describe('TextField (native)', () => {
  const typed = (inputProps: TextFieldProps['inputProps'], props: Partial<TextFieldProps> = {}): HTMLElement => {
    render(form(<TextField name="phone" label="Telefone" {...props} inputProps={inputProps} />));
    return field('phone');
  };

  it("puts the TextInput's own props on it", () => {
    const input = typed({ inputMode: 'tel', autoCapitalize: 'none', maxLength: 15, spellCheck: false, style: { letterSpacing: 2 } });
    expect(input).toHaveAttribute('inputmode', 'tel');
    expect(input).toHaveAttribute('autocapitalize', 'none');
    expect(input).toHaveAttribute('maxlength', '15');
    expect(input).toHaveAttribute('spellcheck', 'false');
    expect(getComputedStyle(input).letterSpacing).toBe('2px');
  });

  it('takes autoComplete, and the one in inputProps over it', () => {
    render(form(<><TextField name="a" autoComplete="off" /><TextField name="b" autoComplete="off" inputProps={{ autoComplete: 'tel' }} /></>));
    expect(field('a')).toHaveAttribute('autocomplete', 'off');
    expect(field('b')).toHaveAttribute('autocomplete', 'tel');
  });

  it('keeps what it owns when plain JS tries to replace it', () => {
    const onChangeText = vi.fn();
    const hostile = { testID: 'renamed', 'data-testid': 'renamed', id: 'other', value: 'x', defaultValue: 'x', placeholder: 'x', onChangeText } as TextFieldProps['inputProps'];
    const input = typed(hostile, { placeholder: '(11) 99999-0000' });
    expect(input).toHaveAttribute('id', 'phone');
    expect(input).toHaveValue('');
    expect(input).toHaveAttribute('placeholder', '(11) 99999-0000');
    fireEvent.change(input, { target: { value: '11' } });
    expect(input).toHaveValue('11');
    expect(onChangeText).not.toHaveBeenCalled();
  });

  it('hides a password', () => {
    expect(typed(undefined, { type: 'password' })).toHaveAttribute('type', 'password');
  });

  it('is focused by a press on its label, and called by it', async () => {
    typed(undefined);
    await waitFor(() => expect(screen.getByRole('textbox', { name: 'Telefone' })).toBe(field('phone')));
    fireEvent.click(screen.getByText('Telefone'));
    await waitFor(() => expect(field('phone')).toHaveFocus());
  });

  it("hands the caller's ref to the field, beside the form's own", () => {
    const ref = React.createRef<never>();
    typed({ ref });
    expect(ref.current).not.toBeNull();
  });
});

describe('SubmitButton on a device', () => {
  it('says the words describedBy names as its hint', async () => {
    render(form(<><FormMessage id="why">Falta o nome</FormMessage><SubmitButton describedBy="why">Enviar</SubmitButton></>));
    await waitFor(() => expect(hintOf(ButtonModule, 'total-form-submit')).toBe('Falta o nome'));
  });
});
