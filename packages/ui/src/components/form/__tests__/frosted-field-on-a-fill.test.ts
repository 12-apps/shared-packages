/**
 * The pane of a frosted field (AddressAutocomplete, PhoneInput) and MUI's own `filled` grey give way inside a filled
 * `Box` only where no ink reads on both halves of the label, and so does the fill of a gradient one (FUT-8240).
 */
import { type CSSObject, type Theme, createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { writtenRule } from './written-rule';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
import { alpha } from '../../../tokens/color';
import { fieldLabelInk } from '../../../tokens/field-label';
import { paintedOver, rgbaValues, seenOver } from '../../../tokens/hold-contrast';
import { backOnPage } from '../../../tokens/page-around';
import { wordOnPaint } from '../../../tokens/painted-ground';
import { createUiTheme } from '../../../tokens/theme';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { muiFilledStyles, muiFilledTint } from '../focused-label';
import { fieldWordStyles, frostedMenuStyles, paintsOf } from '../frosted-field';
import { frostedCorners, frostedPaper } from '../frosted-paper';
import { fieldLook } from '../Input/Input.look.native';
import { disabledGround, gradientStops, INPUT_GRADIENT } from '../Input/Input.metrics';
import { fieldPaints, fieldTints, placeholderStyles } from '../Input/Input.styles';
import { underlineStyles } from '../Input/Input.underline';
import { countryWash, countryWords, paintedAs } from '../PhoneInput/PhoneInput.look';

const PRIMARIES = ['#6366F1', '#d8337b', '#1B263B', '#F8D7A8', '#00C853', '#818CF8', '#0F766E', '#B91C1C', '#F59E0B', '#7C3AED', '#0284C7', '#4B5563', '#EA580C', '#111827', '#84CC16'];
const AT = (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ mode, text })));

const STATES = ['rest', 'hover', 'focused'] as const;

/** What each field paints in its states, at rest, under the pointer and focused. */
const FIELDS = {
  frosted: (theme: Theme): string[][] => [frostedCorners(theme, 'rest'), frostedCorners(theme, 'hover'), [frostedPaper(theme)]],
  filled: (theme: Theme): string[][] => [[muiFilledTint(theme, 'rest')], [muiFilledTint(theme, 'hover')], [muiFilledTint(theme, 'rest')]],
  gradient: (theme: Theme): string[][] => STATES.map((state) => gradientStops(theme, state)),
};
const CASES = AT.flatMap((at) => (['frosted', 'filled', 'gradient'] as const).map((field) => ({ ...at, field })));

const boxes = ({ mode, text }: (typeof AT)[number]) =>
  PRIMARIES.flatMap((primary) => {
    const tokens = { ...createUiTheme({ mode, palette: { primary } }), contrast: { text } };
    const page: Theme = Object.assign(createTheme(muiThemeOptionsFrom(tokens)), { contrast: { text } });
    const { palette } = page;
    return [palette.primary.main, palette.success.main, palette.text.primary].map((typed) => {
      const fill = paintedOver([typed], [palette.background.paper])[0] ?? typed;
      return { name: `${primary} on ${fill}`, fill, page, theme: wordsAsTyped(page, fill), ui: wordsAsTyped(tokens, fill) };
    });
  });

const least = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
/** The most one ink reads on the fill and on every one of `tints` over it. */
const most = (fill: string, tints: readonly string[]): number => Math.max(...Object.values(ABSOLUTE_INK).map((ink) => least(ink, [fill, ...paintedOver(tints, [fill])])));
/** The same with `tints` as a screen may cut them too: what a field's own ink is held on. */
const mostSeen = (fill: string, tints: readonly string[]): number => Math.max(...Object.values(ABSOLUTE_INK).map((ink) => least(ink, [fill, ...seenOver(tints, [fill])])));

/** What a gradient field paints of a theme that is not solved, under the text of that theme: the two roles, seen through. */
const typedStops = ({ palette: { primary, secondary } }: Theme): string[][] => Object.values(INPUT_GRADIENT.fill).map((share) => [alpha(primary.main, share), alpha(secondary.main, share)]);

/** The stops of the gradient in each state, as each theme paints them. */
const stopsOf = (...themes: Theme[]) => STATES.map((state) => themes.map((one) => gradientStops(one, state).map(rgbaValues)));

describe.each(CASES)('a $field field inside a filled Box, by $mode at $text', (at) => {
  const drawn = FIELDS[at.field];
  const cases = boxes(at).map((one) => ({ ...one, givesWay: mostSeen(one.fill, drawn(one.page).flat()) < at.text }));
  const moved = cases.filter(({ givesWay }) => givesWay);

  it('paints what the theme has wherever an ink reads on both halves, and gives way nowhere else', () => {
    // Every dark gradient already leaves an ink that reads 4.5.
    expect(moved.length > 0).toBe(`${at.mode} ${at.text} ${at.field}` !== 'dark 4.5 gradient');
    expect(moved.length).toBeLessThan(cases.length);
    for (const one of cases) {
      if (one.givesWay) expect(most(one.fill, drawn(one.theme).flat()), one.name).toBeGreaterThanOrEqual(most(one.fill, drawn(one.page).flat()));
      else expect(drawn(one.theme), one.name).toEqual(drawn(one.page));
    }
  });

  it('leaves the focused label an ink that reads on both halves, or no lower than the paint of the theme where none can', () => {
    for (const { name, fill, page, theme } of cases) {
      const tint = drawn(theme)[2] ?? [];
      const number = most(fill, []) < at.text ? most(fill, drawn(page).flat()) : at.text;
      expect(least(fieldLabelInk(theme, tint), [fill, ...paintedOver(tint, [fill])]), name).toBeGreaterThanOrEqual(number - 0.005);
    }
  });

  it('never takes the value under the number and lower than the paint of the theme does', () => {
    for (const { name, fill, page, theme } of cases) {
      const own = (at.field === 'gradient' ? typedStops(page) : drawn(page)).map((tints) => paintedOver(tints, [fill]));
      const { white, black } = ABSOLUTE_INK;
      const absolute = least(white, own.flat()) > least(black, own.flat()) ? white : black;
      const typed = at.field === 'gradient' ? page.palette.text.primary : absolute;
      const value = wordOnPaint(theme, theme.palette.text.primary, at.field === 'gradient' ? fieldPaints(theme, 'gradient') : paintsOf(theme, at.field));
      drawn(theme).forEach((tints, state) => expect(least(value, paintedOver(tints, [fill])), name).toBeGreaterThanOrEqual(Math.min(at.text, least(typed, own[state] ?? [])) - 0.005));
    }
  });
});

describe.each(AT)('by $mode at $text', (at) => {
  it('a frosted pane that gives way is less of the same paper, and its menu keeps all of it', () => {
    for (const { name, page, theme } of boxes(at)) {
      const [own, given] = [page, theme].map((one) => rgbaValues(frostedPaper(one)));
      expect(given?.slice(0, 3), name).toEqual(own?.slice(0, 3));
      expect(given?.[3] ?? 1, name).toBeLessThanOrEqual(1);
      expect(frostedMenuStyles(theme).background, name).toBe(frostedMenuStyles(page).background);
    }
  });

  it('a gradient field that gives way keeps the two hues of its fill, in one part, on web and native alike', () => {
    for (const { name, page, theme, ui } of boxes(at)) {
      const parts = stopsOf(page, theme).flatMap(([own, given]) => {
        expect(given?.map((stop) => stop.slice(0, 3)), name).toEqual(own?.map((stop) => stop.slice(0, 3)));
        return (given ?? []).map((stop, end) => (stop[3] ?? 1) / (own?.[end]?.[3] ?? 1));
      });
      expect(Math.max(...parts) - Math.min(...parts), name).toBeLessThan(0.02);
      if (at.text === 4.5) expect(Math.min(...parts), name).toBeGreaterThan(0);
      for (const focused of [false, true]) {
        expect(fieldLook(ui, 'gradient', 'md', { focused, error: false, disabled: false }).box.backgroundColor, name).toBe(gradientStops(theme, focused ? 'focused' : 'rest')[0]);
      }
    }
  });

  it.each([['frosted', ['& .MuiOutlinedInput-root.Mui-error:not(.Mui-disabled)']], ['outlined', ['& .MuiOutlinedInput-root', '&.Mui-error fieldset']]])('marks a %s field in error with a tone of the role that stands out on both sides of the edge', (field, steps) => {
    const written = (theme: Theme): CSSObject => steps.reduce<CSSObject>(writtenRule as (rules: CSSObject, part: string) => CSSObject, Object.assign({}, ...fieldWordStyles(theme, field)) as CSSObject);
    for (const { name, fill, page, theme } of boxes(at)) {
      expect(() => written(page), name).toThrow('no rule');
      const edge = String(written(theme).borderColor);
      const inside = paintsOf(theme, field).flat();
      expect(least(edge, [fill, ...paintedOver(inside, [fill])]), name).toBeGreaterThanOrEqual(2.995);
      const [red = 0, green = 0] = rgbaValues(edge);
      expect(red, name).toBeGreaterThan(green);
    }
  });

  it('writes the grey of a filled field only where it gives way', () => {
    for (const { name, page, theme } of boxes(at)) {
      expect(muiFilledStyles(page)).toEqual({});
      const [rest, hover] = (['rest', 'hover'] as const).map((state) => muiFilledTint(theme, state));
      const written = { '& .MuiFilledInput-root': { backgroundColor: rest, '&:hover': { backgroundColor: hover }, '&.Mui-focused': { backgroundColor: rest }, '&.Mui-disabled': expect.anything() } };
      expect(muiFilledStyles(theme), name).toEqual(rest === muiFilledTint(page, 'rest') ? {} : written);
      expect(fieldWordStyles(theme, 'filled')[0], name).toEqual(muiFilledStyles(theme));
    }
  });

  it.each(['outlined', 'filled', 'glass'] as const)('reads the country of a %s phone with the pointer over it and without', (variant) => {
    const field = paintedAs(variant);
    for (const { name, fill, page, theme } of boxes(at)) {
      const over = (one: Theme): string[] => {
        const rest = paintsOf(one, field).reduce<readonly string[]>((under, layer) => paintedOver([layer].flat(), under), [fill]);
        return [...rest, ...paintedOver([countryWash(one, field)], rest)];
      };
      const words = countryWords(theme, field)['.MuiInputBase-root:not(.Mui-disabled) &'] as { color: string };
      const own = Math.max(...Object.values(ABSOLUTE_INK).map((ink) => least(ink, over(page))));
      expect(least(words.color, over(theme)), name).toBeGreaterThanOrEqual(Math.min(at.text, own) - 0.005);
    }
  });
});

/** The two fields with an underline, and what each paints in its states. */
const UNDERLINED = {
  Input: (theme: Theme): string[][] => STATES.map((state) => [...fieldTints(theme, 'filled', state)]),
  'phone or address': FIELDS.filled,
};
const linesOf = (theme: Theme, field: keyof typeof UNDERLINED): CSSObject => {
  if (field === 'phone or address') return (Object.assign({}, ...fieldWordStyles(theme, 'filled').slice(1)) as Record<string, CSSObject>)['& .MuiFilledInput-root'] ?? {};
  const [rest = [], hover = [], focused = []] = UNDERLINED.Input(theme);
  return underlineStyles(theme, { tints: (state) => ({ rest, hover, focused })[state], disabled: disabledGround(theme, 'filled') }) as CSSObject;
};
const LINES = { rest: '&::before', hover: '&:hover:not(.Mui-disabled, .Mui-error)::before', focused: '&::after' };
/** What each line reads against the fill and against the field. */
const readLines = (theme: Theme, field: keyof typeof UNDERLINED, fill: string): [string, number][] => {
  const lines = linesOf(theme, field);
  const drawn = UNDERLINED[field](theme);
  const read = (key: string, tints: string[]): number => least(String(writtenRule(lines, key).borderBottomColor), [fill, ...paintedOver(tints, [fill])]);
  return [...STATES.map((state, i): [string, number] => [state, read(LINES[state], drawn[i] ?? [])]), ['error', read('&.Mui-error::before, &.Mui-error::after', drawn.flat())]];
};

describe.each(AT.flatMap((at) => (['Input', 'phone or address'] as const).map((field) => ({ ...at, field }))))('the underline of a filled $field, by $mode at $text', ({ field, ...at }) => {
  it('stands out on the fill and on the field in each state', () => {
    for (const { name, fill, theme } of boxes(at)) {
      for (const [state, ratio] of readLines(theme, field, fill)) expect(ratio, `${name} ${state}`).toBeGreaterThanOrEqual(2.995);
    }
  });

  it('is left to MUI on the page', () => {
    for (const { page } of boxes(at)) expect(linesOf(page, field)).toEqual({});
  });
});

describe.each(AT)('the icon beside the value of a field nobody disabled, by $mode at $text', (at) => {
  const ICONS = [
    '& .MuiInputBase-root:not(.Mui-disabled) > .MuiInputAdornment-root',
    '& .MuiInputAdornment-root > .MuiIconButton-root:not(.Mui-disabled, [class*="MuiIconButton-color"])',
    '& .MuiAutocomplete-clearIndicator:not(.Mui-disabled)',
    '& .MuiAutocomplete-popupIndicator:not(.Mui-disabled)',
  ];
  /** The one rule a field writes where every ink of the theme already reads: MUI fades a placeholder. */
  const FADED = '& .MuiInputBase-input:not(.Mui-disabled)::placeholder';

  it.each(['frosted', 'filled', 'glass', 'gradient'] as const)('stands out on what a %s field paints, and is the one of the theme on the page', (field) => {
    for (const { name, fill, page, theme } of boxes(at)) {
      const paints = (one: Theme) => (field === 'glass' || field === 'gradient' ? fieldPaints(one, field) : paintsOf(one, field));
      expect(Object.keys(placeholderStyles(page, paints(page))), name).toEqual([FADED]);
      const written = placeholderStyles(theme, paints(theme));
      const inkOf = (icon: string): string => (Object.keys(written).join() === FADED ? theme.palette.action.active : String(writtenRule(written, icon).color));
      const under = paints(theme).reduce<readonly string[]>((below, layer) => paintedOver([layer].flat(), below), [fill]);
      for (const icon of ICONS) expect(least(inkOf(icon), under), `${name} ${icon}`).toBeGreaterThanOrEqual(2.995);
    }
  });
});

it('is the paint of the theme on the page', () => {
  const page = createTheme(muiThemeOptionsFrom(createUiTheme()));
  for (const drawn of Object.values(FIELDS)) expect(drawn(page)).toEqual(drawn(backOnPage(page)));
  expect(rgbaValues(frostedPaper(page))[3] ?? 1).toBe(1);
});
