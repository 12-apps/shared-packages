/**
 * A disabled field inside a filled `Box` paints the tint its rest state gave way to, so it does not stand out among the
 * fields one can use, and every ink of it reads there what the theme's own did on the theme's own tint (FUT-8240).
 */
import { type CSSObject, type Theme, createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { writtenRule } from './written-rule';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { alpha } from '../../../tokens/color';
import { type DisabledGround, disabledFieldTints } from '../../../tokens/disabled-field';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { muiFilledStyles } from '../focused-label';
import { disabledGroundOf, frostedFieldStyles } from '../frosted-field';
import { adornmentInk, disabledMark, fieldLook } from '../Input/Input.look.native';
import { webDisabledGround } from '../Input/Input.disabled-ground';
import { disabledGround, PLACEHOLDER_OPACITY } from '../Input/Input.metrics';
import { disabledWordStyles, filledStyles, inputBaseStyles } from '../Input/Input.styles';
import { disabledGradient, gradientFill } from '../Input/gradient-fill';
import { validityInk } from '../PhoneInput/PhoneInput.look';

const PRIMARIES = ['#6366F1', '#d8337b', '#1B263B', '#F8D7A8', '#00C853', '#818CF8', '#0F766E', '#B91C1C', '#F59E0B', '#7C3AED', '#0284C7', '#4B5563', '#EA580C', '#111827', '#84CC16'];

/** What each field lies on while disabled, and what its styles write there. */
const FIELDS = {
  glass: { ground: (theme: Theme) => disabledGround(theme, 'glass'), written: (theme: Theme) => inputBaseStyles(theme, 'glass') },
  filled: { ground: (theme: Theme) => webDisabledGround(theme, 'filled'), written: (theme: Theme) => filledStyles(theme) },
  gradient: { ground: (theme: Theme) => disabledGround(theme, 'gradient'), written: (theme: Theme): CSSObject => ({ backgroundImage: gradientFill(theme, 'rest'), ...disabledGradient(theme) }) },
  frosted: { ground: (theme: Theme) => disabledGroundOf(theme, 'frosted'), written: (theme: Theme) => frostedFieldStyles(theme)['& .MuiOutlinedInput-root'] as CSSObject },
  'mui-filled': { ground: (theme: Theme) => disabledGroundOf(theme, 'filled'), written: (theme: Theme) => (muiFilledStyles(theme)['& .MuiFilledInput-root'] ?? {}) as CSSObject },
};
const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  [4.5, 7].flatMap((text) => (['glass', 'filled', 'gradient', 'frosted', 'mui-filled'] as const).map((field) => ({ mode, text, field }))));

/** The fills on which some disabled ink would read lower on the given tint: there the field keeps the theme's own. */
const KEEP: Record<string, string[]> = {
  'dark 7 frosted': ['#818CF8 on #818CF8'],
  'dark 7 gradient': ['#0F766E on #0F766E', '#B91C1C on #B91C1C', '#7C3AED on #7C3AED'],
};

const boxes = ({ mode, text }: Omit<(typeof CASES)[number], 'field'>) =>
  PRIMARIES.flatMap((primary) => {
    const page = { ...createUiTheme({ mode, palette: { primary } }), contrast: { text } };
    const web: Theme = Object.assign(createTheme(muiThemeOptionsFrom(page)), { contrast: { text } });
    return [page.palette.primary.main, page.palette.success.main, page.palette.text.primary].map((typed) => {
      const fill = paintedOver([typed], [page.palette.background.paper])[0] ?? typed;
      return { name: `${primary} on ${fill}`, fill, theme: wordsAsTyped(web, fill), ui: wordsAsTyped(page, fill) };
    });
  });

const least = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

/** Each ink a disabled field draws: what the theme has, what the styles write, the number it is held at, and whether it lies on the fill too. */
const inksOf = (theme: Theme, ground: DisabledGround): { part: string; own: string; drawn: string; at?: 'mark'; straddles?: boolean }[] => {
  const { text, action, mode } = theme.palette;
  const written = disabledWordStyles(theme, ground);
  // Where the tint did not give way nothing is written, and every part keeps the ink of the theme.
  const nothing = Object.keys(written).length === 0;
  const read = (selector: string, key: string, own: string): string => (nothing ? own : String(writtenRule(written, selector)[key]));
  const faded = alpha(text.disabled, Number(/[\d.]+(?=\)$)/.exec(text.disabled)?.[0] ?? 1) * PLACEHOLDER_OPACITY[mode]);
  return [
    { part: 'value', own: text.disabled, drawn: read('& .MuiInputBase-input.Mui-disabled', 'WebkitTextFillColor', text.disabled) },
    { part: 'placeholder', own: faded, drawn: nothing ? faded : String(writtenRule(writtenRule(written, '& .MuiInputBase-input.Mui-disabled') as CSSObject, '&::placeholder').WebkitTextFillColor) },
    { part: 'label', own: text.disabled, drawn: read('& .MuiInputLabel-root.Mui-disabled', 'color', text.disabled), straddles: true },
    { part: 'icon', own: action.active, drawn: read('& .Mui-disabled > .MuiInputAdornment-root', 'color', action.active) },
    { part: 'arrow', own: action.disabled, drawn: read('& .MuiSelect-icon.Mui-disabled', 'color', action.disabled), at: 'mark' },
    { part: 'edge', own: action.disabled, drawn: read('& .MuiOutlinedInput-root.Mui-disabled fieldset', 'borderColor', action.disabled), at: 'mark', straddles: true },
  ];
};

describe.each(CASES)('a disabled $field field inside a filled Box, by $mode at $text', ({ field, ...at }) => {
  const { ground, written } = FIELDS[field];
  const cases = boxes(at).map((one) => ({ ...one, ground: ground(one.theme) }));
  const moved = cases.filter((one) => one.ground.own.join() !== one.ground.given.join());
  const kept = moved.filter((one) => disabledFieldTints(one.theme, one.ground) === one.ground.own).map(({ name }) => name);
  const gaveWay = moved.filter(({ name }) => !new Set(kept).has(name));

  it('paints the tint of its rest state, but for the fills named here, where an ink would read lower on it', () => {
    // Every dark gradient already leaves an ink that reads 4.5.
    expect(moved.length > 0).toBe(`${at.mode} ${at.text} ${field}` !== 'dark 4.5 gradient');
    expect(kept).toEqual(KEEP[`${at.mode} ${at.text} ${field}`] ?? []);
    for (const one of gaveWay) {
      const [disabled, rest] = [written(one.theme)['&.Mui-disabled'], written(one.theme)] as Record<string, string>[];
      expect(disabled?.backgroundImage ?? disabled?.backgroundColor, one.name).toBe(rest?.backgroundImage ?? rest?.backgroundColor);
    }
  });

  it('reads no part of it lower than the theme did on its own tint', () => {
    for (const { name, fill, theme, ground: on } of moved) {
      for (const { part, own, drawn, at: as, straddles } of inksOf(theme, on)) {
        const number = as === 'mark' ? 3 : at.text;
        expect(least(drawn, paintedOver(disabledFieldTints(theme, on), [fill])), `${name} ${part}`).toBeGreaterThanOrEqual(Math.min(number, least(own, paintedOver(on.own, [fill]))));
        const [before, now] = [paintedOver(on.own, [fill]), paintedOver(disabledFieldTints(theme, on), [fill])];
        now.forEach((stop, at) => expect(least(drawn, [stop]), `${name} ${part} at stop ${at}`).toBeGreaterThanOrEqual(Math.min(number, least(own, before.slice(at, at + 1))) - 0.005));
        if (straddles) expect(least(drawn, [fill]), `${name} ${part} on the fill`).toBeGreaterThanOrEqual(Math.min(number, least(own, [fill])) - 0.005);
      }
    }
  });
});

describe.each(CASES.filter(({ field }) => field === 'glass' || field === 'filled' || field === 'gradient'))('native: a disabled $field field, by $mode at $text', ({ field, ...at }) => {
  const variant = field as 'glass' | 'filled' | 'gradient';

  it('paints the tint and the inks of the web', () => {
    for (const { name, fill, theme, ui } of boxes(at)) {
      const on = disabledGround(ui, variant);
      const look = fieldLook(ui, variant, 'md', { focused: false, error: false, disabled: true });
      expect(look.box.backgroundColor, name).toBe(disabledFieldTints(theme, disabledGround(theme, variant))[0]);
      const inks = Object.fromEntries(inksOf(theme, on).map(({ part, drawn }) => [part, drawn]));
      expect({ value: look.value.color, arrow: disabledMark(ui, variant, ui.palette.action.disabled) }, name).toEqual({ value: inks.value, arrow: inks.arrow });
      const quiet = adornmentInk(ui, variant, true);
      const own = least(ui.palette.text.secondary, paintedOver(on.own, [fill]));
      expect(least(quiet, paintedOver(disabledFieldTints(ui, on), [fill])), name).toBeGreaterThanOrEqual(Math.min(at.text, own));
    }
  });
});

it.each(['light', 'dark'] as const)('counts the words of a disabled filled field on the grey of MUI wherever its tint gave way, by %s', (mode) => {
  const grey = mode === 'light' ? 'rgba(0, 0, 0, 0.12)' : 'rgba(255, 255, 255, 0.12)';
  const grounds = [4.5, 7].flatMap((text) => boxes({ mode, text })).map(({ theme }) => ({ ours: disabledGround(theme, 'filled'), web: webDisabledGround(theme, 'filled') }));
  const gaveWay = grounds.filter(({ ours }) => ours.own.join() !== ours.given.join());
  expect(gaveWay.length).toBeGreaterThan(0);
  for (const { ours, web } of gaveWay) expect(web).toEqual({ own: [grey], given: ours.given });
});

// One case per mode and number: the 180 fills in one took 21 s of its 20 on a loaded runner.
it.each(CASES.filter(({ field }) => field === 'frosted'))('gives the icon of a disabled PhoneInput an ink that reads what the theme gave it, by $mode at $text', (at) => {
  for (const { name, fill, theme } of boxes(at)) {
    const on = disabledGroundOf(theme, 'frosted');
    for (const isValid of [true, false]) {
      const own = isValid ? theme.palette.success.main : theme.palette.text.secondary;
      const floor = Math.min(isValid ? 3 : 4.5, least(own, paintedOver(on.own, [fill])));
      expect(least(validityInk(theme, 'frosted', { isValid, disabled: true }), paintedOver(disabledFieldTints(theme, on), [fill])), name).toBeGreaterThanOrEqual(floor);
    }
  }
});
