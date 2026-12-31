/**
 * Inside a filled `Box` the fields that keep MUI's own edge on the page have one that reads on the fill, in every state
 * one can use, and a disabled one does not answer the pointer (FUT-8240).
 */
import { type Theme, ThemeProvider, createTheme } from '@mui/material/styles';
import { render } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { EN_US_PHONE_INPUT_COPY } from '../../../en-US';
import { PT_BR_ADDRESS_AUTOCOMPLETE_COPY, PT_BR_AUTOCOMPLETE_COPY } from '../../../pt-BR';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { paintedOver } from '../../../tokens/hold-contrast';
import { rem } from '../../../tokens/relative';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { AddressAutocomplete } from '../AddressAutocomplete';
import { Autocomplete } from '../Autocomplete';
import { Input } from '../Input/Input';
import { InputOTP } from '../InputOTP';
import { PhoneInput } from '../PhoneInput';

const FIELDS = {
  PhoneInput: <PhoneInput copy={EN_US_PHONE_INPUT_COPY} />,
  AddressAutocomplete: <AddressAutocomplete googleMapsApiKey="" copy={PT_BR_ADDRESS_AUTOCOMPLETE_COPY} onSelect={() => undefined} />,
  Autocomplete: <Autocomplete copy={PT_BR_AUTOCOMPLETE_COPY} suggestions={['A']} inputAriaLabel="Name" value="" onChange={() => undefined} />,
  InputOTP: <InputOTP length={1} />,
  'InputOTP glass': <InputOTP length={1} glass />,
};
type Field = keyof typeof FIELDS;
const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  [4.5, 7].flatMap((text) =>
    ['#1B263B', '#F8D7A8', '#00C853'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).map((bg) => ({ mode, text, primary, bg }))),
  ),
);

const themeOf = (mode: 'light' | 'dark', primary = '#1B263B', text = 4.5): Theme =>
  Object.assign(createTheme(muiThemeOptionsFrom({ ...createUiTheme({ mode, palette: { primary } }), contrast: { text } })), { contrast: { text } });

/** The rules our own styles write on the parts of the field's root, by the rest of the selector, in order. */
function draw(field: React.ReactElement, theme: Theme, bg?: 'primary' | 'success' | 'inverse', root = '.MuiOutlinedInput-root') {
  const { container, unmount } = render(<ThemeProvider theme={theme}>{bg ? <Box bg={bg} dataTestId="fill">{field}</Box> : field}</ThemeProvider>);
  const drawn = container.querySelector(root);
  const rules = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .flatMap(({ selectorText, style }) =>
      selectorText.split(',').flatMap((one) => {
        const [owner = '', part] = one.trim().split(` ${root}`);
        return part !== undefined && /^\.[\w-]+$/.test(owner) && drawn?.closest(owner) ? [{ part, style }] : [];
      }),
    );
  const box = container.querySelector('[data-testid="fill"]');
  const fill = box ? (paintedOver([getComputedStyle(box).backgroundColor], [theme.palette.background.paper])[0] ?? '') : '';
  unmount();
  const written = (part: string, property: string): string => rules.filter((rule) => rule.part === part && rule.style.getPropertyValue(property) !== '').at(-1)?.style.getPropertyValue(property) ?? '';
  return { fill, parts: rules.map(({ part }) => part), written };
}

/** What the edge written for a part reads on the fill; a part with no rule is a fault of the test or of the field, never a pass. */
const read = ({ written, fill }: ReturnType<typeof draw>, part: string, property = 'border-color'): number => {
  // The resting edge of a glass one is written whole: `1px solid …`.
  const edge = written(part, property) || written(part, 'border').replace(/^.*? solid /, '');
  if (edge === '') throw new Error(`no ${property} is written for "${part}"`);
  return exactSeen(edge, fill);
};

/** The worker answers the runner between tests; without a turn of its own it is reported as hung. */
afterEach(() => new Promise((done) => setTimeout(done)));

const NAMES = Object.keys(FIELDS) as Field[];
const isOtp = (field: Field): boolean => field.startsWith('InputOTP');
const errorPart = (field: Field): string => (isOtp(field) ? '.Mui-error:not(.Mui-disabled) fieldset' : '.Mui-error fieldset');

describe.each(NAMES)('the edge of %s inside a filled Box', (field) => {
  it.each(CASES)('reads on the fill in every state: $bg, $mode, $primary at $text', ({ mode, text, primary, bg }) => {
    const theme = themeOf(mode, primary, text);
    const drawn = draw(FIELDS[field], theme, bg);
    for (const part of [' fieldset', ':hover fieldset', '.Mui-focused fieldset', errorPart(field)]) {
      expect(read(drawn, part), part).toBeGreaterThanOrEqual(2.995);
    }
    expect(drawn.written('.Mui-focused fieldset', 'border-width')).toBe(rem(theme, 2));
  });
});

describe.each(NAMES.filter((field) => !isOtp(field)))('%s', (field) => {
  it('does not answer the pointer while it is disabled inside a filled Box', () => {
    const { parts } = draw(FIELDS[field], themeOf('dark'), 'primary');
    // The two weigh the same, so the later one wins.
    expect(parts.lastIndexOf('.Mui-disabled fieldset')).toBeGreaterThan(parts.lastIndexOf(':hover fieldset'));
  });

  it('writes none of it on the page', () => {
    const states = draw(FIELDS[field], themeOf('dark')).parts.filter((name) => name.endsWith(' fieldset') && name !== ' fieldset');
    expect(states).toEqual([]);
  });
});

it('writes no edge of an InputOTP in error on the page, where MUI has one', () => {
  expect(draw(FIELDS.InputOTP, themeOf('dark')).parts).not.toContain(errorPart('InputOTP'));
});

describe('the line of an underline Input in error', () => {
  const line = <Input variant="underline" label="Name" error helperText="Wrong" />;
  const PART = '.Mui-error:not(.Mui-disabled)::before';

  it.each(CASES)('reads on the fill: $bg, $mode, $primary at $text', ({ mode, text, primary, bg }) => {
    expect(read(draw(line, themeOf(mode, primary, text), bg, '.MuiInputBase-root'), PART, 'border-bottom-color')).toBeGreaterThanOrEqual(2.995);
  });

  it('is the one MUI writes on the page', () => {
    expect(draw(line, themeOf('dark'), undefined, '.MuiInputBase-root').parts).not.toContain(PART);
  });
});
