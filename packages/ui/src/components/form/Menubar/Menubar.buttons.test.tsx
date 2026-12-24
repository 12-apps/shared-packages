/**
 * A Button with no fill of its own reads on a bar filled with a colour (FUT-8028).
 *
 * Its ink was the one chosen for the page: on a bar of its own colour it read 1.00
 * in light, 1.37 before. jsdom keeps the last rule and not the strongest, so these
 * read the declarations the bar's own rule gives the element.
 */
import { __unsafe_useEmotionCache as useEmotionCache } from '@emotion/react';
import { ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { useState } from 'react';
import { describe, expect, it } from 'vitest';

import { Menubar, MenubarGroup } from './Menubar';
import { barStyles } from './Menubar.styles';
import type { MenubarProps } from './Menubar.types';
import { createTheme } from '../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { inkOn } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Card } from '../../layout/Card';
import { Text } from '../../typography/Text';
import { Button } from '../Button';

const COLORS = ['primary', 'secondary', 'success', 'warning', 'info', 'danger'] as const;
const QUIET = ['outline', 'ghost', 'text', 'glass'] as const;
const FLAGS = { size: 'md', glow: false, pulse: false, transparent: false, glass: false, blur: false, elevation: 0 } as const;

const themeOf = (mode: 'light' | 'dark', primary?: string, text = 4.5) =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text }, palette: primary ? { primary } : {} })));

/** Drops the rules of the renders before: jsdom walks them all for every style it computes. */
const FreshSheet = () => {
  const cache = useEmotionCache();
  useState(() => {
    cache?.sheet.flush();
    if (cache) cache.inserted = {};
  });
  return null;
};

const show = (theme: ReturnType<typeof themeOf>, endContent: React.ReactNode, bar: Partial<MenubarProps> = {}) =>
  render(
    <ThemeProvider theme={theme}>
      <FreshSheet />
      <Menubar ariaLabel="bar" items={[]} color="primary" endContent={endContent} {...bar} />
    </ThemeProvider>,
  );

/** What the bar's rules for its quiet Buttons declare on `element`; empty where none reaches it. */
const fromBar = (element: Element): Record<string, string> => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules] as CSSStyleRule[]);
  const reached = rules.filter(({ selectorText = '' }) => selectorText.includes('.MuiToolbar-root .MuiPaper-root') && element.matches(selectorText));
  return Object.fromEntries(reached.flatMap(({ style }) => Array.from(style).map((name) => [name, style.getPropertyValue(name)])));
};
const bar = () => getComputedStyle(screen.getByRole('toolbar'));

describe.each(['light', 'dark'] as const)('a quiet Button on a filled Menubar, %s', (mode) => {
  const cases = COLORS.flatMap((color) => QUIET.map((variant) => ({ color, variant })));

  it.each(cases)('$variant on $color: label, icon and border read on the bar', ({ color, variant }) => {
    for (const primary of [undefined, '#0E9F6E', 'rgba(21, 101, 192, 0.6)']) {
      const theme = themeOf(mode, primary);
      const { unmount } = show(
        theme,
        <Button variant={variant} dataTestId="b" icon={<i data-testid="icon" />}><Text dataTestId="words">Sair</Text></Button>,
        { color },
      );
      const { color: ink, backgroundColor: fill } = bar();
      expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(4.5);
      expect(fromBar(screen.getByTestId('b'))).toMatchObject({ color: 'inherit', ...(variant === 'glass' ? {} : { 'background-color': 'transparent' }) });
      expect(fromBar(screen.getByTestId('b'))['border-top-color'] ?? fromBar(screen.getByTestId('b'))['border-color']).toMatch(/currentcolor/i);
      expect(fromBar(screen.getByTestId('words'))).toMatchObject({ color: 'inherit' });
      expect(getComputedStyle(screen.getByTestId('icon')).color).toBe(getComputedStyle(screen.getByTestId('b')).color);
      unmount();
    }
  });

  it.each(COLORS)('a glass one on %s keeps a wash at rest, and its label gains by it', (color) => {
    for (const text of [3, 4.5, 7]) {
      const { unmount } = show(themeOf(mode, undefined, text), <Button variant="glass" dataTestId="b">Sair</Button>, { color });
      const { color: ink, backgroundColor: fill } = bar();
      const washed = inkOn(fromBar(screen.getByTestId('b'))['background-color'] ?? '', fill);
      expect(exactSeen(ink, washed)).toBeGreaterThan(exactSeen(ink, fill) + 0.1);
      unmount();
    }
  });

  it.each(COLORS)('a glass one that states %s keeps its wash on the side its own ink gains by', (color) => {
    for (const primary of ['#808080', '#0E9F6E', undefined]) {
      for (const text of [3, 4.5]) {
        const { unmount } = show(themeOf(mode, primary, text), <Button variant="glass" color={color} dataTestId="b">Sair</Button>);
        const { color: ink, backgroundColor: fill } = bar();
        const { color: own = 'inherit', 'background-color': wash = '' } = fromBar(screen.getByTestId('b'));
        const label = own === 'inherit' ? ink : own;
        expect(exactSeen(label, inkOn(wash, fill))).toBeGreaterThanOrEqual(exactSeen(label, fill));
        unmount();
      }
    }
  });

  it.each(COLORS)('hovered and pressed on %s: the ink holds on the fill the bar gives it', (color) => {
    for (const text of [4.5, 7]) {
      const theme = themeOf(mode, '#0E9F6E', text);
      for (const gradient of [false, true]) {
        const styles = barStyles(theme, { ...FLAGS, color, gradient, variant: gradient ? 'gradient' : 'default' });
        const [selector, rule] = Object.entries(styles).find(([key]) => key.includes('.MuiButton-root[data-page-ink]')) ?? [];
        expect(selector).toContain('.Mui-disabled');
        const { backgroundColor } = (rule as Record<string, { backgroundColor: string }>)['&:hover, &:active, &.active']!;
        const best = Math.max(exactSeen('#fff', backgroundColor), exactSeen('#000', backgroundColor));
        expect(exactSeen(String(styles.color), backgroundColor)).toBeGreaterThanOrEqual(Math.min(text, best));
      }
    }
  });

  it.each(COLORS)('a stated danger on %s reads at rest and hovered at the declared ratio, red where a red can', (color) => {
    for (const text of [4.5, 7]) {
      for (const variant of ['default', 'gradient'] as const) {
        const theme = themeOf(mode, '#0E9F6E', text);
        const { unmount } = show(theme, <Button variant="outline" color="danger" dataTestId="b">Sair</Button>, { color, variant, gradient: true });
        const { color: own, 'background-color': rest } = fromBar(screen.getByTestId('b'));
        const styles = barStyles(theme, { ...FLAGS, color, variant, gradient: true });
        const rule = styles[Object.keys(styles).find((key) => key.includes('.MuiButton-root[data-page-ink]'))!] as Record<string, { backgroundColor: string }>;
        const grounds = [...(String(styles.background ?? styles.backgroundColor).match(/#\w+|rgba?\([^)]*\)/g) ?? []), rule['&:hover, &:active, &.active']!.backgroundColor];
        expect(rest).toBe('transparent');
        const reads = (ink: string) => Math.min(...grounds.map((ground) => exactSeen(ink, ground)));
        // Some fills leave no shade that makes 7, black and white included: there it is the ink of the bar.
        if (own === 'inherit') expect(Math.max(reads('#fff'), reads('#000'))).toBeLessThan(text);
        else {
          expect(reads(own!)).toBeGreaterThanOrEqual(text);
          const [r = 0, g = 0, b = 0] = own!.match(/[\d.]+/g)!.map(Number);
          // Pure white or black only where a red the eye still sees does not read.
          if (r === g && g === b) expect(reads(r === 255 ? 'rgb(251, 238, 238)' : 'rgb(29, 8, 6)')).toBeLessThan(text);
          else expect(r).toBeGreaterThan(Math.max(g, b));
        }
        unmount();
      }
    }
  });

  it('a MenubarGroup in the bar writes in its ink too', () => {
    const theme = themeOf(mode);
    show(theme, <MenubarGroup label="Mais" items={[]} />);
    expect(fromBar(screen.getByRole('button'))).toMatchObject({ color: 'inherit' });
  });
});

/** Every way a caller also paints a Button, none of which types a colour. */
const PAINTED = { className: { className: 'mine' }, 'sx list': { sx: [{ mt: 1 }] }, 'sx function': { sx: () => ({ mt: 1 }) } } as const;

describe.each(['light', 'dark'] as const)('a Button with its own className or sx, on a filled bar (%s)', (mode) => {
  it.each(COLORS)('on %s: the bar offers an ink that reads at rest and hovered, and the Button yields to it', (color) => {
    for (const text of [4.5, 7]) {
      for (const [name, own] of Object.entries(PAINTED)) {
        const theme = themeOf(mode, '#0E9F6E', text);
        const { unmount } = show(theme, <Button variant="outline" {...own} dataTestId="b">Sair</Button>, { color });
        const button = screen.getByTestId('b');
        const offered = fromBar(button);
        for (const ground of [String(barStyles(theme, { ...FLAGS, color, variant: 'default', gradient: false }).backgroundColor), offered['--ground-hover']!]) {
          const best = Math.max(exactSeen('#fff', ground), exactSeen('#000', ground));
          expect(exactSeen(offered['--ground-ink']!, ground), `${name} on ${ground}`).toBeGreaterThanOrEqual(Math.min(text, best));
        }
        expect(getComputedStyle(button).color).toMatch(/^var\(--ground-ink, /);
        expect(offered).not.toHaveProperty('color');
        unmount();
      }
    }
  });
});

describe('what keeps its own ink', () => {
  const theme = themeOf('light');
  it('a colour typed in `sx`: the bar only offers its own', () => {
    show(theme, <Button variant="text" sx={{ color: 'rgb(1, 2, 3)' }} dataTestId="b">Sair</Button>);
    const button = screen.getByTestId('b');
    expect(Object.keys(fromBar(button)).filter((name) => !name.startsWith('--ground-'))).toEqual([]);
    expect(getComputedStyle(button).color).toBe('rgb(1, 2, 3)');
  });

  it.each([
    ['a filled button', <Button key="b" dataTestId="b">Sair</Button>],
    ['a disabled button', <Button key="b" variant="outline" disabled dataTestId="b">Sair</Button>],
  ])('%s', (_name, button) => {
    show(theme, button);
    expect(fromBar(screen.getByTestId('b'))).toEqual({});
  });

  it('a button on a paper inside the bar, and one on a bar that shows the page', () => {
    const button = <Button variant="outline" dataTestId="b">Sair</Button>;
    for (const [node, flags] of [[<Card key="c">{button}</Card>, {}], [button, { variant: 'glass' }], [button, { transparent: true }], [button, { color: 'neutral' }]] as const) {
      const { unmount } = show(theme, node, flags);
      expect(fromBar(screen.getByTestId('b'))).toEqual({});
      unmount();
    }
  });
});
