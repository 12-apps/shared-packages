/**
 * WHICH OF ITS TWO COLOURS A ROLE HAS ON A PART THAT PAINTS ITS OWN GROUND (FUT-8028): the one the page
 * calculated, unless it reads worse there than the one the host typed.
 * Its washes count too: a stock indigo Box keeps the typed indigo, 1.00 on itself against 1.06, because the
 * calculated one is the nearer of the two under the Box's hover.
 */
import { describe, expect, it } from 'vitest';

import { cardGradient } from '../../components/layout/Card/Card.gradient';
import { alpha } from '../color';
import { declaredPair, tintOf, tintStep } from '../declared-role';
import { worstRatio } from '../hold-contrast';
import { groundTheme, surfaceTheme } from '../surface-theme';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../theme';

const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;
const PALE: UiThemeOptions = { palette: { primary: '#A7F3D0' } };

/** The clickable gradient Card's own theme over `page`. */
const inCard = (page: UiTheme): UiTheme => {
  const { grounds, typed } = cardGradient(page, [page.palette.primary, page.palette.secondary], true);
  return surfaceTheme(page, grounds, typed);
};

type Case = [string, UiThemeOptions, (page: UiTheme) => UiTheme, (page: UiTheme) => string];
const page = (theme: UiTheme): UiTheme => theme;
const CASES: Case[] = [
  ["an Alert's soft paper, at 7", { contrast: { text: 7 } }, page, ({ palette }) => alpha(tintOf(palette.info), 0.1)],
  ["an Alert's opaque paper under a pale brand", PALE, page, ({ palette }) => palette.background.paper],
  ['a Box a pale brand fills', PALE, page, ({ palette }) => tintOf(palette.primary)],
  ['a Box a role fills, dark', { mode: 'dark' }, page, ({ palette }) => tintOf(palette.primary)],
  ['a tint in a clickable gradient Card, dark', { mode: 'dark' }, inCard, ({ palette }) => alpha(tintOf(palette.success), 0.12)],
  ['an opaque paper in a clickable gradient Card, dark', { mode: 'dark' }, inCard, ({ palette }) => palette.background.paper],
];

describe('the roles inside a part that paints its own ground (FUT-8028)', () => {
  it.each(CASES)('%s: each reads as well as the better of the calculated and the typed one', (_name, options, around, fillOf) => {
    const theme = createUiTheme(options);
    const { text } = theme.contrast;
    const inside = groundTheme(around(theme), { fills: [fillOf(theme)] });
    const behind = inside.paintedOn?.grounds ?? inside.grounds ?? [];
    const read = (shade: string): number => worstRatio(shade, behind, text);
    for (const key of ROLES) {
      const [role, now] = [theme.palette[key], inside.palette[key]];
      const best = (typed: string, calculated: string): number => Math.min(text, Math.max(read(typed), read(calculated)));
      const wanted = { main: best(declaredPair(role).main, role.main), light: best(tintStep(role, 'light'), role.light), dark: best(tintStep(role, 'dark'), role.dark) };
      for (const step of ['main', 'light', 'dark'] as const) expect(read(now[step]), `${key} ${step} ${now[step]}`).toBeGreaterThanOrEqual(wanted[step] - 0.02);
    }
  });

  it('a role that already reads there is the one the page has, whole', () => {
    const theme = createUiTheme({ contrast: { text: 7 } });
    const inside = groundTheme(theme, { fills: [theme.palette.background.paper] });
    for (const key of ROLES) expect(inside.palette[key], key).toBe(theme.palette[key]);
  });
});
