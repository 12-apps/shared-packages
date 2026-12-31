/**
 * The pane of a frosted field (AddressAutocomplete, PhoneInput) and MUI's own `filled` grey give way inside a filled
 * `Box` only where no ink reads on both halves of the label, and so does the fill of a gradient one (FUT-8240).
 */
import { type Theme, createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { ABSOLUTE_INK } from '../../../tokens/absolute-ink.core';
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
import { gradientStops } from '../Input/Input.metrics';
import { fieldPaints } from '../Input/Input.styles';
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
      const own = drawn(page).map((tints) => paintedOver(tints, [fill]));
      const { white, black } = ABSOLUTE_INK;
      const typed = least(white, own.flat()) > least(black, own.flat()) ? white : black;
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

  it.each([['frosted', '& .MuiOutlinedInput-root.Mui-error:not(.Mui-disabled)'], ['outlined', '& .MuiOutlinedInput-root.Mui-error:not(.Mui-disabled) fieldset']])('marks a %s field in error with a tone of the role that stands out on both sides of the edge', (field, selector) => {
    const edgeOf = (theme: Theme): string | undefined => {
      const written = Object.assign({}, ...fieldWordStyles(theme, field)) as Record<string, { borderColor?: string } | undefined>;
      return written[selector]?.borderColor;
    };
    for (const { name, fill, page, theme } of boxes(at)) {
      expect(edgeOf(page), name).toBeUndefined();
      const edge = edgeOf(theme) ?? '';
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

it('is the paint of the theme on the page', () => {
  const page = createTheme(muiThemeOptionsFrom(createUiTheme()));
  for (const drawn of Object.values(FIELDS)) expect(drawn(page)).toEqual(drawn(backOnPage(page)));
  expect(rgbaValues(frostedPaper(page))[3] ?? 1).toBe(1);
});
