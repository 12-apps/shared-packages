/**
 * THE FOCUSED LABEL (FUT-8240). MUI paints it in `primary.main`, a fill: the package's own indigo reads 4.47:1 as a
 * word on white. Every field that floats a label holds it at the contrast the theme declares, on what the field paints.
 */
import TextField from '@mui/material/TextField';
import { ThemeProvider, createTheme, rgbToHex, type Theme, type ThemeOptions } from '@mui/material/styles';
import { fireEvent, render } from '@testing-library/react';
import { cloneElement, type ReactElement } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { blend, decomposeColor } from '../../../tokens/color';
import { disabledFieldInk, disabledFieldTints } from '../../../tokens/disabled-field';
import { roleWord } from '../../../tokens/role-paint';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { drawnColor } from './drawn-color';
import { EN_US_DATA_VIEWS_COPY } from '../../../en-US.data-display';
import { DataViewsCopyProvider } from '../../data-display/DataViews/data-views-copy-context';
import { DayBoundInput } from '../../data-display/DataViews/data-views-day-input';
import { NumberBoundInput } from '../../data-display/DataViews/data-views-number-input';
import { RangePresets } from '../../data-display/DataViews/data-views-preset-chips';
import { Box } from '../../layout/Box/Box';
import { FreshStyles, clearStyles } from '../../layout/Box/__tests__/FreshStyles';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { AddressTextField } from '../AddressAutocomplete/AddressTextField';
import { muiFilledDisabled, muiFilledTint } from '../focused-label';
import { Input } from '../Input/Input';
import { muiDisabledGrey } from '../Input/Input.disabled-ground';
import { disabledGround, fadedInk, FILLED_WASH, INPUT_GRADIENT, PLACEHOLDER_OPACITY } from '../Input/Input.metrics';
import { Input as OutlinedInput } from '../Input/outlined';
import { EN_US_PHONE_INPUT_COPY as PHONE_COPY } from '../../../en-US.form';
import { PhoneInput } from '../PhoneInput/PhoneInput';
import { Select } from '../Select/Select';

const nothing = (): void => undefined;

// Each case starts on an empty page. A rule left by an earlier case is read again by every later one, by jsdom on each
// render and by `drawnColor` on each colour: with every theme of the file still in the page, the last cases ran for seconds each.
afterEach(clearStyles);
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
  const { container, unmount } = render(<FreshStyles><ThemeProvider theme={theme}>{field}</ThemeProvider></FreshStyles>);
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
    [paper, greyOn(paper, mode)].forEach((ground) => expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(text));
  });
});

/** The fields that paint opaque paper when focused, so their label stands half on it: judged on both halves below. */
const FROSTED = ['PhoneInput glass', 'address field, glass'];

/** The most one ink reaches on every ground at once: a brand's fill stays as typed, and a middle one leaves no room for 7. */
const best = (grounds: string[]): number => Math.max(...['#000', '#fff'].map((ink) => Math.min(...grounds.map((ground) => exactSeen(ink, ground)))));
/** MUI's own `filled` grey over an opaque ground, as MUI writes it. */
const greyOn = (ground: string, mode: 'light' | 'dark'): string => (mode === 'light' ? blend(ground, '#000000', 0.06) : blend(ground, '#ffffff', 0.09));

/** `top` as it shows over an opaque `under`. */
const shown = (top: string, under: string): string => {
  const [over, base] = [decomposeColor(top).values, decomposeColor(under).values];
  const share = over[3] ?? 1;
  return `rgb(${[0, 1, 2].map((i) => (over[i] ?? 0) * share + (base[i] ?? 0) * (1 - share)).join(', ')})`;
};

/**
 * What each field paints under the half of its label that lies in it, by the browser's own reading of the focused field.
 * jsdom's `getComputedStyle` takes the last rule written, whatever it weighs, and a Box writes its rule for the field before
 * MUI writes its own: the caller draws the field alone first, so that the heavier rule of the Box is also the later one.
 */
const drawnUnder = (field: ReactElement, theme: Theme): string[] => {
  const { container, unmount } = render(<FreshStyles><ThemeProvider theme={theme}>{field}</ThemeProvider></FreshStyles>);
  fireEvent.focusIn(container.querySelector('input:not([aria-hidden]), [role="combobox"]') as HTMLElement);
  const root = container.querySelector('.MuiInputBase-root.Mui-focused') as HTMLElement;
  const { backgroundColor, backgroundImage, background } = getComputedStyle(root);
  unmount();
  return `${background} ${backgroundImage} ${backgroundColor}`.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}\b/gi) ?? [];
};

describe.each<[string, ReactElement, boolean?]>([
  ...Object.entries(FIELDS).filter(([name]) => !FROSTED.includes(name)),
  ['PhoneInput filled', <PhoneInput key="phone" variant="filled" copy={{ ...PHONE_COPY, label: 'Street' }} />, true],
  ['address field, filled', <AddressTextField key="address" addressVariant="filled" label="Street" />, true],
])('the focused label of %s inside a filled Box', (_name, field, grey = false) => {
  it.each(casesOf(['#6366F1']))('reads at $text on what lies under it by $mode', ({ mode, text, primary }) => {
    const { ui, mui } = themeAt({ mode, text, primary });
    const fill = ui.palette.primary.main;
    const boxed = <Box bg="primary">{field}</Box>;
    labelInk(field, mui); // MUI's own rules first, as `drawnUnder` asks
    const grounds = [fill, ...(grey ? drawnUnder(boxed, mui).map((paint) => shown(paint, fill)) : [])];
    expect(new Set(grounds).size).toBe(grey ? 2 : 1);
    // The grey gives way on the fill, never to one that leaves the label less than MUI's own would.
    expect(best(grounds)).toBeGreaterThanOrEqual(grey ? best([fill, greyOn(fill, mode)]) : 0);
    const ink = labelInk(boxed, mui);
    grounds.forEach((ground) => expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(Math.min(text, best(grounds))));
  });
});

// The label straddles the edge of its field, so a filled Box is under one half of it and the field's own paint under the
// other. Where no ink reads on both, neither half may lose what `primary.main`, the label of a plain MUI field, reads there.
describe.each<[string, ReactElement]>([
  ['Input gradient', <Input key="input" variant="gradient" label="Street" />],
  ['Select gradient', <Select key="select" variant="gradient" label="Street" options={options} />],
  ...Object.entries(FIELDS).filter(([name]) => FROSTED.includes(name)),
])('the two halves of the focused label of %s inside a filled Box', (_name, field) => {
  const cases = (['light', 'dark'] as const).flatMap((mode) => (['typed', 'solved'] as const).flatMap((kind) => ['#6366F1', '#F8D7A8', '#1B263B'].map((primary) => ({ mode, kind, primary }))));
  it.each(cases)('lose nothing by $mode with a $kind $primary', ({ mode, kind, primary }) => {
    const ui = createUiTheme(kind === 'solved' ? { brandPalette: solveBrandPalette({ primary, secondary: '#0F766E', mode, contrast: { text: 4.5 } }) } : { mode, palette: { primary } });
    const theme = createTheme(muiThemeOptionsFrom(ui));
    const { palette } = theme;
    labelInk(field, theme); // MUI's own rules first, as `drawnUnder` asks
    for (const [bg, fill] of [['success', palette.success.main], ['inverse', palette.text.primary]] as const) {
      const boxed = <Box bg={bg}>{field}</Box>;
      const under = shown(fill, palette.background.paper);
      const inside = drawnUnder(boxed, theme).map((paint) => shown(paint, under));
      expect(inside).not.toEqual([]);
      const ink = labelInk(boxed, theme);
      for (const half of [under, ...inside]) expect(exactSeen(ink, half)).toBeGreaterThanOrEqual(Math.min(4.5, exactSeen(palette.primary.main, half)));
    }
  });
});

it.each(['light', 'dark'] as const)('writes a lifted floating label inside a filled Box as on the page, by %s', (mode) => {
  const { mui } = themeAt({ mode, text: 4.5, primary: '#818CF8' });
  const field = <Input floating label="Street" />;
  expect(labelInk(<Box bg="primary">{field}</Box>, mui)).toBe(labelInk(field, mui));
});

it.each(['light', 'dark'] as const)('counts the grey that MUI paints in a focused filled field, by %s', (mode) => {
  const { mui } = themeAt({ mode, text: 4.5, primary: '#6366F1' });
  const { container } = render(<ThemeProvider theme={mui}><AddressTextField addressVariant="filled" label="Street" /></ThemeProvider>);
  fireEvent.focusIn(container.querySelector('input') as HTMLElement);
  const painted = drawnColor(container.querySelector('.MuiFilledInput-root.Mui-focused') as HTMLElement, 'background-color');
  expect(painted).toBe(rgbToHex(muiFilledTint(mui, 'rest')).toLowerCase());
});

// MUI writes its grey after the Box writes its own, so only the weight of the Box's rule makes the grey give way.
it("outweighs MUI's grey with the one that gives way inside a filled Box, on a page that held neither", () => {
  const { mui } = themeAt({ mode: 'light', text: 4.5, primary: '#6366F1' });
  const inside = wordsAsTyped(mui, mui.palette.primary.main);
  const hex = (color = ''): string => rgbToHex(color).toLowerCase();
  const given = hex(muiFilledTint(inside, 'rest'));
  expect(given).not.toBe(hex(muiFilledTint(mui, 'rest')));
  const show = (state: object) => <ThemeProvider theme={mui}><Box bg="primary"><AddressTextField addressVariant="filled" label="Street" {...state} /></Box></ThemeProvider>;
  const { container, rerender } = render(show({}), { wrapper: FreshStyles });
  const drawn = (): string => drawnColor(container.querySelector('.MuiFilledInput-root') as HTMLElement, 'background-color');
  expect(drawn(), 'at rest').toBe(given);
  fireEvent.focusIn(container.querySelector('input') as HTMLElement);
  expect(container.querySelector('.MuiFilledInput-root.Mui-focused')).not.toBeNull();
  expect(drawn(), 'focused').toBe(given);
  rerender(show({ disabled: true }));
  expect(drawn(), 'disabled').toBe(hex(disabledFieldTints(inside, muiFilledDisabled(inside))[0]));
});

it.each(['light', 'dark'] as const)('lies a disabled Input of the filled look on the grey of MUI, the one its words are counted on, by %s', (mode) => {
  const { mui } = themeAt({ mode, text: 4.5, primary: '#6366F1' });
  const { container } = render(<ThemeProvider theme={mui}><Input variant="filled" label="Street" disabled /></ThemeProvider>);
  const painted = drawnColor(container.querySelector('.MuiFilledInput-root.Mui-disabled') as HTMLElement, 'background-color');
  expect(painted).toBe(rgbToHex(mode === 'light' ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.12)').toLowerCase());
  expect(rgbToHex(muiDisabledGrey(mui)).toLowerCase()).toBe(painted);
});

/** The last ink a style rule writes for the placeholder of a disabled field. */
const disabledPlaceholderInk = (field: HTMLElement): string | undefined =>
  Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .filter(({ selectorText }) => selectorText.endsWith('.Mui-disabled::placeholder'))
    .filter(({ selectorText }) => field.matches(selectorText.replace('::placeholder', '')))
    .map(({ style }) => style.getPropertyValue('-webkit-text-fill-color'))
    .filter(Boolean)
    .at(-1);

it('writes the placeholder of a disabled filled Input inside a filled Box for the grey of MUI', () => {
  const { mui } = themeAt({ mode: 'light', text: 4.5, primary: '#6366F1' });
  render(<ThemeProvider theme={mui}><Box bg="primary"><Input variant="filled" label="Street" placeholder="Main" disabled /></Box></ThemeProvider>);
  const field = document.querySelector('input') as HTMLElement;
  const drawn = disabledPlaceholderInk(field);
  const inside = wordsAsTyped(mui, mui.palette.primary.main);
  const ink = fadedInk(inside.palette.text.disabled, PLACEHOLDER_OPACITY.light);
  const { given } = disabledGround(inside, 'filled');
  expect(drawn).toBe(disabledFieldInk(inside, ink, { own: ['rgba(0, 0, 0, 0.12)'], given }));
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
    ['by the names of the text field and its label', { MuiTextField: { styleOverrides: { root: { '& label.MuiInputLabel-root': HOST } } } }],
    ['twice over, with no word of the focus', { MuiInputLabel: { styleOverrides: { root: { '&&': HOST } } } }],
    ['on the form control', { MuiFormControl: { styleOverrides: { root: { '& .MuiInputLabel-root.Mui-focused': HOST } } } }],
  ])('keeps it when the theme states it %s', (_spelling, components) => {
    expect(labelInk(<Input label="Street" />, hostTheme(components))).toBe('#123456');
  });

  it.each<[string, ReactElement]>([
    ["the label's own sx", <Input key="a" label="Street" InputLabelProps={{ sx: { '&.Mui-focused': HOST } }} />],
    ["the label's own sx, as a function", <Input key="b" label="Street" InputLabelProps={{ sx: () => ({ '&.Mui-focused': HOST }) }} />],
    ["the field's sx, by the label's name", <AddressTextField key="f" addressVariant="outlined" label="Street" sx={{ '& label.Mui-focused': HOST }} />],
    ["an address field's label sx", <AddressTextField key="d" addressVariant="outlined" label="Street" InputLabelProps={{ sx: { '&.Mui-focused': HOST } }} />],
    ["an address field's slot", <AddressTextField key="e" addressVariant="glass" label="Street" slotProps={{ inputLabel: { sx: { '&.Mui-focused': HOST } } }} />],
  ])('keeps the colour a caller states through %s', (_spelling, field) => {
    expect(labelInk(field, theme)).toBe('#123456');
  });

  it.each<[string, ReactElement, ReactElement]>([
    ['an address field', <AddressTextField key="a" addressVariant="outlined" label="Street" />, <AddressTextField key="b" addressVariant="outlined" label="Street" sx={{ '& .Mui-focused': HOST }} />],
    ['a plain TextField', <TextField key="a" label="Street" />, <TextField key="b" label="Street" sx={{ '& .Mui-focused': HOST }} />],
  ])("keeps the colour a caller states through the field's sx once the label is in the page, on %s", (_name, bare, field) => {
    // A bare `& .Mui-focused` weighs what the rule of the label does, so the later of the two wins. Alone it is the earlier.
    expect(labelInk(field, theme)).toBe(labelInk(bare, theme));
    clearStyles();
    labelInk(bare, theme);
    expect(labelInk(field, theme)).toBe('#123456');
  });

  it('keeps the role a caller names for the label', () => {
    expect(labelInk(<Input label="Street" InputLabelProps={{ color: 'secondary' }} />, theme)).toBe(hex(theme.palette.secondary.main));
    expect(labelInk(<AddressTextField addressVariant="outlined" label="Street" color="secondary" />, theme)).toBe(hex(theme.palette.secondary.main));
  });

  const SECOND = { defaultProps: { color: 'secondary' } } as const;
  it.each<[string, string, ThemeOptions['components']]>([
    ['MuiFormLabel', 'Input', { MuiFormLabel: SECOND }],
    ['MuiInputLabel', 'Input', { MuiInputLabel: SECOND }],
    ['MuiTextField', 'PhoneInput', { MuiTextField: SECOND }],
    ['MuiTextField', 'day filter', { MuiTextField: SECOND }],
    ['MuiFormControl', 'Select', { MuiFormControl: SECOND }],
  ])('keeps the role the theme gives %s by default, on %s', (_part, name, components) => {
    expect(labelInk(FIELDS[name] as ReactElement, hostTheme(components))).toBe(hex(theme.palette.secondary.main));
  });

  it("keeps a default sx of the host's label", () => {
    expect(labelInk(<Input label="Street" />, hostTheme({ MuiInputLabel: { defaultProps: { sx: { '&.Mui-focused': HOST } } } }))).toBe('#123456');
  });

  // The number filter takes no error.
  it.each(Object.entries(FIELDS).filter(([name]) => name !== 'number filter'))('leaves %s in the error colour whatever is stated for the focus', (_name, field) => {
    const stated = hostTheme({ MuiInputLabel: { styleOverrides: { root: { '&.Mui-focused:not(.Mui-error)': HOST } } } });
    const { container, unmount } = render(<ThemeProvider theme={stated}>{cloneElement(field, { error: true } as object)}</ThemeProvider>);
    fireEvent.focusIn(container.querySelector('input:not([aria-hidden]), [role="combobox"], select') as HTMLElement);
    expect(drawnColor(container.querySelector('label.Mui-focused.Mui-error') as HTMLElement)).toBe(hex(roleWord(theme.palette.error)));
    unmount();
  });

  it('writes a disabled label as MUI does', () => {
    const { container } = render(<ThemeProvider theme={theme}><Input label="Street" disabled /></ThemeProvider>);
    const plain = render(<ThemeProvider theme={theme}><TextField label="Street" disabled /></ThemeProvider>);
    expect(drawnColor(container.querySelector('label') as HTMLElement)).toBe(drawnColor(plain.container.querySelector('label') as HTMLElement));
  });

  it.each<[string, ThemeOptions['components']]>([
    ['another part of the focus', { MuiTextField: { styleOverrides: { root: { '& .MuiOutlinedInput-root.Mui-focused': HOST } } } }],
    ['the label in error', { MuiInputLabel: { styleOverrides: { root: { '&.Mui-focused.Mui-error': HOST } } } }],
    ['a size, in a function', { MuiInputLabel: { styleOverrides: { root: () => ({ fontSize: 15 }) } } }],
    ['the resting label', { MuiInputLabel: { styleOverrides: { root: HOST } } }],
  ])('still holds the label where the host states only %s', (_part, components) => {
    const theme = hostTheme(components);
    expect(labelInk(<Input label="Street" />, theme)).not.toBe('#123456');
    expect(exactSeen(labelInk(<Input label="Street" />, theme), theme.palette.background.paper)).toBeGreaterThanOrEqual(4.5);
  });
});
