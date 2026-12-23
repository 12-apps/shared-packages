/**
 * What the library writes with no fill under it reads on a ground that is not the page's (FUT-8028).
 *
 * jsdom keeps the last rule and not the strongest, so these read the declarations the ground's own
 * rules give the element.
 */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Button } from './Button';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { blend } from '../../../tokens/color';
import { inkOn } from '../../../tokens/hold-contrast';
import { tintOf } from '../../../tokens/declared-role';
import { createUiTheme } from '../../../tokens/theme';
import { Chip } from '../../data-display/Chip';
import { Tooltip } from '../../data-display/Tooltip';
import { Card } from '../../layout/Card';
import { Link, NavigationProvider, type NavigationBinding } from '../../navigation/Link';
import { Text } from '../../typography/Text';
import { Command } from '../Command';
import { Menubar } from '../Menubar';

const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
const NAV: NavigationBinding = { useNavigate: () => () => undefined, useLocation: () => ({ pathname: '/', search: '', hash: '', state: null, key: 'a' }), useParams: () => ({}) } as unknown as NavigationBinding;
const themeOf = (mode: 'light' | 'dark', text: number, primary = '#0E9F6E') =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: { primary } })));
type Theme = ReturnType<typeof themeOf>;
const show = (theme: Theme, node: React.ReactNode) => render(<ThemeProvider theme={theme}><NavigationProvider binding={NAV}>{node}</NavigationProvider></ThemeProvider>);

/** What the rules of the ground `within` declare on `element`; empty where none reaches it. */
const fromGround = (element: Element, within: string): Record<string, string> => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules] as CSSStyleRule[]);
  const reached = rules.filter(({ selectorText = '' }) => selectorText.includes(`${within} .MuiPaper-root`) && element.matches(selectorText));
  return Object.fromEntries(reached.flatMap(({ style }) => Array.from(style).map((name) => [name, style.getPropertyValue(name)])));
};
/** jsdom answers `inherit` for a colour that is inherited twice. */
const inkOf = (element: Element): string => {
  const { color } = getComputedStyle(element);
  return color === 'inherit' && element.parentElement ? inkOf(element.parentElement) : color;
};
const stopsOf = (background: string): string[] => background.replace('rgba(0, 0, 0, 0)', '').match(/#\w+|rgba?\([^)]*\)/g) ?? [];

const WORDS = (
  <>
    <Text dataTestId="plain">a</Text>
    <Text color="secondary" dataTestId="muted">a</Text>
    <Text color="danger" dataTestId="red">a</Text>
    <Link to="/a" dataTestId="link">a</Link>
    <Chip label="a" variant="soft" color="primary" dataTestId="chip" />
    <Chip label="a" variant="soft" color="neutral" dataTestId="grey" />
  </>
);

/** Every word of {@link WORDS} reads on `fills` as the theme declares, or as well as white or black does. */
const expectRead = (theme: Theme, within: string, fills: string[], ink: string, min: number) => {
  for (const id of ['plain', 'muted', 'red', 'link', 'chip', 'grey']) {
    const given = fromGround(screen.getByTestId(id), within).color;
    expect(given, `${id}: the ground reaches it`).toBeDefined();
    const own = given === 'inherit' ? ink : given!;
    // A soft Chip keeps its tint, deeper when hovered: its one shade is read on both.
    const tint = tintOf(theme.palette.primary);
    const seen = id === 'chip' ? fills.flatMap((fill) => [0.14, 0.22].map((share) => blend(fill, tint, share))) : fills;
    const reads = (color: string) => Math.min(...seen.map((ground) => exactSeen(color, ground)));
    expect(reads(own), `${id} on ${seen.join()}`).toBeGreaterThanOrEqual(Math.min(min, Math.max(reads('#fff'), reads('#000'))) - 0.01);
  }
};

describe.each(['light', 'dark'] as const)('words on a ground of another colour, %s', (mode) => {
  it.each(COLORS)('a filled Menubar, %s', (color) => {
    for (const text of [4.5, 7]) {
      const theme = themeOf(mode, text);
      const { unmount } = show(theme, <Menubar ariaLabel="bar" items={[]} color={color} endContent={WORDS} />);
      const { color: ink, backgroundColor } = getComputedStyle(screen.getByRole('toolbar'));
      expectRead(theme, '.MuiToolbar-root', [backgroundColor], ink, text);
      unmount();
    }
  });

  it.each(['#0E9F6E', 'rgba(21, 101, 192, 0.6)'])('the Command gradient, %s: its children, and its own rows', (primary) => {
    for (const text of [4.5, 7]) {
      const theme = themeOf(mode, text, primary);
      const items = [{ id: 'a', label: 'Um' }];
      const { unmount } = show(theme, <Command open variant="gradient" color="primary" items={items}>{WORDS}</Command>);
      const paper = getComputedStyle(document.querySelector('.MuiDialog-paper')!);
      const stops = stopsOf(paper.background);
      expect(stops).toHaveLength(2);
      expect(stops.every((stop) => !stop.startsWith('rgba'))).toBe(true);
      expectRead(theme, '.MuiDialog-paper', stops, paper.color, text);
      const row = inkOf(screen.getByText('Um'));
      const paperRules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules] as CSSStyleRule[]);
      const own = (selector: string) => [...document.querySelector('.MuiDialog-paper')!.classList].some((name) => selector.startsWith(`.${name}.${name} .MuiListItemButton-root`));
      const washes = paperRules.filter(({ selectorText = '', style }) => own(selectorText) && style.length > 0);
      expect(washes).toHaveLength(3);
      for (const { style } of washes) for (const stop of stops) expect(exactSeen(row, inkOn(style.getPropertyValue('background-color'), stop)), 'a lit row').toBeGreaterThan(exactSeen(row, stop));
      for (const stop of stops) expect(exactSeen(row, stop)).toBeGreaterThanOrEqual(Math.min(text, Math.max(exactSeen('#fff', stop), exactSeen('#000', stop))));
      unmount();
    }
  });

  it('a bubble of the other mode', () => {
    for (const text of [4.5, 7]) {
      const theme = themeOf(mode, text);
      const { unmount } = show(theme, <Tooltip open variant={mode === 'light' ? 'default' : 'light'} title={WORDS}><span>dica</span></Tooltip>);
      const { color: ink, backgroundColor } = getComputedStyle(document.querySelector('.MuiTooltip-tooltip')!);
      expectRead(theme, '.MuiTooltip-tooltip', [backgroundColor], ink, text);
      unmount();
    }
  });
});

it('the words of a paper inside the bar, of a filled Button and of a disabled Link keep their own ink', () => {
  const mine = [<Card key="a">{WORDS}</Card>, <Button key="b"><Text color="danger" dataTestId="red">a</Text></Button>, <Link key="c" to="/a" disabled dataTestId="link">a</Link>];
  const first = show(themeOf('light', 7), <Menubar ariaLabel="bar" items={[]} color="primary" endContent={mine[0]} />);
  for (const id of ['plain', 'muted', 'red', 'link', 'chip', 'grey']) expect(fromGround(screen.getByTestId(id), '.MuiToolbar-root')).toEqual({});
  first.unmount();
  show(themeOf('light', 7), <Menubar ariaLabel="bar" items={[]} color="primary" endContent={mine.slice(1)} />);
  for (const id of ['red', 'link']) expect(fromGround(screen.getByTestId(id), '.MuiToolbar-root')).toEqual({});
});

describe('a Button on a gradient Card', () => {
  const onCard = (element: Element) => {
    const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules] as CSSStyleRule[]);
    return rules.filter(({ selectorText = '' }) => /data-page-ink="\w*"\]:not/.test(selectorText) && element.matches(selectorText));
  };

  const BRANDS = ['#0E9F6E', 'rgba(21, 101, 192, 0.6)'];
  it.each(BRANDS.flatMap((brand) => [['light', brand], ['dark', brand]] as const))('%s, %s: it reads as the theme declares, or as well as a colour can', (mode, brand) => {
    for (const text of [4.5, 7]) {
      const { unmount } = show(themeOf(mode, text, brand), <Card variant="gradient" dataTestId="card"><Button variant="outline" color="danger" dataTestId="b">Excluir</Button></Card>);
      const [rule] = onCard(screen.getByTestId('b'));
      const paper = themeOf(mode, text).palette.background.paper;
      const stops = stopsOf(getComputedStyle(screen.getByTestId('card')).background).map((stop) => inkOn(stop, paper));
      const reads = (ink: string) => Math.min(...stops.map((stop) => exactSeen(ink, stop)));
      expect(reads(rule!.style.color)).toBeGreaterThanOrEqual(Math.min(text, Math.max(reads('#fff'), reads('#000'))) - 0.01);
      unmount();
    }
  });

  // The dark default's border read 1.86 there on main, and 1.72 once its shade stepped for the page alone.
  it.each(['outline', 'glass'] as const)('%s: its border and its label read as the theme declares, or as well as a colour can, whatever its role', (variant) => {
    for (const [mode, text] of [['light', 4.5], ['light', 7], ['dark', 4.5], ['dark', 7]] as const) {
      const { paper } = themeOf(mode, text, '#6366F1').palette.background;
      for (const color of [undefined, ...COLORS, 'neutral'] as const) {
        const { unmount } = show(themeOf(mode, text, '#6366F1'), <Card variant="gradient" dataTestId="card"><Button variant={variant} color={color} dataTestId="b">a</Button></Card>);
        const stops = stopsOf(getComputedStyle(screen.getByTestId('card')).background);
        const fills = variant === 'glass' ? stops.flatMap((stop) => [0.1, 0.2].map((share) => blend(stop, paper, share))) : stops;
        const reads = (ink: string) => Math.min(...fills.map((fill) => exactSeen(ink, fill)));
        const [rule] = onCard(screen.getByTestId('b'));
        expect(rule, `${mode} ${text} ${color}: the Card reaches it`).toBeDefined();
        expect(rule!.style.getPropertyValue('border-color').toLowerCase()).toBe('currentcolor');
        expect(reads(rule!.style.color), `${mode} ${text} ${color}`).toBeGreaterThanOrEqual(Math.min(text, Math.max(reads('#fff'), reads('#000'))) - 0.01);
        unmount();
      }
    }
  });

  it('a Text inside an outline takes its ink', () => {
    show(themeOf('dark', 7), <Card variant="gradient"><Button variant="outline"><Text dataTestId="word">a</Text></Button></Card>);
    expect(fromGround(screen.getByTestId('word'), '').color).toBe('inherit');
  });

  it('a solid one there, a disabled one and one on a Card inside it are not reached', () => {
    const danger = { variant: 'outline', color: 'danger' } as const;
    show(
      themeOf('dark', 7),
      <Card variant="gradient">
        <Button dataTestId="a">a</Button>
        <Button {...danger} disabled dataTestId="b">a</Button>
        <Card><Button {...danger} dataTestId="c">a</Button></Card>
      </Card>,
    );
    for (const id of ['a', 'b', 'c']) expect(onCard(screen.getByTestId(id)), id).toEqual([]);
  });
});

it('a Link in a brand that contrast moved reads on the tint of a gradient Modal as the typed one did', () => {
  const theme = themeOf('light', 4.5);
  show(theme, <Link to="/a" dataTestId="link">a</Link>);
  const dimmed = '#74837e';
  expect(exactSeen(getComputedStyle(screen.getByTestId('link')).color, dimmed)).toBeGreaterThanOrEqual(exactSeen('#0E9F6E', dimmed));
});
