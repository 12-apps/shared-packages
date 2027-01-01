/**
 * Every word, line and tint of a field, read back from the page (FUT-8240): any brand, both modes, at the ratio the theme
 * declares (4.5 and 7), web and in every variant. A solved theme's colours are the ones asserted; nothing is a constant here.
 */
import { createTheme, rgbToHex, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { createUiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { clearStyles, FreshStyles } from '../../../layout/Box/__tests__/FreshStyles';
import { Select } from '../../Select/Select';
import { drawnColor } from '../../__tests__/drawn-color';
import { Input } from '../Input';

/** The words of a field at rest are the theme's own, whatever the brand: each mode and ratio takes another one. */
const CASES = [
  { mode: 'light', text: 4.5, primary: '#F8D7A8' },
  { mode: 'light', text: 7, primary: '#6366F1' },
  { mode: 'dark', text: 4.5, primary: '#1B263B' },
  { mode: 'dark', text: 7, primary: '#6366F1' },
] as const;

const FIELDS = {
  'an outlined Input': (tone: object) => <Input label="Street" helperText="Hint" placeholder="Type" {...tone} />,
  'a filled Input': (tone: object) => <Input variant="filled" label="Street" helperText="Hint" placeholder="Type" {...tone} />,
  'a glass Input': (tone: object) => <Input variant="glass" label="Street" helperText="Hint" placeholder="Type" {...tone} />,
  'a gradient Input': (tone: object) => <Input variant="gradient" label="Street" helperText="Hint" placeholder="Type" {...tone} />,
  'a Select': ({ error }: { error?: boolean }) => <Select label="Street" helperText="Hint" error={error} value="" options={[{ value: 'a', label: 'A' }]} />,
};

const words = () => [screen.getByText('Street', { selector: 'label' }), screen.getByText('Hint')];

/** The rule that inks this field's placeholder. jsdom matches no pseudo-element, so its host is matched by class. */
const placeholderRule = (): CSSStyleDeclaration => {
  const rules = Array.from(document.styleSheets)
    .flatMap((sheet) => Array.from(sheet.cssRules))
    .filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
  const found = rules.find(({ selectorText }) => /:not\(\.Mui-disabled\)::placeholder/.test(selectorText) && document.querySelectorAll(selectorText.split(' ')[0] ?? '').length > 0);
  if (!found) throw new Error('no rule inks the placeholder');
  return found.style;
};

/** Each case starts on an empty page: a rule left by an earlier one is read again by every later one. */
afterEach(clearStyles);

/** The worker answers the runner between tests; without a turn of its own it is reported as hung. */
afterEach(() => new Promise((done) => setTimeout(done)));

describe.each(Object.entries(FIELDS))('%s', (name, field) => {
  it.each(CASES)('writes its words in the solved inks: $primary, $mode, $text', ({ mode, text, primary }) => {
    const theme = createUiTheme({ brandPalette: solveBrandPalette({ primary, mode, contrast: { text } }) });
    const { palette } = theme;
    const mui = createTheme(muiThemeOptionsFrom(theme));
    const show = (tone: object) => <ThemeProvider theme={mui}>{field(tone)}</ThemeProvider>;
    const { rerender } = render(show({}), { wrapper: FreshStyles });
    const reads = (ink: string, role: string): void => {
      expect(ink).toBe(rgbToHex(role).toLowerCase());
      for (const ground of [palette.background.paper, palette.background.default]) expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(text);
    };
    for (const word of words()) reads(drawnColor(word), palette.text.secondary);
    const placeholder = placeholderRule();
    reads(rgbToHex(placeholder.color).toLowerCase(), palette.text.secondary);
    expect(placeholder.opacity).toBe('1');

    rerender(show({ error: true }));
    for (const word of words()) reads(drawnColor(word), palette.danger.ink ?? palette.danger.main);
    if (name === 'a Select') return;
    rerender(show({ tone: 'warning' }));
    for (const word of words()) reads(drawnColor(word), palette.warning.ink ?? palette.warning.main);
  });
});

it('leaves the words of a disabled field to MUI', () => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme()));
  render(<ThemeProvider theme={theme}><Input label="Street" helperText="Hint" disabled error /></ThemeProvider>, { wrapper: FreshStyles });
  for (const word of words()) expect(drawnColor(word)).toBe(rgbToHex(theme.palette.error.main).toLowerCase());
});
