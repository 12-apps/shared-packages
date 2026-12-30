import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, expectTypeOf, it } from 'vitest';

import { Text, textStyle } from './Text.native';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { expectHeldFrom, expectQuieter } from '../../../tokens/__tests__/held-from';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { SOFT_SIGNAL_OPACITY } from '../../../tokens/surfaces.core';

/**
 * Rendered through react-native-web, so `testID` is `data-testid` and the
 * resolved style is what the browser would paint. What is asserted is the
 * NUMBERS — the same ones `Text.tsx` derives its rem from — not a snapshot.
 */
const theme = createUiTheme();

/**
 * The muted ink on a tint must sit BETWEEN the muted and the body ink (its
 * alpha, as MUI's inks are translucent) and hold 4.5:1 once flattened over a
 * washed card: paper under the body ink at 8% (FUT-6981; `blend` dropped the
 * alpha and drew solid body ink).
 */
function expectQuietInkOnWash(ink: string, text: { primary: string; secondary: string }, paper: string): void {
  const alphaOf = (color: string): number => decomposeColor(color).values[3] ?? 1;
  const [low, high] = [alphaOf(text.secondary), alphaOf(text.primary)].sort((a, b) => a - b) as [number, number];
  if (low < high) {
    expect(alphaOf(ink)).toBeGreaterThan(low);
    expect(alphaOf(ink)).toBeLessThan(high);
  }
  expect(ink).not.toBe(text.primary);
  expect(ink).not.toBe(text.secondary);
  const wash = blend(paper, text.primary, 0.08);
  expect(getContrastRatio(blend(wash, ink, alphaOf(ink)), wash)).toBeGreaterThanOrEqual(4.5);
}

describe('Text (native): the web\'s tag', () => {
  it('takes `as` from a shared screen and draws the same text', () => {
    expectTypeOf<React.ComponentProps<typeof Text>['as']>().toEqualTypeOf<string | undefined>();
    render(
      <>
        <Text as="p" testID="tagged">a</Text>
        <Text testID="plain">a</Text>
      </>,
    );
    const tagged = screen.getByTestId('tagged');
    const plain = screen.getByTestId('plain');
    expect(tagged.tagName).toBe(plain.tagName);
    expect(tagged.className).toBe(plain.className);
  });
});

describe('Text (native)', () => {
  it('draws a caption quieter with no opacity, and at full ink with fade={false}', () => {
    render(
      <>
        <Text variant="caption" testID="faded">a</Text>
        <Text variant="caption" fade={false} testID="full">b</Text>
      </>,
    );
    const { faded, full } = { faded: screen.getByTestId('faded').style, full: screen.getByTestId('full').style };
    expect([faded.opacity, full.opacity]).toEqual(['', '']);
    expectQuieter(faded.color, full.color, theme.palette.background.paper);
  });

  it('keeps every caption at full ink where the theme says so, but one whose own `fade` asks for less', () => {
    render(
      <UiProvider theme={createUiTheme({ captionFade: false })}>
        <Text variant="caption" testID="kept">a</Text>
        <Text variant="caption" fade testID="asked">b</Text>
        <Text variant="body" testID="body">c</Text>
      </UiProvider>,
    );
    const [kept, asked, body] = ['kept', 'asked', 'body'].map((id) => screen.getByTestId(id).style.color);
    expect(kept).toBe(body);
    expectQuieter(asked ?? '', body ?? '', theme.palette.background.paper);
  });

  it('renders its children under the test id', () => {
    render(<Text dataTestId="greeting">Olá</Text>);
    expect(screen.getByTestId('greeting')).toHaveTextContent('Olá');
  });

  it('honours every spelling of the test id', () => {
    render(
      <>
        <Text testID="a">a</Text>
        <Text dataTestId="b">b</Text>
        <Text {...{ 'data-testid': 'c' }}>c</Text>
      </>,
    );
    for (const id of ['a', 'b', 'c']) expect(screen.getByTestId(id)).toBeInTheDocument();
  });

  it('paints the body scale at the web sizes', () => {
    const md = textStyle(theme, base({ size: 'md' }));
    expect(md.fontSize).toBe(16);
    expect(md.lineHeight).toBe(24);
    expect(textStyle(theme, base({ size: 'xs' })).fontSize).toBe(12);
    expect(textStyle(theme, base({ size: 'xl' })).fontSize).toBe(20);
    expect(textStyle(theme, base({ size: 'lg' })).lineHeight).toBeCloseTo(18 * 1.4);
  });

  it('maps colours the way the web does', () => {
    expect(textStyle(theme, base({ color: 'neutral' })).color).toBe(theme.palette.text.primary);
    expect(textStyle(theme, base({ color: 'secondary' })).color).toBe(theme.palette.text.secondary);
    expectHeldFrom(textStyle(theme, base({ color: 'danger' })).color, theme.palette.danger.main, [theme.palette.background.paper]);
    expectHeldFrom(textStyle(theme, base({ color: 'info' })).color, theme.palette.info.main, [theme.palette.background.paper]);
  });

  it('draws the step that reads on a tint with ink="onTint"', () => {
    const dark = createUiTheme({ mode: 'dark' });
    const tint = blend(theme.palette.background.paper, theme.palette.warning.main, SOFT_SIGNAL_OPACITY);
    expectHeldFrom(textStyle(theme, base({ color: 'warning', ink: 'onTint' })).color, theme.palette.warning.dark, [tint]);
    expect(textStyle(dark, base({ color: 'danger', ink: 'onTint' })).color).toBe(dark.palette.danger.light);
    for (const mode of [theme, dark]) {
      expectQuietInkOnWash(
        String(textStyle(mode, base({ color: 'secondary', ink: 'onTint' })).color),
        mode.palette.text,
        mode.palette.background.paper,
      );
    }
    expect(textStyle(theme, base({ color: 'neutral', ink: 'onTint' })).color).toBe(theme.palette.text.primary);
    expectHeldFrom(textStyle(theme, base({ color: 'warning', ink: 'main' })).color, theme.palette.warning.main, [theme.palette.background.paper]);
  });

  it('keeps a noWrap text on one line', () => {
    render(<Text noWrap testID="one">faltam 18 min</Text>);
    // react-native-web draws numberOfLines={1} as one clamped line.
    const one = screen.getByTestId('one');
    expect(getComputedStyle(one).whiteSpace).toBe('nowrap');
  });

  it('accepts wrapAnywhere without drawing it, as React Native breaks a long word itself', () => {
    render(<Text wrapAnywhere testID="long">Maximiliano-Bartolomeu-de-Albuquerque-Cavalcanti</Text>);
    const long = screen.getByTestId('long');
    expect(long).not.toHaveAttribute('wrapAnywhere');
    expect(long.textContent).toBe('Maximiliano-Bartolomeu-de-Albuquerque-Cavalcanti');
  });

  it('heading is 600 by default and keeps an explicit weight', () => {
    expect(textStyle(theme, base({ variant: 'heading' })).fontWeight).toBe('600');
    expect(textStyle(theme, base({ variant: 'heading', weight: 'light' })).fontWeight).toBe('300');
    expect(textStyle(theme, base({ variant: 'heading' })).letterSpacing).toBeCloseTo(-0.16);
  });

  it('caption shrinks only at the default size', () => {
    expect(textStyle(theme, base({ variant: 'caption' })).fontSize).toBe(12);
    expect(textStyle(theme, base({ variant: 'caption', size: 'lg' })).fontSize).toBe(18);
  });

  it('overline is the caption size in capitals, tracked out, semibold and unfaded', () => {
    const overline = textStyle(theme, base({ variant: 'overline' }));
    expect(overline.fontSize).toBe(12);
    expect(overline.textTransform).toBe('uppercase');
    expect(overline.letterSpacing).toBeCloseTo(0.48);
    expect(overline.fontWeight).toBe('600');
    expect(overline.opacity).toBeUndefined();
    expect(textStyle(theme, base({ variant: 'overline', weight: 'bold' })).fontWeight).toBe('700');
  });

  it('renders an overline with its words as written', () => {
    render(<Text variant="overline" testID="overline">Uso</Text>);
    const overline = screen.getByTestId('overline');
    expect(overline.textContent).toBe('Uso');
    expect(overline).toHaveStyle({ textTransform: 'uppercase' });
  });

  it('code sits on a primary wash inside a hairline', () => {
    const code = textStyle(theme, base({ variant: 'code' }));
    expect(code.fontSize).toBe(14);
    expect(code.backgroundColor).toBe('rgba(99, 102, 241, 0.08)');
    expect(code.borderColor).toBe('rgba(99, 102, 241, 0.12)');
    expect(code.borderRadius).toBe(2);
    expect(code.paddingVertical).toBe(2);
    expect(code.paddingHorizontal).toBe(6);
  });

  it('combines underline and strikethrough', () => {
    expect(textStyle(theme, base({ underline: true, strikethrough: true })).textDecorationLine).toBe(
      'underline line-through',
    );
    expect(textStyle(theme, base({ underline: true })).textDecorationLine).toBe('underline');
    expect(textStyle(theme, base({})).textDecorationLine).toBe('none');
  });

  it('reads the provider theme', () => {
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <Text dataTestId="dark">x</Text>
      </UiProvider>,
    );
    expect(screen.getByTestId('dark')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
  });

  it('announces a heading to assistive technology', () => {
    render(<Text variant="heading">Título</Text>);
    expect(screen.getByRole('heading')).toHaveTextContent('Título');
  });

  it('aligns its lines with `align`: start and end are left and right', () => {
    render(
      <>
        <Text align="start" dataTestId="start">x</Text>
        <Text align="center" dataTestId="center">x</Text>
        <Text align="end" dataTestId="end">x</Text>
        <Text dataTestId="unset">x</Text>
      </>,
    );
    expect(screen.getByTestId('start').style.textAlign).toBe('left');
    expect(screen.getByTestId('center').style.textAlign).toBe('center');
    expect(screen.getByTestId('end').style.textAlign).toBe('right');
    expect(textStyle(theme, base({})).textAlign).toBeUndefined();
    expect(textStyle(theme, base({ variant: 'code', align: 'center' })).textAlign).toBe('center');
  });
});

function base(over: Partial<Parameters<typeof textStyle>[1]>): Parameters<typeof textStyle>[1] {
  return {
    variant: 'body',
    color: 'neutral',
    size: 'md',
    weight: 'normal',
    italic: false,
    underline: false,
    strikethrough: false,
    ...over,
  };
}

const expectOnFill = (ink: unknown, role: { main: string; contrastText: string }): void => {
  if (exactSeen(role.contrastText, role.main) >= 4.5) expect(ink).toBe(role.contrastText);
  else expect(exactSeen(String(ink), role.main)).toBeGreaterThanOrEqual(4.5);
};

describe('Text (native): the ink on a role\'s fill (FUT-7441)', () => {

  it('draws the role\'s contrastText in both modes where it reads, else the other ink', () => {
    for (const mode of [createUiTheme(), createUiTheme({ mode: 'dark' })]) {
      expectOnFill(textStyle(wordsAsTyped(mode, mode.palette.primary.main), base({ color: 'primary', ink: 'onFill' })).color, mode.palette.primary);
      expectOnFill(textStyle(wordsAsTyped(mode, mode.palette.warning.main), base({ color: 'warning', ink: 'onFill' })).color, mode.palette.warning);
      expect(textStyle(mode, base({ color: 'neutral', ink: 'onFill' })).color).toBe(mode.palette.text.primary);
    }
  });

  it('draws dark ink on a yellow brand fill, at 4.5:1 or more', () => {
    const yellow = createUiTheme({ palette: { primary: '#ffd600' } });
    const ink = String(textStyle(yellow, base({ color: 'primary', ink: 'onFill' })).color);
    expect(ink).toBe(yellow.palette.primary.contrastText);
    expect(getContrastRatio(ink, yellow.palette.primary.main)).toBeGreaterThanOrEqual(4.5);
    expect(getContrastRatio(ink, '#fff')).toBeGreaterThan(4.5);
  });

  it('a figure is 28dp, bold, on a 1.1 line, unless told otherwise', () => {
    const figure = textStyle(theme, base({ variant: 'figure' }));
    expect(figure.fontSize).toBe(28);
    expect(figure.fontWeight).toBe('700');
    expect(figure.lineHeight).toBeCloseTo(30.8);
    const told = textStyle(theme, base({ variant: 'figure', size: 40, weight: 'medium', lineHeight: 1 }));
    expect(told).toMatchObject({ fontSize: 40, fontWeight: '500', lineHeight: 40 });
  });
});
