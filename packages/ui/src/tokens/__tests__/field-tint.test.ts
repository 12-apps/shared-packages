/**
 * The tint of a field gives way inside a filled `Box` only where no ink reads on both halves of its label (FUT-8240).
 * The web reads the tint through `Input.styles` and native through `Input.look.native`: both are asked here.
 */
import { type CSSObject, type Theme, createTheme } from '@mui/material/styles/index.js';
import { describe, expect, it } from 'vitest';

import { exactSeen } from './measure';
import { fieldLook } from '../../components/form/Input/Input.look.native';
import { FILLED_WASH, INPUT_GLASS } from '../../components/form/Input/Input.metrics';
import { fieldPaints, fieldTints, filledStyles, inputBaseStyles } from '../../components/form/Input/Input.styles';
import { selectLook } from '../../components/form/Select/Select.look.native';
import { wordsAsTyped } from '../../components/layout/Box/box-colors';
import { muiThemeOptionsFrom } from '../../provider/mui-bridge';
import { ABSOLUTE_INK } from '../absolute-ink.core';
import { fieldLabelInk } from '../field-label';
import { glassOf } from '../glass';
import { paintedOver } from '../hold-contrast';
import { iconOnPaint, wordOnPaint } from '../painted-ground';
import { createUiTheme } from '../theme';

const PRIMARIES = ['#6366F1', '#d8337b', '#1B263B', '#F8D7A8', '#00C853', '#818CF8', '#0F766E', '#B91C1C', '#F59E0B', '#7C3AED', '#0284C7', '#4B5563', '#EA580C', '#111827', '#84CC16'];
const STATES = ['rest', 'hover', 'focused'] as const;
const CASES = (['glass', 'filled'] as const).flatMap((variant) => (['light', 'dark'] as const).flatMap((mode) => [4.5, 7].map((text) => ({ variant, mode, text }))));
type Variant = (typeof CASES)[number]['variant'];
const SHARES = { glass: INPUT_GLASS.background, filled: FILLED_WASH };
/** The colour of the theme a field of `variant` paints its tint of. */
const ownOf = (variant: Variant, { palette }: { palette: { background: { paper: string }; action: { hover: string } } }): string =>
  variant === 'glass' ? palette.background.paper : palette.action.hover;

/** `color` as the tint of a field of `variant`, in each of its states. */
const tintsOf = (variant: Variant, color: string): string[] => STATES.map((state) => glassOf({ color, share: SHARES[variant][state] }));

/** Every fill a `Box` lays under a field in one mode, with the theme it hands on, on the web and on native. */
const filled = ({ variant, mode, text }: (typeof CASES)[number]) =>
  PRIMARIES.flatMap((primary) => {
    const page = { ...createUiTheme({ mode, palette: { primary } }), contrast: { text } };
    const web = Object.assign(createTheme(muiThemeOptionsFrom(page)), { contrast: { text } });
    const { palette } = page;
    return [palette.primary.main, palette.success.main, palette.text.primary].map((typed) => {
      const fill = paintedOver([typed], [palette.background.paper])[0] ?? typed;
      return { name: `${primary} on ${fill}`, fill, own: tintsOf(variant, ownOf(variant, page)), ui: wordsAsTyped(page, fill), mui: wordsAsTyped(web, fill) };
    });
  });

/** The most one ink reads on the fill and on every one of `tints` over it. */
const most = (fill: string, tints: readonly string[]): number =>
  Math.max(...Object.values(ABSOLUTE_INK).map((ink) => Math.min(...[fill, ...paintedOver(tints, [fill])].map((ground) => exactSeen(ink, ground)))));
const drawnBy = (variant: Variant) => ({ mui }: { mui: Theme }): string[] => STATES.flatMap((state) => fieldTints(mui, variant, state));

describe.each(CASES)('the tint of a $variant field inside a filled Box, by $mode at $text', (at) => {
  const { variant } = at;
  const drawn = drawnBy(variant);
  const cases = filled(at);

  it('is the colour of the theme wherever an ink reads on both halves, and gives way nowhere else', () => {
    const moved = cases.filter(({ fill, own }) => most(fill, own) < at.text);
    expect(moved.length).toBeGreaterThan(0);
    expect(moved.length).toBeLessThan(cases.length);
    for (const one of cases) {
      if (moved.includes(one)) expect(most(one.fill, drawn(one)), one.name).toBeGreaterThanOrEqual(most(one.fill, one.own));
      else expect(drawn(one), one.name).toEqual(one.own);
    }
  });

  it('leaves the focused label an ink that reads on both halves, or no lower than the colour of the theme does where none can', () => {
    for (const { name, fill, own, mui } of cases) {
      const tint = fieldTints(mui, variant, 'focused');
      const ink = fieldLabelInk(mui, tint);
      const least = most(fill, []) < at.text ? most(fill, own) : at.text;
      for (const half of [fill, ...paintedOver(tint, [fill])]) expect(exactSeen(ink, half), name).toBeGreaterThanOrEqual(least - 0.005);
    }
  });

  it('never takes the value on the tint under the number and lower than the colour of the theme does', () => {
    const least = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
    for (const { name, fill, own, mui } of cases) {
      const typedOn = own.map((tint) => paintedOver([tint], [fill]));
      const { white, black } = ABSOLUTE_INK;
      const typed = least(white, typedOn.flat()) > least(black, typedOn.flat()) ? white : black;
      const value = wordOnPaint(mui, mui.palette.text.primary, fieldPaints(mui, variant));
      drawn({ mui }).forEach((tint, state) =>
        expect(least(value, paintedOver([tint], [fill])), name).toBeGreaterThanOrEqual(Math.min(at.text, least(typed, typedOn[state] ?? [])) - 0.005));
    }
  });

  it('keeps the tint of the theme under a disabled field, on the web and on native', () => {
    for (const one of cases) {
      const web: CSSObject = variant === 'glass' ? inputBaseStyles(one.mui, 'glass') : filledStyles(one.mui);
      const moved = drawn(one)[0] !== one.own[0];
      expect(web['&.Mui-disabled'], one.name).toEqual(moved ? { backgroundColor: one.own[0] } : undefined);
      expect(fieldLook(one.ui, variant, 'md', { focused: false, error: false, disabled: true }).box.backgroundColor, one.name).toBe(one.own[0]);
    }
  });

  it('is one tint on the web and on native', () => {
    for (const one of cases) {
      const native = [false, true].map((focused) => fieldLook(one.ui, variant, 'md', { focused, error: false, disabled: false }).box.backgroundColor);
      expect(native, one.name).toEqual([drawn(one)[0], drawn(one)[2]]);
    }
  });
});

describe.each(CASES.filter(({ variant }) => variant === 'glass'))('a Select inside a filled Box, by $mode at $text', (at) => {
  it.each(['glass', 'gradient', undefined] as const)('draws the arrow of a %s Select so it stands out on what the field paints, on the web and on native', (variant) => {
    for (const { name, fill, ui, mui } of filled(at)) {
      const icon = iconOnPaint(mui, mui.palette.action.active, fieldPaints(mui, variant));
      const tints = fieldPaints(mui, variant).flat();
      for (const ground of tints.length > 0 ? paintedOver(tints, [fill]) : [fill]) expect(exactSeen(icon, ground), name).toBeGreaterThanOrEqual(2.995);
      const native = selectLook(ui, variant ?? 'default', 'md', { focused: false, error: false, disabled: false });
      const under = [native.box.backgroundColor].flatMap((tint) => (typeof tint === 'string' && tint !== 'transparent' ? paintedOver([tint], [fill]) : [fill]));
      for (const ground of under) expect(exactSeen(native.icon, ground), name).toBeGreaterThanOrEqual(2.995);
    }
  });
});

it.each(['light', 'dark'] as const)('is the colour of the theme on the page, by %s', (mode) => {
  const theme = createTheme(muiThemeOptionsFrom(createUiTheme({ mode, palette: { primary: '#6366F1' } })));
  for (const variant of ['glass', 'filled'] as const) expect(drawnBy(variant)({ mui: theme })).toEqual(tintsOf(variant, ownOf(variant, theme)));
});
