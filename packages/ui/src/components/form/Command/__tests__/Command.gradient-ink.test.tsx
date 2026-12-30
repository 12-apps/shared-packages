import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { createTheme, ThemeProvider } from '../../../../mui/styles';
import { muiThemeOptionsFrom } from '../../../../provider/mui-bridge';
import { EN_US_UI_LABELS } from '../../../../en-US.labels';
import { createUiTheme } from '../../../../tokens/theme';
import { Command } from '../Command';
import type { CommandProps } from '../Command.types';

const dark = createTheme(muiThemeOptionsFrom(createUiTheme({ mode: 'dark', palette: { primary: '#d8337b', secondary: '#8d709c' } })));

const ITEMS: CommandProps['items'] = [{ id: 'alpha', label: 'Alpha', category: 'Letters', description: 'The first letter', shortcut: 'Ctrl A', icon: <i data-testid="glyph" /> }];

const styleRules = (): CSSStyleRule[] => [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSStyleRule => rule instanceof CSSStyleRule && Boolean(rule.style.color));

/** How many classes the most specific part of `selector` that finds `node` names; 0 where none does. */
const classesOf = (selector: string, node: Element): number =>
  Math.max(0, ...selector.split(',').filter((part) => !part.includes(':-') && !part.includes('::') && node.matches(part)).map((part) => part.split('.').length - 1));

/** The colour drawn: the most specific rule's, the parent's where it states none. jsdom takes the last rule whatever its specificity. */
const inkOf = (node: Element): string => {
  const [stated] = styleRules()
    .map((rule) => ({ color: rule.style.color, classes: classesOf(rule.selectorText, node) }))
    .filter(({ classes }) => classes > 0)
    .reverse()
    .sort((a, b) => b.classes - a.classes);
  const follows = !stated || /inherit|currentcolor/i.test(stated.color);
  return follows && node.parentElement ? inkOf(node.parentElement) : (stated?.color ?? '');
};

/** The colour each word and the icon are drawn in. */
const inksOf = (variant: CommandProps['variant'], items: CommandProps['items'] = ITEMS): Record<string, string> => {
  render(
    <ThemeProvider theme={dark}>
      <Command open variant={variant} items={items} showCategories showDescriptions showShortcuts autoFocus={false} dataTestId="command" emptyMessage="Nothing here" />
    </ThemeProvider>,
  );
  const words = items?.length ? ['Alpha', 'Letters', 'The first letter', 'Ctrl A'] : ['Nothing here'];
  const nodes = [...words.map((word) => [word, screen.getByText(word)] as const), ['typed', screen.getByRole('textbox')] as const];
  const glyph = screen.queryByTestId('glyph');
  return Object.fromEntries([...nodes, ...(glyph ? [['icon', glyph] as const] : [])].map(([name, node]) => [name, inkOf(node)]));
};

describe('the words on a gradient Command (FUT-8028)', () => {
  it.each([['a row', ITEMS], ['the empty message', []]])('are all in the ink of the gradient, %s', (_, items) => {
    expect(new Set(Object.values(inksOf('gradient', items)))).toEqual(new Set([dark.palette.primary.contrastText]));
  });

  it('are in the ink of the gradient while it loads', () => {
    render(
      <ThemeProvider theme={dark}>
        <Command open loading variant="gradient" items={[]} autoFocus={false} />
      </ThemeProvider>,
    );
    expect(inkOf(screen.getByText(EN_US_UI_LABELS.command.loading))).toBe(dark.palette.primary.contrastText);
  });

  it('stay in the inks of the page on the paper', () => {
    const inks = inksOf('default');
    expect(inks.typed).toBe(dark.palette.text.primary);
    expect(inks['The first letter']).toBe(dark.palette.text.secondary);
  });
});
