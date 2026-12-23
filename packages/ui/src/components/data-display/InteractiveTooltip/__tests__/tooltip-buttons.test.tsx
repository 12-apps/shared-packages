/**
 * A Button with no fill reads on a bubble of the other mode than the page (FUT-8028).
 *
 * Its ink is held for the page, so on a light page that declares 7 it is darker, and on
 * the dark bubble it read 2.17 where it read 3.34 before. jsdom keeps the last rule and not
 * the strongest, so these read the declarations the bubble's own rule gives the element.
 */
import { ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { Button } from '../../../form/Button';
import { Card } from '../../../layout/Card';
import { Tooltip } from '../../Tooltip';
import { InteractiveTooltip } from '../InteractiveTooltip';

const themeOf = (mode: 'light' | 'dark', text = 7) =>
  createTheme(muiThemeOptionsFrom(createUiTheme({ mode, contrast: { text } })));

const BUBBLES = { Tooltip, InteractiveTooltip } as const;
type Bubble = keyof typeof BUBBLES;

const show = (name: Bubble, mode: 'light' | 'dark', variant: 'default' | 'dark' | 'light' | 'glass', node: React.ReactNode, text?: number) =>
  render(
    <ThemeProvider theme={themeOf(mode, text)}>
      {name === 'Tooltip' ? (
        <Tooltip open variant={variant} title={node}><span>i</span></Tooltip>
      ) : (
        <InteractiveTooltip open variant={variant} hoverContent={node} pinnedContent={node}><span>i</span></InteractiveTooltip>
      )}
    </ThemeProvider>,
  );

/** What the bubble's rule for its quiet Buttons declares on `element`; empty where none reaches it. */
const fromBubble = (element: Element): Record<string, string> => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules] as CSSStyleRule[]);
  const reached = rules.filter(({ selectorText = '' }) => selectorText.includes('.MuiTooltip-tooltip .MuiPaper-root') && element.matches(selectorText));
  return Object.fromEntries(reached.flatMap(({ style }) => Array.from(style).map((name) => [name, style.getPropertyValue(name)])));
};

const names = Object.keys(BUBBLES) as Bubble[];
const other = names.flatMap((name) => [
  { name, mode: 'light', bubble: 'default' } as const,
  { name, mode: 'light', bubble: 'dark' } as const,
  { name, mode: 'dark', bubble: 'light' } as const,
]);
const same = names.flatMap((name) => [
  { name, mode: 'dark', bubble: 'default' } as const,
  { name, mode: 'dark', bubble: 'dark' } as const,
  { name, mode: 'light', bubble: 'light' } as const,
  { name, mode: 'light', bubble: 'glass' } as const,
  { name, mode: 'dark', bubble: 'glass' } as const,
]);
const QUIET = ['outline', 'ghost', 'text', 'glass'] as const;

describe('a quiet Button in a bubble of the other mode, at a declared 7', () => {
  it.each(other)('$name $bubble on a $mode page: it writes in the ink of the bubble', ({ name, mode, bubble }) => {
    for (const variant of QUIET) {
      const { unmount } = show(name, mode, bubble, <Button variant={variant} dataTestId="b">Desfazer</Button>);
      const element = screen.getByTestId('b');
      const { color, backgroundColor } = getComputedStyle(element.closest('.MuiTooltip-tooltip') as HTMLElement);
      expect(exactSeen(color, backgroundColor)).toBeGreaterThanOrEqual(7);
      const { color: own, 'background-color': rest = '' } = fromBubble(element);
      expect(own).toBe('inherit');
      // A glass one keeps a wash, of the absolute away from the ink: its label gains by it, or keeps on a bubble that is that absolute.
      if (variant === 'glass') expect(exactSeen(color, inkOn(rest, backgroundColor))).toBeGreaterThanOrEqual(exactSeen(color, backgroundColor));
      else expect(rest).toBe('transparent');
      unmount();
    }
  });

  it.each(other)('$name $bubble on a $mode page: a stated danger stays a red that reads at 4.5 and at 7', ({ name, mode, bubble }) => {
    for (const text of [4.5, 7]) {
      const { unmount } = show(name, mode, bubble, <Button variant="outline" color="danger" dataTestId="b">Excluir</Button>, text);
      const element = screen.getByTestId('b');
      const { backgroundColor } = getComputedStyle(element.closest('.MuiTooltip-tooltip') as HTMLElement);
      const ink = fromBubble(element).color!;
      expect(exactSeen(ink, backgroundColor)).toBeGreaterThanOrEqual(text);
      const [r = 0, g = 0, b = 0] = ink.match(/[\d.]+/g)!.map(Number);
      expect(r - Math.max(g, b)).toBeGreaterThan(60);
      unmount();
    }
  });

  it.each(other)('$name $bubble on a $mode page: one with its own className yields to an ink that reads, a typed colour stays', ({ name, mode, bubble }) => {
    for (const own of [{ className: 'mine' }, { sx: { color: 'rgb(1, 2, 3)' } }]) {
      const { unmount } = show(name, mode, bubble, <Button variant="outline" {...own} dataTestId="b">Desfazer</Button>);
      const element = screen.getByTestId('b');
      const { backgroundColor } = getComputedStyle(element.closest('.MuiTooltip-tooltip') as HTMLElement);
      const offered = fromBubble(element);
      expect(exactSeen(offered['--ground-ink']!, backgroundColor)).toBeGreaterThanOrEqual(7);
      expect(exactSeen(offered['--ground-ink']!, offered['--ground-hover']!)).toBeGreaterThanOrEqual(7);
      expect(offered).not.toHaveProperty('color');
      expect(getComputedStyle(element).color).toMatch('sx' in own ? /^rgb\(1, 2, 3\)$/ : /^var\(--ground-ink, /);
      unmount();
    }
  });

  it.each(same)('$name $bubble on a $mode page: the ink of the page reads there, and stays', ({ name, mode, bubble }) => {
    show(name, mode, bubble, <Button variant="outline" dataTestId="b">Desfazer</Button>);
    expect(fromBubble(screen.getByTestId('b'))).toEqual({});
  });

  it.each([
    ['a filled one', <Button key="b" dataTestId="b">Desfazer</Button>],
    ['a disabled one', <Button key="b" variant="outline" disabled dataTestId="b">Desfazer</Button>],
    ['one on a paper in the bubble', <Card key="b"><Button variant="outline" dataTestId="b">Desfazer</Button></Card>],
  ])('%s keeps its own look', (_name, node) => {
    show('Tooltip', 'light', 'default', node);
    expect(fromBubble(screen.getByTestId('b'))).toEqual({});
  });
});
