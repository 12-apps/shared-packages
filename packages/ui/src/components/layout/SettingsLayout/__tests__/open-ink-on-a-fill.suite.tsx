/**
 * THE OPEN SECTION ON A FILLED SURFACE (FUT-8028), the same for the web and the native build: a rail and a chip strip paint
 * no ground of their own, so the open row's ink and the open chip's read on their wash over the surface around them.
 */
import { cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { blend, decomposeColor } from '../../../../tokens/color';
import { createUiTheme, type UiTheme, type UiThemeOptions } from '../../../../tokens/theme';
import { NavigationProvider } from '../../../navigation/Link/navigation-context';

type Any = React.ComponentType<Record<string, unknown>>;

export interface OpenParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Box: Any;
  Card: Any;
  SettingsLayout: Any;
  /** The theme inside the surface, where the open chip keeps one ink while it is held down, on the press wash that replaces its own. */
  usePressTheme?: () => UiTheme;
  /** Sets the window's width: the native build draws the chips on a phone and the rail from the breakpoint up. */
  setWidth?: (width: number) => void;
}

const binding: React.ComponentProps<typeof NavigationProvider>['binding'] = { useHref: (to) => to, useLocation: () => ({ pathname: '/', search: '', hash: '' }), useNavigate: () => () => undefined, useParams: () => ({}) };
const THEMES: [string, UiThemeOptions][] = [
  ['light', {}],
  ['dark', { mode: 'dark' }],
  ['a pale brand, light', { palette: { primary: '#93C5FD', warning: '#FCD34D' } }],
  ['a deep brand, dark', { mode: 'dark', palette: { primary: '#1E3A8A' } }],
];

const alphaOf = (color: string): number => decomposeColor(color).values[3] ?? 1;
/** Every colour that can be seen under `node`: each see-through paint laid over what is behind it. */
const seenUnder = (node: Element | null, page: string): string[] => {
  if (!node) return [page];
  const { backgroundColor, backgroundImage, background } = getComputedStyle(node);
  const image = backgroundImage || background;
  const stops = image.includes('gradient') ? (image.match(/#[0-9a-f]{6}\b|rgba?\([^)]*\)/gi) ?? []) : [];
  const own = stops.length > 0 ? stops : [backgroundColor].filter((color) => /^(#|rgb)/.test(color) && color !== 'rgba(0, 0, 0, 0)');
  if (own.length > 0 && own.every((color) => alphaOf(color) === 1)) return own;
  const behind = seenUnder(node.parentElement, page);
  return own.length === 0 ? behind : own.flatMap((color) => behind.map((under) => blend(under, color, alphaOf(color))));
};

const ITEMS = [{ id: 'a', label: 'aberta', href: '/a' }, { id: 'b', label: 'fechada', href: '/b' }];
const LAYOUTS: [string, Record<string, unknown>][] = [
  ['the open row', { railBreakpoint: 600 }],
  ['the open row of a card rail', { railVariant: 'card', railBreakpoint: 600 }],
  ['the open chip', { navVariant: 'drilldown', indexHref: '/', backLabel: 'voltar', sectionTitle: 'secao', sectionChips: ITEMS }],
];

export function describeOpenInkOnAFill(name: string, { Provider, Box, Card, SettingsLayout, usePressTheme, setWidth }: OpenParts): void {
  afterEach(cleanup);

  describe.each(THEMES)(`${name}: %s`, (_theme, options) => {
    const theme = createUiTheme(options);
    const surfaces: [string, (held: React.ReactNode) => React.ReactNode][] = [
      ['primary Box', (held) => <Box bg="primary">{held}</Box>],
      ['warning Box', (held) => <Box bg="warning">{held}</Box>],
      ['gradient Card', (held) => <Card variant="gradient">{held}</Card>],
    ];
    describe.each(surfaces)('in a %s', (_surface, around) => {
      it.each(LAYOUTS)('%s reads on its wash', (layout, props) => {
        const isChip = layout === 'the open chip';
        const pressWashes: string[] = [];
        const PressProbe: React.FC = () => {
          const press = usePressTheme?.().palette.action.hover;
          if (press) pressWashes.push(press);
          return null;
        };
        setWidth?.(isChip ? 390 : 1280);
        const { getAllByText } = render(
          <NavigationProvider binding={binding}>
            <Provider theme={theme}>{around(<><PressProbe /><SettingsLayout title="ajustes" groups={[{ id: 'g', label: 'grupo', items: ITEMS }]} activeItemId="a" {...props}>tela</SettingsLayout></>)}</Provider>
          </NavigationProvider>,
        );
        // The switcher's folded head names the open section too, in the page's own ink.
        const open = getAllByText('aberta').filter((node) => node.closest(isChip ? '[aria-current][data-testid*="-chip-"]' : '[aria-current]'));
        expect(open.length).toBeGreaterThan(0);
        expect(pressWashes.length > 0).toBe(Boolean(usePressTheme));
        const wash = isChip ? pressWashes[0] : undefined;
        for (const node of open) {
          const page = theme.palette.background.default;
          const held = wash ? seenUnder(node.parentElement?.parentElement ?? null, page).map((ground) => blend(ground, wash, alphaOf(wash))) : [];
          const grounds = [...seenUnder(node, page), ...held];
          const worst = (ink: string): number => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
          // Under a pressed chip a mid-tone fill may leave no shade that holds: then the better end of the scale.
          expect(worst(getComputedStyle(node).color)).toBeGreaterThanOrEqual(Math.min(4.5, Math.max(worst('#ffffff'), worst('#000000'))));
        }
      });
    });
  });
}
