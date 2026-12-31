/**
 * Inside a filled `Box`, the parts that lay a wash of their own (a code's slot, the strength meter, the drop area, the
 * country of a phone, a busy field) read on that wash over the fill (FUT-8240): never both under the theme's number and
 * under what the colour the theme typed read there before.
 */
import { createTheme, type Theme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { paintsOf } from './frosted-field';
import { otpSlotSx } from './InputOTP/InputOTP.styles';
import { barPaint, containerPaint, dialPaint, requirementGround, requirementMark, stepPaint } from './PasswordStrength/PasswordStrength.look';
import { countryWash, countryWords, paintedAs, validityInk } from './PhoneInput/PhoneInput.look';
import { washed } from './UploadButton/UploadButton.look';
import { UPLOAD_TINT } from './UploadButton/UploadButton.metrics';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { exactSeen } from '../../tokens/__tests__/measure';
import { solveBrandPalette } from '../../tokens/brand-palette';
import { alpha } from '../../tokens/color';
import { glassOf } from '../../tokens/glass';
import { paintedOver } from '../../tokens/hold-contrast';
import { markOnPaint } from '../../tokens/painted-ground';
import { createUiTheme } from '../../tokens/theme';
import { wordsAsTyped } from '../layout/Box/box-colors';

const contrast = { text: 4.5 };
const cases = (['light', 'dark'] as const).flatMap((mode) =>
  ['#6366F1', '#2F8F83', '#1B263B'].flatMap((primary) =>
    (['primary', 'success', 'inverse'] as const).flatMap((fill) => [true, false].map((solved) => [mode, primary, fill, solved] as const)),
  ),
);

const setUp = (mode: 'light' | 'dark', primary: string, fillName: 'primary' | 'success' | 'inverse', solved: boolean) => {
  const page = createTheme(
    muiThemeOptionsFrom(
      createUiTheme(solved ? { mode, contrast, brandPalette: solveBrandPalette({ primary, secondary: '#0F766E', mode, contrast }) } : { mode, palette: { primary } }),
    ),
  );
  const { palette } = page;
  const fill = { primary: palette.primary.main, success: palette.success.main, inverse: palette.text.primary }[fillName];
  return { palette, paper: palette.background.paper, theme: wordsAsTyped(page, fill), around: paintedOver([fill], [palette.background.paper]) };
};

const worst = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
/** On no ground is `ink` both under `number` and under `typed`. */
const keeps = (ink: string, typed: string, grounds: readonly string[], number: number): void => {
  for (const ground of grounds) expect(exactSeen(ink, ground)).toBeGreaterThanOrEqual(Math.min(number, exactSeen(typed, ground)) - 0.005);
};
const colourAt = (style: unknown, ...keys: string[]): string => String(keys.reduce<unknown>((at, key) => (at as Record<string, unknown>)[key], style));

describe('a part with a wash of its own in a filled Box', () => {
  it.each(cases)('reads a slot of a code on its pane: %s, %s, %s, solved %s', (...given) => {
    const { palette, paper, theme, around } = setUp(...given);
    for (const glass of [true, false]) {
      const root = (otpSlotSx(theme, { glass }) as Record<string, unknown>)['& .MuiOutlinedInput-root'];
      const inside = glass ? paintedOver([alpha(paper, 0.1)], around) : around;
      keeps(colourAt(root, '&:not(.Mui-disabled)', 'color'), theme.palette.text.primary, inside, 4.5);
      for (const state of ['&:hover fieldset', '&.Mui-focused fieldset']) keeps(colourAt(root, state, 'borderColor'), palette.primary.main, [...around, ...inside], 3);
    }
  });

  it.each(cases)('reads the marks of the strength meter on its paper: %s, %s, %s, solved %s', (...given) => {
    const { palette, theme, around } = setUp(...given);
    const papered = paintedOver(containerPaint(theme).stops.map(glassOf), around);
    for (const paint of [barPaint, stepPaint]) {
      const { track, fill } = paint(theme, theme.palette.warning);
      keeps(fill, palette.warning.main, paintedOver([track], papered), 3);
    }
    const dial = dialPaint(theme, 50);
    keeps(dial.fill, palette.success.main, paintedOver([dial.track], papered), 3);
    keeps(requirementMark(theme, true), palette.success.main, paintedOver([requirementGround(theme, true)], papered), 3);
  });

  it.each(cases)('reads the drop area on its tint: %s, %s, %s, solved %s', (...given) => {
    const { palette, theme, around } = setUp(...given);
    for (const share of Object.values(UPLOAD_TINT)) {
      const look = washed(theme, share);
      const tint = paintedOver([String(look.backgroundColor)], around);
      // The label wrote in the ink of the Box before, which is not one for a tint that covers the fill.
      expect(worst(String(look.color), tint)).toBeGreaterThanOrEqual(4.5);
      expect(worst(colourAt(look, '& [data-quiet]', 'color'), tint)).toBeGreaterThanOrEqual(4.5);
      keeps(String(look.borderColor), palette.primary.main, [...around, ...tint], 3);
    }
  });

  it.each(cases)('reads the country and the mark of a phone on its field: %s, %s, %s, solved %s', (...given) => {
    const { palette, theme, around } = setUp(...given);
    for (const variant of ['outlined', 'filled', 'glass'] as const) {
      const field = paintedAs(variant);
      const rest = paintsOf(theme, field).reduce<readonly string[]>((under, layer) => paintedOver([layer].flat(), under), around);
      const washedOver = paintedOver([countryWash(theme, field)], rest);
      const words = countryWords(theme, field)['.MuiInputBase-root:not(.Mui-disabled) &'];
      const { primary, secondary } = theme.palette.text;
      keeps(colourAt(words, 'color'), primary, [...rest, ...washedOver], 4.5);
      keeps(colourAt(words, '& .MuiTypography-body2', 'color'), secondary, [...rest, ...washedOver], 4.5);
      keeps(validityInk(theme, field, { isValid: true }), palette.success.main, rest, 3);
      keeps(validityInk(theme, field, { isValid: false }), secondary, rest, 4.5);
    }
  });

  it.each(cases)('reads the spinner of a busy field: %s, %s, %s, solved %s', (...given) => {
    const { palette, theme, around } = setUp(...given);
    keeps(markOnPaint(theme, theme.palette.primary), palette.primary.main, around, 3);
  });
});

describe('the same parts on the page', () => {
  it('writes the country of a phone as the field does', () => {
    const page: Theme = createTheme(muiThemeOptionsFrom(createUiTheme()));
    expect(countryWords(page, 'outlined')).toEqual({});
  });
});
