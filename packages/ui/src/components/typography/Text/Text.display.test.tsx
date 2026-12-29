import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text';
import { inkOf } from './Text.ink';
import { TEXT_NUMERIC_LINE_HEIGHT, textStepOf } from './Text.metrics';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { expectHeldFrom } from '../../../tokens/__tests__/held-from';
import { exactSeen } from '../../../tokens/__tests__/measure';

/**
 * The web half of the display props (FUT-7042): a size in px past the scale's
 * 20px top, the line height as a ratio, the two heavy weights, and `truncate`.
 * The native half is `Text.display.native.test.tsx`.
 */
describe('Text (web): display sizes', () => {
  it('draws a px size through rem, at the display line height', () => {
    render(<Text size={88} dataTestId="count">12</Text>);
    expect(screen.getByTestId('count')).toHaveStyle({ fontSize: '5.5rem', lineHeight: String(TEXT_NUMERIC_LINE_HEIGHT) });
  });

  it('keeps a half px size exact', () => {
    render(<Text size={13.5} dataTestId="split">2 Salão · 1 Delivery</Text>);
    expect(screen.getByTestId('split')).toHaveStyle({ fontSize: '0.84375rem' });
  });

  it('takes a line height that replaces the step\'s own, on a scale step too', () => {
    render(
      <>
        <Text size={42} lineHeight={1.05} dataTestId="big">7</Text>
        <Text size="lg" lineHeight={1.25} dataTestId="step">x</Text>
      </>,
    );
    expect(screen.getByTestId('big')).toHaveStyle({ lineHeight: '1.05' });
    expect(screen.getByTestId('step')).toHaveStyle({ fontSize: '1.125rem', lineHeight: '1.25' });
  });

  it('draws extrabold at 800 and black at 900', () => {
    render(
      <>
        <Text weight="extrabold" dataTestId="800">a</Text>
        <Text weight="black" dataTestId="900">b</Text>
        <Text variant="heading" weight="black" dataTestId="h900">c</Text>
      </>,
    );
    expect(screen.getByTestId('800')).toHaveStyle({ fontWeight: '800' });
    expect(screen.getByTestId('900')).toHaveStyle({ fontWeight: '900' });
    expect(screen.getByTestId('h900')).toHaveStyle({ fontWeight: '900' });
  });

  it('cuts a truncated line with an ellipsis on a block of its own', () => {
    render(<Text truncate dataTestId="sub">Quanto falta de cada prato</Text>);
    expect(screen.getByTestId('sub')).toHaveStyle({ display: 'block', overflow: 'hidden' });
    // jsdom computes neither `white-space` nor `text-overflow` from a stylesheet: the rule is read as emotion wrote it.
    const css = Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');
    expect(css).toContain('display:block;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;min-width:0;');
  });

  it('leaves the scale steps as they were', () => {
    expect(textStepOf('xl')).toEqual({ fontSize: 20, lineHeight: 1.3 });
    expect(textStepOf(60)).toEqual({ fontSize: 60, lineHeight: TEXT_NUMERIC_LINE_HEIGHT });
    render(<Text dataTestId="md">md</Text>);
    const md = screen.getByTestId('md');
    expect(md).toHaveStyle({ fontSize: '1rem', lineHeight: '1.5', fontWeight: '400' });
    expect(md.style.textOverflow).toBe('');
  });
});

/** Every CSS rule emotion wrote: jsdom computes no line clamp from a stylesheet, so the rule is read as written. */
const allCss = (): string => Array.from(document.querySelectorAll('style'), (style) => style.textContent ?? '').join('');

/** The rules emotion wrote for this element's own classes: the sheet keeps every earlier test's rules too. */
const rulesOf = (element: HTMLElement): string =>
  Array.from(element.classList, (name) => allCss().match(new RegExp(`\\.${name}\\{[^}]*\\}`, 'u'))?.[0] ?? '').join('');

describe('Text (web): lines and the inverse ink (FUT-7083)', () => {
  it('clamps to n lines with an ellipsis on a block of its own', () => {
    render(<Text lines={2} dataTestId="item">Pizza grande meia calabresa meia quatro queijos com borda recheada</Text>);
    expect(screen.getByTestId('item')).toHaveStyle({ overflow: 'hidden' });
    expect(rulesOf(screen.getByTestId('item'))).toMatch(/display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2;overflow:hidden;min-width:0;/u);
  });

  it('lets truncate win over lines, and clamps nothing for a line count that is not a whole number from 1', () => {
    render(
      <>
        <Text truncate lines={3} dataTestId="both">a</Text>
        <Text lines={0} dataTestId="zero">b</Text>
        <Text lines={1.5} dataTestId="half">c</Text>
      </>,
    );
    expect(screen.getByTestId('both')).toHaveStyle({ display: 'block' });
    for (const id of ['both', 'zero', 'half']) expect(rulesOf(screen.getByTestId(id))).not.toContain('line-clamp');
  });

  it('draws the inverse ink in the page surface whatever the colour, in both modes', () => {
    const light = createUiTheme();
    const dark = createUiTheme({ mode: 'dark' });
    for (const theme of [light, dark]) {
      const source = {
        mode: theme.palette.mode,
        text: theme.palette.text,
        paper: theme.palette.background.paper,
        page: theme.palette.background.default,
        role: theme.palette.danger,
      };
      expect(inkOf('danger', 'inverse', source)).toBe(theme.palette.background.paper);
      expect(inkOf('neutral', 'inverse', source)).toBe(theme.palette.background.paper);
      expectHeldFrom(inkOf('danger', 'main', source), theme.palette.danger.main, [source.paper, source.page]);
      expect(inkOf('danger', 'inverseDefault', source)).toBe(theme.palette.background.default);
    }
    // A host whose page ground and surface differ gets each where it asks.
    const split = { mode: 'dark' as const, text: dark.palette.text, paper: '#1e1e1e', page: '#121212' };
    expect([inkOf('neutral', 'inverse', split), inkOf('neutral', 'inverseDefault', split)]).toEqual(['#1e1e1e', '#121212']);
    render(<Text ink="inverse" color="secondary" dataTestId="on-ink">Agora</Text>);
    expect(screen.getByTestId('on-ink')).toHaveStyle({ color: light.palette.background.paper });
  });
});

describe('Text (web): a fixed step of a role (FUT-7083)', () => {
  it('draws the light or dark step in both modes, and the text inks as they are', () => {
    for (const theme of [createUiTheme(), createUiTheme({ mode: 'dark' })]) {
      const source = {
        mode: theme.palette.mode,
        text: theme.palette.text,
        paper: theme.palette.background.paper,
        page: theme.palette.background.default,
        role: theme.palette.warning,
      };
      expectHeldFrom(inkOf('warning', 'dark', source), theme.palette.warning.dark, [source.paper, source.page]);
      expectHeldFrom(inkOf('warning', 'light', source), theme.palette.warning.light, [source.paper, source.page]);
      expect(inkOf('neutral', 'dark', source)).toBe(theme.palette.text.primary);
      expect(inkOf('secondary', 'light', source)).toBe(theme.palette.text.secondary);
    }
    render(<Text color="warning" ink="dark" dataTestId="late">Atrasado</Text>);
    expectHeldFrom(getComputedStyle(screen.getByTestId('late')).color, createUiTheme().palette.warning.dark, ['#fff']);
  });
});


const expectOnFill = (ink: string, role: { main: string; contrastText: string }): void => {
  if (exactSeen(role.contrastText, role.main) >= 4.5) expect(ink).toBe(role.contrastText);
  else expect(exactSeen(ink, role.main)).toBeGreaterThanOrEqual(4.5);
};

describe('Text (web): the ink on a role\'s fill (FUT-7441)', () => {
  it('draws the role\'s contrastText in both modes where it reads, else the other ink, and the text inks as they are', () => {
    for (const theme of [createUiTheme(), createUiTheme({ mode: 'dark' })]) {
      const source = {
        mode: theme.palette.mode,
        text: theme.palette.text,
        paper: theme.palette.background.paper,
        page: theme.palette.background.default,
        role: theme.palette.primary,
      };
      const on = (fill: string) => ({ ...source, theme: wordsAsTyped(theme, fill) });
      expectOnFill(inkOf('primary', 'onFill', on(theme.palette.primary.main)), theme.palette.primary);
      expectOnFill(inkOf('danger', 'onFill', { ...on(theme.palette.danger.main), role: theme.palette.danger }), theme.palette.danger);
      expect(inkOf('neutral', 'onFill', source)).toBe(theme.palette.text.primary);
      expect(inkOf('secondary', 'onFill', source)).toBe(theme.palette.text.secondary);
    }
  });

  it('draws dark ink on a yellow brand fill, at 4.5:1 or more', () => {
    const yellow = '#ffd600';
    const mui = createTheme({ palette: { primary: { main: yellow } } });
    render(
      <ThemeProvider theme={mui}>
        <Text color="primary" ink="onFill" dataTestId="on-yellow">cartão</Text>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('on-yellow')).toHaveStyle({ color: mui.palette.primary.contrastText });
    expect(getContrastRatio(mui.palette.primary.contrastText, yellow)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(mui.palette.primary.contrastText, '#fff')).toBeGreaterThan(4.5);
  });
});

describe('Text (web): balance', () => {
  it.each([['span', undefined], ['p', 'p']] as const)('balances a %s as a block of its own', (tag, as) => {
    render(<Text as={as} balance dataTestId="question">Desconectar a impressora 1?</Text>);
    const question = screen.getByTestId('question');
    expect(question.tagName.toLowerCase()).toBe(tag);
    expect(question).toHaveStyle({ display: 'block' });
    expect(rulesOf(question)).toContain('text-wrap:balance');
    expect(question).not.toHaveAttribute('balance');
  });

  it('declares nothing when unset', () => {
    render(<Text dataTestId="plain">Desconectar a impressora 1?</Text>);
    expect(rulesOf(screen.getByTestId('plain'))).not.toContain('text-wrap');
    expect(rulesOf(screen.getByTestId('plain'))).not.toContain('display:block');
  });

  it('leaves a one-line text on one line: text-wrap would undo nowrap', () => {
    render(
      <>
        <Text balance noWrap dataTestId="nowrap">12 pratos</Text>
        <Text balance truncate dataTestId="truncate">12 pratos</Text>
      </>,
    );
    expect(rulesOf(screen.getByTestId('nowrap'))).not.toContain('text-wrap');
    expect(rulesOf(screen.getByTestId('truncate'))).not.toContain('text-wrap');
  });

  it('balances a clamped text and keeps the clamp\'s own box', () => {
    render(<Text balance lines={2} dataTestId="clamped">Desconectar a impressora 1?</Text>);
    const rules = rulesOf(screen.getByTestId('clamped'));
    expect(rules).toContain('text-wrap:balance');
    expect(rules).toContain('display:-webkit-box');
    expect(rules.lastIndexOf('display:-webkit-box')).toBeGreaterThan(rules.lastIndexOf('display:block'));
  });
});
