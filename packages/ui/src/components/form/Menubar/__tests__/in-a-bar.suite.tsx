/**
 * WHAT A MENUBAR HOLDS IS DRAWN ON THE COLOUR THE BAR PAINTS (FUT-8028), the same for the web and the native build: on
 * the page, on a filled Box and on a gradient Card. A bar that handed down the page or the Card left its children on neither.
 */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { blend } from '../../../../tokens/color';
import { tintOf, tintStep } from '../../../../tokens/declared-role';
import { rgbaValues } from '../../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { inkOf, seenUnder } from '../../../layout/Card/__tests__/own-ground-marks.suite';

type Any = React.ComponentType<Record<string, unknown>>;

export interface BarParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Menubar: Any;
  Box: Any;
  Card: Any;
  Text: Any;
  Switch: Any;
  Checkbox: Any;
  Button: Any;
  /** Points at `node`: what its hover rule paints, or nothing where the node itself now paints it. */
  hover: (node: Element) => { fill?: string; brightness?: number };
}

const ROLES = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
type Role = (typeof ROLES)[number];
const [BLACK, WHITE] = ['#000000', '#ffffff'];
const SURFACES = ['page', 'primary Box', 'gradient Card'] as const;
const BARS = [
  ...ROLES.map((color) => [color, { color }] as const),
  ['blended primary', { color: 'primary', variant: 'gradient', gradient: true }],
  ['glass', { variant: 'glass' }],
  ['clear glass', { variant: 'glass', glass: true }],
] as const;
/** The bars drawn at the higher ratio too: a fill of each kind. */
const AT_SEVEN: readonly string[] = ['primary', 'info', 'blended primary', 'glass', 'clear glass'];
const QUIET = ['outline', 'ghost', 'text', 'glass'] as const;
const FILLED = ['solid', 'gradient'] as const;

const cases = SURFACES.flatMap((surface) => BARS.flatMap(([bar, props]) => (['light', 'dark'] as const).flatMap((mode) => (AT_SEVEN.includes(bar) ? [4.5, 7] : [4.5]).map((text) => ({ surface, bar, props, mode, text })))));

/** What the bar and what is behind it show, as the host typed them. */
const typedGrounds = ({ palette }: UiTheme, surface: (typeof SURFACES)[number], props: Record<string, unknown>): string[] => {
  const role = palette[(props['color'] ?? 'primary') as Role];
  if (props['gradient']) return [tintStep(role, 'light'), tintStep(role, 'dark')];
  if (props['color']) return [tintOf(role)];
  const behind = { page: [palette.background.default], 'primary Box': [tintOf(palette.primary)], 'gradient Card': [tintOf(palette.primary), tintOf(palette.secondary)] }[surface];
  return behind.map((ground) => blend(ground, palette.background.paper, props['glass'] ? 0.1 : 0.8));
};

/** A filled Button as typed; its neutral is the pair of dark greys, not the role. */
const typedFills = ({ palette }: UiTheme, color: 'neutral' | 'info', variant: string): string[] => {
  const [main, dark] = color === 'info' ? [tintOf(palette.info), tintStep(palette.info, 'dark')] : [palette.grey[700], palette.grey[800]];
  return variant === 'gradient' ? [main, dark] : [main];
};

/** `color` under CSS `brightness(factor)`. */
const lit = (color: string, factor: number): string => `rgb(${rgbaValues(color).slice(0, 3).map((value) => Math.min(255, Math.round(value * factor))).join(', ')})`;

const worstOn = (ink: string, grounds: readonly string[]): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));

export function describeWhatABarHolds(name: string, { Provider, Menubar, Box, Card, Text, Switch, Checkbox, Button, hover }: BarParts): void {
  const items = [{ id: 'on', label: 'Pedidos', onClick: () => undefined }, { id: 'off', label: 'Parado', disabled: true }];
  const holds = (
    <>
      <Text>texto</Text>
      <Switch label="modo" checked onChange={() => undefined} />
      <Checkbox label="aceito" checked onChange={() => undefined} />
      {QUIET.map((variant) => <Button key={variant} variant={variant}>{`q ${variant}`}</Button>)}
      {FILLED.flatMap((variant) => (['neutral', 'info'] as const).map((color) => <Button key={variant + color} variant={variant} color={color}>{`f ${variant} ${color}`}</Button>))}
    </>
  );

  describe(`what a Menubar holds (${name})`, () => {
    afterEach(cleanup);

    it.each(cases)('on the $surface, a $bar bar, $mode, $text', ({ surface, props, mode, text }) => {
      const theme = createUiTheme({ mode, contrast: { text } });
      const { palette } = theme;
      const page = palette.background.default;
      const bar = <Menubar ariaLabel="barra" items={items} endContent={holds} {...props} />;
      const { getByText, getByRole } = render(
        <Provider theme={theme}>
          {surface === 'page' ? bar : surface === 'primary Box' ? <Box bg="primary">{bar}</Box> : <Card variant="gradient" interactive onClick={() => undefined}>{bar}</Card>}
        </Provider>,
      );
      const typed = typedGrounds(theme, surface, props);
      const faults: string[] = [];
      const check = (part: string, got: number, least: number): void => {
        if (got < least - 0.02) faults.push(`${part} ${got.toFixed(2)} < ${least.toFixed(2)}`);
      };
      // The page's own words: the theme's ratio, or what they read on the bar as typed.
      for (const word of ['texto', 'modo', 'aceito']) {
        const node = getByText(word);
        check(word, worstOn(inkOf(node), seenUnder(node, page)), Math.min(text, worstOn(palette.text.primary, typed)));
      }
      // A quiet Button is held on what shows under it, as far as a black or a white label reads there.
      for (const variant of QUIET) {
        const node = getByText(`q ${variant}`);
        const seen = seenUnder(node, page);
        check(variant, worstOn(inkOf(node), seen), Math.min(text, Math.max(worstOn(BLACK, seen), worstOn(WHITE, seen))));
      }
      const off = getByText('Parado');
      check('disabled', worstOn(inkOf(off), seenUnder(off, page)), Math.min(3, worstOn(palette.action.disabled, typed)));
      // A filled Button keeps as far from the bar as it was typed.
      for (const variant of FILLED) {
        for (const color of ['neutral', 'info'] as const) {
          const node = getByRole('button', { name: `f ${variant} ${color}` });
          const fills = seenUnder(node, page);
          const was = typedFills(theme, color, variant);
          const behind = seenUnder(node.parentElement, page);
          for (const [at, fill] of fills.entries()) check(`${variant} ${color} ${at} (${fill} on ${behind.join()})`, worstOn(fill, behind), Math.min(3, worstOn(was[at] ?? '', typed)));
          // Pointed at, it keeps as far as it was typed: a solid one takes its darker step.
          const { fill, brightness = 1 } = hover(node);
          const [, dark] = typedFills(theme, color, 'gradient');
          const now = (fill ? [fill] : seenUnder(node, page)).map((each) => lit(each, brightness));
          const least = Math.min(3, worstOn(was[0] ?? '', typed), worstOn(dark ?? '', typed));
          for (const each of now) check(`${variant} ${color} hovered (${each} on ${behind.join()})`, worstOn(each, behind), least);
        }
      }
      // The bar's own item, at rest and over its hover wash.
      const item = getByText('Pedidos');
      const own = item.closest('button, [role="menuitem"], [role="button"]') ?? item;
      const beneath = seenUnder(own, page);
      check('item', worstOn(inkOf(item), beneath), Math.min(text, Math.max(worstOn(BLACK, beneath), worstOn(WHITE, beneath))));
      const { fill: wash } = hover(own);
      const over = wash ? beneath.map((under) => blend(under, wash, rgbaValues(wash)[3] ?? 1)) : seenUnder(own, page);
      check(`item hovered (${over.join()})`, worstOn(inkOf(item), over), Math.min(text, worstOn(worstOn(WHITE, typed) >= 3 ? WHITE : BLACK, wash ? typed.map((under) => blend(under, wash, rgbaValues(wash)[3] ?? 1)) : typed)));
      expect(faults).toEqual([]);
    });
  });
}
