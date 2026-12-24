/**
 * SEE-THROUGH MARKS ON A CARD THAT ANSWERS THE POINTER (FUT-8028), the same for the web and the native build: a divider,
 * a wash, a skeleton, a pager's line show on the stops, hovered ones included, as they do on the stops as typed.
 */
import { act, cleanup, render } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { exactSeen } from '../../../../tokens/__tests__/measure';
import { alpha, blend } from '../../../../tokens/color';
import { tintOf } from '../../../../tokens/declared-role';
import { inkOn } from '../../../../tokens/hold-contrast';
import { surfaceAround, type Surfaced, type SurfaceKeys } from '../../../../tokens/page-around';
import { onGrounds, solidRole } from '../../../../tokens/palette-role';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';

import { binding, THEMES } from './own-ground-marks.suite';
import { NavigationProvider } from '../../../navigation/Link/navigation-context';
import { COUNT_PILL } from '../../../navigation/Tabs/Tabs.metrics';

type Any = React.ComponentType<Record<string, unknown>>;
type Around = Surfaced & SurfaceKeys & { palette: { divider: string; action: Record<string, string> } };

export interface FaintParts {
  Provider: React.ComponentType<{ theme: UiTheme; children: React.ReactNode }>;
  Card: Any;
  Box: Any;
  Skeleton: Any;
  Carousel: Any;
  Pagination: Any;
  Button: Any;
  Tabs: Any;
  useTheme: () => object;
}

const COPY = { previous: 'a', next: 'b', previousSlide: 'a', nextSlide: 'b', goToSlide: (at: number) => `slide ${at}`, slide: () => 'd', showMore: 'e', moreItems: 'f' };
const SLIDES = ['1', '2'].map((id) => ({ id, content: `texto ${id}` }));
const modeInk = (ui: UiTheme): string => (ui.mode === 'dark' ? '#FFFFFF' : '#000000');

type Paint = 'backgroundColor' | 'borderTopColor';
type Row = [mark: string, drawn: React.ReactElement, paint: Paint, typed: (ui: UiTheme) => string];

const edgeIn = ({ style }: CSSStyleRule): string | undefined => /rgba?\([^)]*\)/.exec(style.getPropertyValue('border'))?.[0];
const fillIn = ({ style }: CSSStyleRule): string | undefined => style.getPropertyValue('background-color') || undefined;
const inkIn = ({ style }: CSSStyleRule): string | undefined => style.getPropertyValue('color') || undefined;
/** What `read` finds in the rule that wins on `node`: jsdom reads the last rule written, whatever its specificity. */
const ruled = (node: Element, read: (rule: CSSStyleRule) => string | undefined): string | undefined => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSStyleRule => 'selectorText' in rule && 'style' in rule);
  const weigh = (rule: CSSStyleRule): number => rule.selectorText.split('.').length;
  const [first] = rules.filter((rule) => read(rule) && /\.\S+ \./.test(rule.selectorText) && node.matches(rule.selectorText)).sort((a, b) => weigh(b) - weigh(a));
  return first && read(first);
};
const ruledEdge = (node: Element): string => ruled(node, edgeIn) ?? getComputedStyle(node).borderTopColor;

/** The colours of `paint` seen anywhere under the Card's content. */
const painted = (root: Element, paint: Paint): string[] =>
  [...root.querySelectorAll('*')]
    .filter((node) => paint === 'backgroundColor' || parseFloat(getComputedStyle(node).borderTopWidth) > 0)
    .map((node) => (paint === 'borderTopColor' ? ruledEdge(node) : getComputedStyle(node)[paint])).filter((color) => /^rgba\(/.test(color) && !/, 0\)$/.test(color));

export function describeFaintMarks(name: string, { Provider, Card, Box, Skeleton, Carousel, Pagination, Button, Tabs, useTheme }: FaintParts): void {
  const inkUnder = (ui: UiTheme, opacity: number): string => alpha(ui.mode === 'dark' ? '#FFFFFF' : ui.palette.text.primary, opacity);
  const DRAWN: Row[] = [
    ['a skeleton', <Skeleton key="s" width={40} height={10} animation={false} />, 'backgroundColor', (ui) => inkUnder(ui, 0.13)],
    ['an idle pill', <Carousel key="c" copy={COPY} items={SLIDES} indicatorVariant="pills" indicatorPosition="below" showArrows={false} />, 'backgroundColor', (ui) => alpha(ui.palette.text.primary, 0.55)],
    ["a page's line", <Pagination key="p" count={5} page={1} disabled={false} />, 'borderTopColor', (ui) => alpha(modeInk(ui), 0.23)],
    ['a glass Button', <Button key="b" variant="glass">ok</Button>, 'borderTopColor', (ui) => alpha(ui.palette.divider, 0.2)],
  ];

  describe(`see-through marks on moved stops (${name})`, () => {
    afterEach(cleanup);

    /** The Card's stops as painted and as typed, with what the page's palette became on them. */
    const drawnOn = async (ui: UiTheme, child: React.ReactNode, { wash, clicks = true }: { wash?: string; clicks?: boolean } = {}): Promise<{ around: Around; root: Element }> => {
      const seen: { around?: Around } = {};
      const Probe = (): React.ReactNode => {
        seen.around = useTheme() as Around;
        return child;
      };
      const { container } = render(<NavigationProvider binding={binding}><Provider theme={ui}><Card variant="gradient" {...(clicks ? { interactive: true, onClick: () => undefined } : {})}>{wash ? <Box bg={wash}><Probe /></Box> : <Probe />}</Card></Provider></NavigationProvider>);
      await act(async () => {});
      return { around: seen.around!, root: container };
    };
    /** By how much `mark` falls under what `typed` showed on the same stop, or under the theme's number where that is less. */
    const fallOf = (ui: UiTheme, around: Around, mark: string, typed: string): number => {
      const { grounds, typedOn } = surfaceAround(around)!;
      return Math.max(...grounds.map((ground, at) => Math.min(ui.contrast.nonText, exactSeen(typed, typedOn[at]!)) - exactSeen(mark, ground)));
    };

    describe.each(THEMES)('%s', (_theme, options) => {
      const ui = createUiTheme(options);

      it.each(['divider', 'hover', 'selected', 'focus', 'disabledBackground'])('the handed %s', async (key) => {
        const { around } = await drawnOn(ui, null);
        const { action, divider } = ui.palette;
        const of = (from: { divider: string; action: object }): string => (key === 'divider' ? from.divider : (from.action as Record<string, string>)[key]!);
        expect(fallOf(ui, around, of(around.palette), of({ action, divider }))).toBeLessThanOrEqual(0.02);
      });

      it.each(DRAWN)('%s', async (_mark, drawn, paint, typed) => {
        const { around, root } = await drawnOn(ui, drawn);
        const marks = painted(root, paint);
        expect(marks.length).toBeGreaterThan(0);
        expect(Math.max(...marks.map((mark) => fallOf(ui, around, mark, typed(ui))))).toBeLessThanOrEqual(0.02);
      });
    });

    /** What each disc of a tab is on the page, where nothing moved. */
    const discs = ({ palette }: UiTheme): Record<string, string> => ({
      badge: palette.danger.declared?.main ?? palette.danger.main,
      danger: palette.danger.declared?.main ?? palette.danger.main,
      neutral: inkOn(palette.action.selected, palette.background.paper),
      warning: blend(palette.background.paper, tintOf(palette.warning), COUNT_PILL.warningWash),
    });
    const ON_PILL = (['badge', 'danger', 'neutral', 'warning'] as const).flatMap((part) =>
      ([undefined, 'selected'] as const).flatMap((wash) => ([true, false] as const).map((clicks) => [part, wash ?? 'no', clicks ? 'clickable' : 'still', wash, clicks] as const)));

    it.each(THEMES.flatMap(([theme, options]) => ON_PILL.map((row) => [theme, ...row, options] as const)))('%s: the %s disc on a selected pill, %s wash, %s Card', async (_theme, part, _wash, _card, wash, clicks, options) => {
      const ui = createUiTheme(options);
      const item = { id: 'a', label: 'aba', ...(part === 'badge' ? { badge: 7 } : { count: { value: 7, tone: part } }) };
      const { around, root } = await drawnOn(ui, <Tabs items={[item]} value="a" variant="pills" onChange={() => undefined} />, { wash, clicks });
      const word = [...root.querySelectorAll('*')].find((node) => node.childElementCount === 0 && node.textContent === '7')!;
      const fills: string[] = [];
      for (let node: Element | null = word; node && fills.length < 2; node = node.parentElement) {
        const backgroundColor = ruled(node, fillIn) ?? getComputedStyle(node).backgroundColor;
        if (backgroundColor && !/, 0\)$/.test(backgroundColor)) fills.push(backgroundColor);
      }
      const [disc, pill] = fills as [string, string];
      const { primary } = ui.palette;
      const held = onGrounds(around as unknown as UiTheme);
      const pointed = solidRole(held, held.palette.primary).hover;
      const [typed, typedPointed] = [primary.declared?.main ?? primary.main, primary.declared?.dark ?? primary.dark];
      for (const [fill, was] of [[pill, typed], [pointed, typedPointed]] as const) {
        expect(exactSeen(disc, fill)).toBeGreaterThanOrEqual(Math.min(ui.contrast.nonText, exactSeen(discs(ui)[part]!, was)) - 0.02);
      }
      expect(exactSeen(ruled(word, inkIn) ?? getComputedStyle(word).color, disc)).toBeGreaterThanOrEqual(ui.contrast.text);
    });
  });
}
