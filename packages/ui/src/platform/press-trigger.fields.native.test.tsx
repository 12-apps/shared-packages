/**
 * Every native field, and every control with a touch of its own, as the trigger of `HoverCard` and
 * `InteractiveTooltip`: a tap on it is its own, it keeps the focus, and nothing opens.
 */
import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { TextInput } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { layOut, type LaidOut } from './__tests__/laid-out';
import { HoverCard } from '../components/data-display/HoverCard/index.native';
import { InteractiveTooltip } from '../components/data-display/InteractiveTooltip/index.native';
import { AddressAutocomplete, AddressServicesProvider } from '../components/form/AddressAutocomplete/index.native';
import { mockAddressServices } from '../components/form/AddressAutocomplete/mock-services.native';
import { Autocomplete } from '../components/form/Autocomplete/index.native';
import { Calendar } from '../components/form/Calendar/index.native';
import { CategorySelect } from '../components/form/CategorySelect/index.native';
import { CepField } from '../components/form/CepField/index.native';
import { CommandInput } from '../components/form/Command/index.native';
import { CreatableSelect } from '../components/form/CreatableSelect/index.native';
import { DateRangePicker } from '../components/form/DateRangePicker/index.native';
import { Input } from '../components/form/Input/index.native';
import { Input as OutlinedInput } from '../components/form/Input/outlined/index.native';
import { InputOTP } from '../components/form/InputOTP/index.native';
import { NativeSelect } from '../components/form/NativeSelect/index.native';
import { NumberField } from '../components/form/NumberField/index.native';
import { PhoneInput } from '../components/form/PhoneInput/index.native';
import { SearchPalette } from '../components/form/SearchPalette/index.native';
import { Select } from '../components/form/Select/index.native';
import { MenuSelect } from '../components/form/Select/menu.native';
import { Slider } from '../components/form/Slider/index.native';
import { Textarea } from '../components/form/Textarea/index.native';
import { Fields, FormContainer } from '../components/form/total-form/index.native';
import { UploadButton } from '../components/form/UploadButton/index.native';
import { BoxInput } from '../components/layout/BoxInput/index.native';
import { MultiSelectDropdown } from '../components/layout/ContentToolbar/index.native';
import { TableFilter, TableFilterContext } from '../components/layout/TableFilter/index.native';
import {
  PT_BR_ADDRESS_AUTOCOMPLETE_COPY,
  PT_BR_AUTOCOMPLETE_COPY,
  PT_BR_CATEGORY_SELECT_COPY,
  PT_BR_CEP_FIELD_COPY,
  PT_BR_PHONE_INPUT_COPY,
  PT_BR_TABLE_FILTER_COPY,
  PT_BR_UPLOAD_BUTTON_COPY,
} from '../pt-BR';

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 568 }, { width: 200, height: 100 });
});
afterEach(() => layout.undo());

const PIECES: [name: string, draw: (child: React.ReactElement) => React.ReactElement][] = [
  ['HoverCard', (child) => <HoverCard testID="tip" loadingText="Carregando" trigger={child}>Dois pedidos</HoverCard>],
  ['InteractiveTooltip', (child) => <InteractiveTooltip testID="tip" hoverContent="95%" pinnedContent="Dois pedidos">{child}</InteractiveTooltip>],
];

// eslint-disable-next-line test-flakiness/no-element-removal-check -- it tells open from closed; a press is answered inside act.
const isOpen = (): boolean => screen.queryByTestId('tip-layer') !== null;

/** A finger on the element: down, the focus a browser then gives it, up, and the click. */
function tap(on: HTMLElement): void {
  fireEvent.mouseDown(on, { button: 0 });
  // eslint-disable-next-line test-flakiness/no-focus-check -- this gives the focus, it asserts none.
  on.focus();
  fireEvent.mouseUp(on, { button: 0 });
  fireEvent.click(on);
}

/** The box round it takes no press and is read as nothing: what is inside is all there is. */
function expectNoButtonRound(container: HTMLElement): void {
  const box = container.firstElementChild as HTMLElement;
  expect(box.hasAttribute('role')).toBe(false);
  expect(box.tagName).toBe('DIV');
  expect(box.hasAttribute('tabindex')).toBe(false);
  expect(box.hasAttribute('aria-expanded')).toBe(false);
  fireEvent.click(box);
  expect(isOpen()).toBe(false);
}

/** A type asks for this handler; a host in plain JavaScript may still leave it out. */
const none = undefined as never;

const OPTIONS = [{ value: 'a', label: 'Dinheiro' }, { value: 'b', label: 'Pix' }];
const FILTER = { copy: PT_BR_TABLE_FILTER_COPY, open: true, onOpenChange: vi.fn(), hasActiveFilters: false };
const FIELDS: [name: string, field: React.ReactElement][] = [
  ['Input with no handler', <Input key="i" label="Nome" />],
  ['Input with a value alone', <Input key="i" label="Nome" value="Ana" />],
  ['Input with onBlur', <Input key="i" label="Nome" onBlur={vi.fn()} />],
  ['Input with onSubmitEditing', <Input key="i" label="Nome" onSubmitEditing={vi.fn()} />],
  ['Input with onChange', <Input key="i" label="Nome" value="Ana" onChange={vi.fn()} />],
  ['the outlined Input', <OutlinedInput key="i" label="Nome" />],
  ['TextInput with no handler', <TextInput key="t" />],
  ['TextInput with a value alone', <TextInput key="t" value="Ana" />],
  ['TextInput with onBlur', <TextInput key="t" onBlur={vi.fn()} />],
  ['TextInput with onSubmitEditing', <TextInput key="t" onSubmitEditing={vi.fn()} />],
  ['TextInput with a role', <TextInput key="t" role="searchbox" />],
  ['Textarea', <Textarea key="a" label="Nota" />],
  ['BoxInput', <BoxInput key="b" />],
  ['InputOTP', <InputOTP key="o" length={4} />],
  ['CommandInput', <CommandInput key="c" />],
  ['NumberField', <NumberField key="n" label="Mesas" value={4} onChange={none} />],
  ['Autocomplete', <Autocomplete key="u" copy={PT_BR_AUTOCOMPLETE_COPY} value="" onChange={none} suggestions={[]} />],
  ['AddressAutocomplete', <AddressAutocomplete key="d" copy={PT_BR_ADDRESS_AUTOCOMPLETE_COPY} onSelect={vi.fn()} />],
  ['CepField', <CepField key="z" copy={PT_BR_CEP_FIELD_COPY} value="" onChange={none} />],
  ['CepField with onChange', <CepField key="z" copy={PT_BR_CEP_FIELD_COPY} value="01310-100" onChange={vi.fn()} />],
  ['CreatableSelect', <CreatableSelect key="v" options={OPTIONS} value={null} onChange={none} createOptionLabel={String} />],
  ['PhoneInput', <PhoneInput key="h" copy={PT_BR_PHONE_INPUT_COPY} />],
  ['TableFilter.Keyword', <TableFilter.Keyword key="k" value="" onChange={none} />],
  ['TableFilter.RangeField', <TableFilter.RangeField key="r" label="Total" value={{}} onChange={none} />],
  [
    'SearchPalette',
    <SearchPalette
      key="p" value="" onChange={none} items={[]} getKey={String} getPrimary={String} onSelect={vi.fn()}
      submitAllLabel={String} noResultsLabel="Nada" placeholder="Buscar"
    />,
  ],
];

describe.each(PIECES)('%s (native), round a field', (_piece, draw) => {
  it.each(FIELDS)('leaves a tap on %s to its typing: the focus stays and nothing opens', (_name, field) => {
    const { container } = render(
      <AddressServicesProvider services={mockAddressServices}>
        <TableFilterContext.Provider value={FILTER}>{draw(field)}</TableFilterContext.Provider>
      </AddressServicesProvider>,
    );
    const typed = container.querySelector<HTMLElement>('input, textarea')!;
    tap(typed);
    expect(isOpen()).toBe(false);
    // eslint-disable-next-line test-flakiness/no-focus-check -- the focus is the subject, given in the same turn.
    expect(document.activeElement).toBe(typed);
    expectNoButtonRound(container);
  });
});

describe.each(PIECES)('%s (native), round a control with a touch of its own', (_piece, draw) => {
  it.each([
    ['Select', <Select key="s" label="Forma" options={OPTIONS} />],
    ['NativeSelect', <NativeSelect key="n" aria-label="Forma" options={OPTIONS} value="a" onChange={none} />],
    ['MenuSelect', <MenuSelect key="m" label="Forma" options={OPTIONS} />],
  ])('leaves %s to open its list', (_name, control) => {
    const { container } = render(draw(control));
    tap(screen.getByRole('combobox'));
    expect(screen.getByText('Pix')).toBeTruthy();
    expect(isOpen()).toBe(false);
    expectNoButtonRound(container);
  });

  it('leaves a CategorySelect to open its panel', () => {
    const { container } = render(
      draw(
        <CategorySelect
          mode="single" copy={PT_BR_CATEGORY_SELECT_COPY} dataTestId="category" label="Categoria" value={null} onChange={none}
          options={[{ id: 'a', name: 'Bebidas' }]}
        />,
      ),
    );
    tap(screen.getByTestId('category-trigger'));
    expect(screen.getByText('Bebidas')).toBeTruthy();
    expect(isOpen()).toBe(false);
    expectNoButtonRound(container);
  });

  it('leaves a Slider its press, with nothing to tell of the change', () => {
    const press = vi.fn();
    const { container } = render(draw(<Slider value={20} aria-label="Volume" onPress={press} />));
    tap(screen.getByRole('slider'));
    expect(isOpen()).toBe(false);
    expectNoButtonRound(container);
  });

  it('leaves a Calendar its days', () => {
    const { container } = render(draw(<Calendar ariaLabel="Dia" />));
    tap(screen.getAllByText('15')[0]!);
    expect(isOpen()).toBe(false);
    expectNoButtonRound(container);
  });

  it('leaves a DateRangePicker its days', () => {
    const range = { from: '2026-08-05', to: '2026-08-12' };
    const now = new Date('2026-08-11T12:00:00.000Z');
    const { container } = render(draw(<DateRangePicker value={range} onChange={vi.fn()} now={now} timeZone="UTC" numberOfMonths={1} />));
    tap(screen.getAllByText('15')[0]!);
    expect(isOpen()).toBe(false);
    expectNoButtonRound(container);
  });
});

/** A field of a form says for itself that its touch is its own: the piece it is drawn with is out of the trigger's sight. */
describe.each(PIECES)('%s (native), round a field of a form', (_piece, draw) => {
  /** The view the form lays its children out in: the trigger's box is the first in it. */
  const drawInForm = (field: React.ReactElement): HTMLElement => {
    render(<FormContainer initialValues={{ cep: '', category: '', kind: '', name: '' }} onSubmit={vi.fn()}>{draw(field)}</FormContainer>);
    return screen.getByTestId('total-form').firstElementChild as HTMLElement;
  };

  it.each([
    ['TextField', <Fields.TextField key="t" name="name" label="Nome" />],
    ['CepField', <Fields.CepField key="z" name="cep" copy={PT_BR_CEP_FIELD_COPY} />],
  ])('leaves a tap on %s to its typing: the focus stays and nothing opens', (_name, field) => {
    const form = drawInForm(field);
    const typed = screen.getByRole('textbox');
    tap(typed);
    expect(isOpen()).toBe(false);
    // eslint-disable-next-line test-flakiness/no-focus-check -- the focus is the subject, given in the same turn.
    expect(document.activeElement).toBe(typed);
    expectNoButtonRound(form);
  });

  it('leaves SelectField to open its list', () => {
    const form = drawInForm(<Fields.SelectField name="kind" label="Forma" options={OPTIONS} />);
    tap(screen.getByRole('combobox'));
    expect(screen.getByText('Pix')).toBeTruthy();
    expect(isOpen()).toBe(false);
    expectNoButtonRound(form);
  });

  it('leaves CategoryField to open its panel', () => {
    const form = drawInForm(
      <Fields.CategoryField name="category" label="Categoria" copy={PT_BR_CATEGORY_SELECT_COPY} options={[{ id: 'a', name: 'Bebidas' }]} />,
    );
    tap(screen.getByTestId('total-form-field-category-trigger'));
    expect(screen.getByText('Bebidas')).toBeTruthy();
    expect(isOpen()).toBe(false);
    expectNoButtonRound(form);
  });

  it('leaves ToggleField its segments', () => {
    const form = drawInForm(<Fields.ToggleField name="kind" label="Forma" options={OPTIONS} />);
    const segment = screen.getByText('Pix').closest<HTMLElement>('[role="radio"], button')!;
    tap(segment);
    expect(segment.getAttribute('aria-checked') ?? segment.getAttribute('aria-pressed')).toBe('true');
    expect(isOpen()).toBe(false);
    expectNoButtonRound(form);
  });
});

/** These hide the press they take: it stays theirs. The notes say to put the layer on a label beside them. */
describe.each(PIECES)('%s (native), round a button of the package that hides its press', (_piece, draw) => {
  it('leaves an UploadButton to pick its files', () => {
    const pick = vi.fn(() => Promise.resolve([]));
    render(draw(<UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} testID="up" pickFiles={pick} onSelect={vi.fn()} />));
    tap(screen.getByText(PT_BR_UPLOAD_BUTTON_COPY.buttonLabel));
    expect(pick).toHaveBeenCalledTimes(1);
    expect(isOpen()).toBe(false);
  });

  it('leaves a MultiSelectDropdown to open its list', () => {
    render(
      draw(
        <MultiSelectDropdown
          data-testid="multi" label="Forma" options={OPTIONS} selected={new Set<string>()} onToggle={vi.fn()} onClear={vi.fn()}
          clearText="Limpar" clearLabel="Limpar" extraOptionsHeading="Mais"
        />,
      ),
    );
    tap(screen.getByTestId('multi'));
    expect(screen.getByText('Pix')).toBeTruthy();
    expect(isOpen()).toBe(false);
  });
});
