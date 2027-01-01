/**
 * Inside a filled `Box`, what a field draws on what it paints itself: the placeholder on the frosted pane or on MUI's
 * `filled` grey, the value on the glass of a `Select`, the error under a `Label` and a dropzone with a file over it (FUT-8240).
 */
import { type Theme, ThemeProvider, createTheme } from '@mui/material/styles';
import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactElement } from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { drawnColor } from './drawn-color';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { EN_US_PHONE_INPUT_COPY } from '../../../en-US';
import { PT_BR_UPLOAD_BUTTON_COPY } from '../../../pt-BR';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box';
import { clearStyles, FreshStyles } from '../../layout/Box/__tests__/FreshStyles';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { AddressTextField } from '../AddressAutocomplete/AddressTextField';
import { muiFilledTint } from '../focused-label';
import { Label } from '../Label';
import { PhoneInput } from '../PhoneInput';
import { MenuSelect } from '../Select/Select.menu';
import { UploadButton } from '../UploadButton';

/** Each case starts on an empty page: a rule left by an earlier one is read again by every later one. */
afterEach(clearStyles);

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#1B263B', '#6366F1', '#C0392B', '#F8D7A8'].flatMap((primary) => (['primary', 'success', 'danger', 'inverse'] as const).map((bg) => ({ mode, primary, bg }))),
);
type Case = (typeof CASES)[number];

/** Draws `part` in the Box, and answers with the colour of its fill and what an ink reads on it under a `tint` the part paints. */
const draw = ({ mode, primary, bg }: Case, part: ReactElement, text = 4.5) => {
  const theme: Theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text } }) })));
  const { container } = render(<ThemeProvider theme={theme}><Box bg={bg} dataTestId="fill">{part}</Box></ThemeProvider>, { wrapper: FreshStyles });
  const [fill = ''] = paintedOver([getComputedStyle(screen.getByTestId('fill')).backgroundColor], [theme.palette.background.paper]);
  const reads = (ink: string, tints: readonly string[] = []): number => Math.min(...(tints.length ? paintedOver(tints, [fill]) : [fill]).map((ground) => exactSeen(ink, ground)));
  return { container, theme, fill, reads };
};

/** The last value the rules of `element` and of the wrappers around it write for `property`, on the selectors `named`. */
const written = (element: Element, named: RegExp, property: string): string => {
  const owners: string[] = [];
  for (let at: Element | null = element; at; at = at.parentElement) owners.push(...at.classList);
  const values = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule)
    .filter(({ selectorText }) => selectorText.split(',').some((one) => named.test(one.trim()) && owners.includes(/^\.([\w-]+)/.exec(one.trim())?.[1] ?? '')))
    .map(({ style }) => style.getPropertyValue(property))
    .filter(Boolean);
  const last = values.at(-1);
  if (last === undefined) throw new Error(`no rule writes the ${property} of ${named}`);
  return last;
};
const colours = (value: string): string[] => value.match(/rgba?\([^)]*\)|#[0-9a-f]{3,8}/gi) ?? [];

describe.each(CASES)('in a Box filled with $bg, $mode, $primary', (at) => {
  it.each([
    ['PhoneInput glass', <PhoneInput copy={EN_US_PHONE_INPUT_COPY} variant="glass" />, /^\.[\w-]+ \.MuiOutlinedInput-root$/],
    ['AddressTextField glass', <AddressTextField addressVariant="glass" placeholder="Hint" />, /^\.[\w-]+ \.MuiOutlinedInput-root$/],
  ] as const)('the placeholder of a %s reads on what the field paints', (_name, field, root) => {
    const { container, reads } = draw(at, field);
    const input = container.querySelector('input[placeholder]');
    if (!input) throw new Error('the field drew no input');
    const tints = colours(written(input, root, 'background') || '');
    expect(tints.length).toBeGreaterThan(0);
    expect(reads(written(input, /::placeholder$/, 'color'), tints)).toBeGreaterThanOrEqual(4.495);
  });

  it('the placeholder of a filled PhoneInput reads on the grey MUI paints', () => {
    const { container, theme, fill, reads } = draw(at, <PhoneInput copy={EN_US_PHONE_INPUT_COPY} variant="filled" />);
    const input = container.querySelector('.MuiFilledInput-root input[placeholder]');
    if (!input) throw new Error('the field drew no input');
    expect(reads(written(input, /::placeholder$/, 'color'), [muiFilledTint(wordsAsTyped(theme, fill), 'rest')])).toBeGreaterThanOrEqual(4.495);
  });

  it('the value of a glass Select reads on the glass it paints', () => {
    const { container, reads } = draw(at, <MenuSelect variant="glass" value="a" onChange={() => undefined} options={[{ value: 'a', label: 'One' }]} />);
    const value = screen.getByText('One');
    const root = container.querySelector('.MuiOutlinedInput-root');
    if (!root) throw new Error('the Select drew no field');
    expect(reads(drawnColor(value), colours(written(root, /^\.[\w-]+ \.MuiOutlinedInput-root$/, 'background-color')))).toBeGreaterThanOrEqual(4.495);
  });

  it('the line round a glass Select stands out from the fill and from its glass', () => {
    const { container, reads } = draw(at, <MenuSelect variant="glass" value="a" onChange={() => undefined} options={[{ value: 'a', label: 'One' }]} />);
    const root = container.querySelector('.MuiOutlinedInput-root');
    if (!root) throw new Error('the Select drew no field');
    const part = /^\.[\w-]+ \.MuiOutlinedInput-root$/;
    const [line = ''] = colours(written(root, part, 'border'));
    expect(Math.min(reads(line), reads(line, colours(written(root, part, 'background-color'))))).toBeGreaterThanOrEqual(2.995);
  });

  it('a dropzone with a file over it stands out from the fill, by its line or by the pane inside it', () => {
    const { reads } = draw(at, <UploadButton copy={PT_BR_UPLOAD_BUTTON_COPY} variant="dropzone" label="Send" onSelect={() => undefined} />);
    const area = screen.getByRole('button', { name: PT_BR_UPLOAD_BUTTON_COPY.dropzoneRole('Send') });
    fireEvent.dragEnter(area);
    const marks = [drawnColor(area, 'border-color'), drawnColor(area, 'background-color')].map((colour) => reads(colour));
    expect(Math.max(...marks)).toBeGreaterThanOrEqual(2.995);
  });

  it.each([4.5, 7])('the error under a Label takes the best its fill allows at %s', (text) => {
    const { fill, reads } = draw(at, <Label error helperText="Wrong">Name</Label>, text);
    const best = Math.max(...Object.values(ABSOLUTE_INK).map((ink) => exactSeen(ink, fill)));
    expect(reads(drawnColor(screen.getByText('Wrong')))).toBeGreaterThanOrEqual(Math.min(text, best) - 0.005);
  });
});
