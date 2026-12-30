/**
 * THE FOCUSED LABEL (FUT-8240). MUI paints it in `primary.main`, a fill: the package's own indigo reads 4.47:1 as a
 * word on white. Every field that floats a label holds it at the contrast the theme declares, on what the field paints.
 */
import { ThemeProvider, createTheme, rgbToHex, type Theme, type ThemeOptions } from '@mui/material/styles';
import { fireEvent, render } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend } from '../../../tokens/color';
import { roleWord } from '../../../tokens/role-paint';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { drawnColor } from './drawn-color';
import { EN_US_DATA_VIEWS_COPY } from '../../../en-US.data-display';
import { DataViewsCopyProvider } from '../../data-display/DataViews/data-views-copy-context';
import { DayBoundInput } from '../../data-display/DataViews/data-views-day-input';
import { NumberBoundInput } from '../../data-display/DataViews/data-views-number-input';
import { RangePresets } from '../../data-display/DataViews/data-views-preset-chips';
import { AddressTextField } from '../AddressAutocomplete/AddressTextField';
import { Input } from '../Input/Input';
import { FILLED_WASH, INPUT_GRADIENT } from '../Input/Input.metrics';
import { Input as OutlinedInput } from '../Input/outlined';
import { EN_US_PHONE_INPUT_COPY as PHONE_COPY } from '../../../en-US.form';
import { PhoneInput } from '../PhoneInput/PhoneInput';
import { Select } from '../Select/Select';

const nothing = (): void => undefined;
const PRIMARIES = ['#6366F1', '#818CF8', '#F8D7A8', '#1B263B', '#00C853'];
const casesOf = (primaries: string[]) =>
  (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].flatMap((text) => primaries.map((primary) => ({ mode, text, primary }))));

/** `createUiTheme` takes no contrast of its own yet: a host declares it on the theme. */
const themeAt = ({ mode, text, primary }: { mode: 'light' | 'dark'; text: number; primary: string }) => {
  const ui = createUiTheme({ mode, palette: { primary } });
  return { ui, mui: Object.assign(createTheme(muiThemeOptionsFrom(ui)), { contrast: { text } }) };
};

/** The colour the label is painted in, its field focused by the keyboard or a click. */
function labelInk(field: ReactElement, theme: Theme): string {
  const { container, unmount } = render(<ThemeProvider theme={theme}>{field}</ThemeProvider>);
  fireEvent.focusIn(container.querySelector('input:not([aria-hidden]), [role="combobox"], select') as HTMLElement);
  const ink = drawnColor(container.querySelector('label.Mui-focused') as HTMLElement);
  unmount();
  return ink;
}

const options = [{ value: 'a', label: 'A' }];
const many = Array.from({ length: 8 }, (_, index) => ({ value: `${index}`, label: `${index}` }));

const FIELDS: Record<string, ReactElement> = {
  Input: <Input label="Street" />,
  'Input, outlined entry': <OutlinedInput label="Street" />,
  'Input glass': <Input variant="glass" label="Street" />,
  'Input underline': <Input variant="underline" label="Street" />,
  Select: <Select label="Street" options={options} />,
  'Select with search': <Select label="Street" options={many} />,
  PhoneInput: <PhoneInput copy={{ ...PHONE_COPY, label: 'Street' }} />,
  'PhoneInput glass': <PhoneInput variant="glass" copy={{ ...PHONE_COPY, label: 'Street' }} />,
  'address field': <AddressTextField addressVariant="outlined" label="Street" />,
  'address field, glass': <AddressTextField addressVariant="glass" label="Street" />,
  'day filter': <DayBoundInput label="Street" value="" onChange={nothing} testId="day" mask="dd/mm" />,
  'number filter': <NumberBoundInput label="Street" value={undefined} onChange={nothing} testId="number" />,
};

describe.each(Object.entries(FIELDS))('the focused label of %s', (_name, field) => {
  it.each(casesOf(PRIMARIES.slice(0, 3)))('reads at $text by $mode with $primary', ({ mode, text, primary }) => {
    const { ui, mui } = themeAt({ mode, text, primary });
    const ink = labelInk(field, mui);
    expect(exactSeen(ink, ui.palette.background.paper)).toBeGreaterThanOrEqual(text);
  });
});

describe('the focused label of the range presets, in a row too narrow for their chips', () => {
  afterEach(() => vi.unstubAllGlobals());

  it.each(casesOf(PRIMARIES.slice(0, 3)))('reads at $text by $mode with $primary', ({ mode, text, primary }) => {
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly report: (entries: { contentRect: { width: number } }[]) => void) {}
      observe(): void { this.report([{ contentRect: { width: 1 } }]); }
      disconnect(): void {}
    });
    const presets = many.map(({ value, label }) => ({ id: value, label, range: { min: value } }));
    const { ui, mui } = themeAt({ mode, text, primary });
    const field = (
      <DataViewsCopyProvider copy={EN_US_DATA_VIEWS_COPY}>
        <RangePresets presets={presets} value={{}} onChange={nothing} testId="range" />
      </DataViewsCopyProvider>
    );
    const ink = labelInk(field, mui);
    expect(exactSeen(ink, ui.palette.background.paper)).toBeGreaterThanOrEqual(text);
  });
});

describe('the focused label of a Select that paints the gradient', () => {
  it.each(casesOf(PRIMARIES))('reads at $text on both ends and off it by $mode with $primary', ({ mode, text, primary }) => {
    const { ui, mui } = themeAt({ mode, text, primary });
    const { background, secondary } = ui.palette;
    const ink = labelInk(<Select variant="gradient" label="Street" options={options} />, mui);
    const washed = [primary, secondary.main].map((stop) => blend(background.paper, stop, INPUT_GRADIENT.fill.focused));
    [background.paper, ...washed].forEach((ground) => expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(text));
  });
});

describe.each(['filled', 'gradient'] as const)('the focused label of an Input that paints a %s wash', (variant) => {
  it.each(casesOf(PRIMARIES))('reads at $text on the wash and off it by $mode with $primary', ({ mode, text, primary }) => {
    const { ui, mui } = themeAt({ mode, text, primary });
    const { background, action, secondary } = ui.palette;
    const ink = labelInk(<Input variant={variant} label="Street" />, mui);
    const washed = variant === 'filled'
      ? [blend(background.paper, action.hover, FILLED_WASH.focused)]
      : [primary, secondary.main].map((stop) => blend(background.paper, stop, INPUT_GRADIENT.fill.focused));
    [background.paper, ...washed].forEach((ground) => expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(text));
  });
});

describe.each<[string, ReactElement]>([
  ['PhoneInput', <PhoneInput key="phone" variant="filled" copy={{ ...PHONE_COPY, label: 'Street' }} />],
  ['address field', <AddressTextField key="address" addressVariant="filled" label="Street" />],
])("the focused label of a %s that keeps MUI's own filled grey", (_name, field) => {
  it.each(casesOf(PRIMARIES))('reads at $text on the grey and off it by $mode with $primary', ({ mode, text, primary }) => {
    const { ui, mui } = themeAt({ mode, text, primary });
    const { paper } = ui.palette.background;
    const ink = labelInk(field, mui);
    const grey = mode === 'light' ? blend(paper, '#000000', 0.06) : blend(paper, '#ffffff', 0.09);
    [paper, grey].forEach((ground) => expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(text));
  });
});

describe('what the focused label leaves alone', () => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme()));
  const hex = (color: string): string => rgbToHex(color).toLowerCase();

  it('keeps a primary that already reads, byte for byte', () => {
    expect(labelInk(<Input label="Street" />, createTheme({ palette: { primary: { main: '#123456' } } }))).toBe('#123456');
  });

  it('gives way to error and to the warning tone', () => {
    expect(labelInk(<Input label="Street" error />, theme)).toBe(hex(roleWord(theme.palette.error)));
    expect(labelInk(<Input label="Street" tone="warning" />, theme)).toBe(hex(roleWord(theme.palette.warning)));
  });

  const HOST = { color: '#123456' };
  const hostTheme = (components: ThemeOptions['components']): Theme =>
    createTheme(muiThemeOptionsFrom(createUiTheme()), { components });

  it.each(Object.entries(FIELDS))("keeps a host theme's own colour on %s", (_name, field) => {
    const root = { '&.Mui-focused': HOST };
    expect(labelInk(field, hostTheme({ MuiFormLabel: { styleOverrides: { root } } }))).toBe('#123456');
  });

  it.each<[string, ThemeOptions['components']]>([
    ['doubled', { MuiFormLabel: { styleOverrides: { root: { '&&.Mui-focused': HOST } } } }],
    ['on the input label', { MuiInputLabel: { styleOverrides: { root: { '&.Mui-focused': HOST } } } }],
    ['on its outlined slot', { MuiInputLabel: { styleOverrides: { outlined: { '&.Mui-focused': HOST } } } }],
    ['as a function', { MuiFormLabel: { styleOverrides: { root: () => ({ '&.Mui-focused': HOST }) } } }],
    ['as a list', { MuiFormLabel: { styleOverrides: { root: [{ '&.Mui-focused': HOST }] } } }],
    ['by the variant, in a function', { MuiInputLabel: { styleOverrides: { root: ({ ownerState }) => (ownerState.variant === 'outlined' ? { '&.Mui-focused': HOST } : {}) } } }],
    ['as a variant', { MuiInputLabel: { variants: [{ props: { variant: 'outlined' }, style: { '&.Mui-focused': HOST } }] } }],
    ['as a variant of an override', { MuiInputLabel: { styleOverrides: { root: { variants: [{ props: { variant: 'outlined' }, style: { '&.Mui-focused': HOST } }] } } } }],
    ['nested', { MuiTextField: { styleOverrides: { root: { '& label': { '&.Mui-focused': HOST } } } } }],
    ['on the text field', { MuiTextField: { styleOverrides: { root: { '& label.Mui-focused': HOST } } } }],
    ['on the form control', { MuiFormControl: { styleOverrides: { root: { '& .MuiInputLabel-root.Mui-focused': HOST } } } }],
  ])('keeps it when the theme states it %s', (_spelling, components) => {
    expect(labelInk(<Input label="Street" />, hostTheme(components))).toBe('#123456');
  });

  it.each<[string, ThemeOptions['components']]>([
    ['another part of the focus', { MuiTextField: { styleOverrides: { root: { '& .MuiOutlinedInput-root.Mui-focused': HOST } } } }],
    ['the label in error', { MuiInputLabel: { styleOverrides: { root: { '&.Mui-focused.Mui-error': HOST } } } }],
    ['the resting label', { MuiInputLabel: { styleOverrides: { root: HOST } } }],
  ])('still holds the label where the host states only %s', (_part, components) => {
    const theme = hostTheme(components);
    expect(labelInk(<Input label="Street" />, theme)).not.toBe('#123456');
    expect(exactSeen(labelInk(<Input label="Street" />, theme), theme.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
  });
});
