import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Text } from './Text';
import { muiThemeOptionsFrom } from '../../../provider/mui-bridge';
import { blend, decomposeColor, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { expectHeldFrom, expectQuieter } from '../../../tokens/__tests__/held-from';
import { SOFT_SIGNAL_OPACITY } from '../../../tokens/surfaces.core';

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

/** The shared contract's test-id spellings reach the DOM as `data-testid` and nothing else. */
describe('Text (web)', () => {
  it('honours testID, dataTestId and data-testid', () => {
    render(
      <>
        <Text testID="a">a</Text>
        <Text dataTestId="b">b</Text>
        <Text {...{ 'data-testid': 'c' }}>c</Text>
      </>,
    );
    for (const id of ['a', 'b', 'c']) {
      const el = screen.getByTestId(id);
      expect(el).not.toHaveAttribute('testID');
      expect(el).not.toHaveAttribute('dataTestId');
    }
  });

  it('paints the body scale from the shared metrics', () => {
    render(
      <>
        <Text size="xs" dataTestId="xs">x</Text>
        <Text size="xl" dataTestId="xl">x</Text>
        <Text variant="heading" dataTestId="h">x</Text>
      </>,
    );
    expect(screen.getByTestId('xs')).toHaveStyle({ fontSize: '0.75rem' });
    expect(screen.getByTestId('xl')).toHaveStyle({ fontSize: '1.25rem' });
    expect(screen.getByTestId('h')).toHaveStyle({ fontWeight: '600' });
  });

  it('draws a role\'s dark step by day and light step by night on a tint', () => {
    const day = createTheme();
    const night = createTheme({ palette: { mode: 'dark' } });
    render(
      <>
        <Text color="warning" ink="onTint" dataTestId="day">x</Text>
        <Text color="warning" dataTestId="main">x</Text>
      </>,
    );
    const paint = (id: string): string => getComputedStyle(screen.getByTestId(id)).color;
    const tint = blend('#fff', day.palette.warning.main, SOFT_SIGNAL_OPACITY);
    expectHeldFrom(paint('day'), day.palette.warning.dark, [tint]);
    expectHeldFrom(paint('main'), day.palette.warning.main, ['#fff']);
    render(
      <ThemeProvider theme={night}>
        <Text color="danger" ink="onTint" dataTestId="night">x</Text>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('night')).toHaveStyle({ color: night.palette.error.light });
  });

  it('draws the muted ink on a tint between the muted and body inks, at 4.5:1, day and night', () => {
    for (const theme of [createTheme(), createTheme({ palette: { mode: 'dark' } })]) {
      const id = `quiet-${theme.palette.mode}`;
      render(
        <ThemeProvider theme={theme}>
          <Text color="secondary" ink="onTint" dataTestId={id}>x</Text>
        </ThemeProvider>,
      );
      const drawn = getComputedStyle(screen.getByTestId(id)).color;
      expectQuietInkOnWash(drawn, theme.palette.text, theme.palette.background.paper);
    }
  });

  it('keeps a noWrap text on one line and leaves the attribute off the DOM', () => {
    render(<Text noWrap dataTestId="one">faltam 18 min</Text>);
    expect(screen.getByTestId('one')).toHaveStyle({ whiteSpace: 'nowrap' });
    expect(screen.getByTestId('one')).not.toHaveAttribute('noWrap');
    expect(screen.getByTestId('one')).not.toHaveAttribute('ink');
  });

  it('breaks a long unbroken word anywhere with wrapAnywhere and leaves the attribute off the DOM', () => {
    render(
      <>
        <Text wrapAnywhere dataTestId="wrapped">Maximiliano-Bartolomeu-de-Albuquerque-Cavalcanti</Text>
        <Text dataTestId="plain">Maximiliano</Text>
      </>,
    );
    expect(screen.getByTestId('wrapped')).toHaveStyle({ overflowWrap: 'anywhere' });
    expect(screen.getByTestId('wrapped')).not.toHaveAttribute('wrapAnywhere');
    expect(screen.getByTestId('plain')).not.toHaveStyle({ overflowWrap: 'anywhere' });
  });

  it('renders the element `as` asks for', () => {
    render(<Text as="p" dataTestId="p">x</Text>);
    expect(screen.getByTestId('p').tagName).toBe('P');
  });

  it('aligns its lines with `align`, in CSS\'s own start/center/end', () => {
    render(
      <>
        <Text align="start" dataTestId="start">x</Text>
        <Text align="center" dataTestId="center">x</Text>
        <Text align="end" dataTestId="end">x</Text>
      </>,
    );
    expect(screen.getByTestId('start')).toHaveStyle({ textAlign: 'start' });
    expect(screen.getByTestId('center')).toHaveStyle({ textAlign: 'center', display: 'block' });
    expect(screen.getByTestId('end')).toHaveStyle({ textAlign: 'end' });
    // A prop, not an attribute: MUI's Typography never sees it.
    expect(screen.getByTestId('center')).not.toHaveAttribute('align');
  });

  it('sets an overline in capitals, tracked out, semibold and unfaded, at the caption size', () => {
    render(
      <>
        <Text variant="overline" as="h3" dataTestId="overline">Uso</Text>
        <Text variant="overline" weight="bold" dataTestId="bold">Uso</Text>
      </>,
    );
    const overline = screen.getByTestId('overline');
    expect(overline.tagName).toBe('H3');
    expect(overline).toHaveStyle({ textTransform: 'uppercase', letterSpacing: '0.04em', fontWeight: '600', fontSize: '0.75rem' });
    expect(overline).not.toHaveStyle({ opacity: '0.8' });
    // The words stay as written: the capitals are drawn, so a screen reader reads the word, not its letters.
    expect(overline.textContent).toBe('Uso');
    expect(screen.getByTestId('bold')).toHaveStyle({ fontWeight: '700' });
  });

  it('draws a caption quieter with no opacity unless told not to, and never sees fade as an attribute', () => {
    render(
      <>
        <Text variant="caption" dataTestId="faded">x</Text>
        <Text variant="caption" fade={false} dataTestId="full">x</Text>
      </>,
    );
    const [faded, full] = ['faded', 'full'].map((id) => getComputedStyle(screen.getByTestId(id)));
    expect([faded?.opacity, full?.opacity]).toEqual(['', '']);
    expectQuieter(faded?.color ?? '', full?.color ?? '', '#fff');
    expect(screen.getByTestId('full')).not.toHaveAttribute('fade');
  });

  it('keeps every caption at full ink where the theme says so, but one whose own `fade` asks for less', () => {
    render(
      <ThemeProvider theme={createTheme(muiThemeOptionsFrom(createUiTheme({ captionFade: false })))}>
        <Text variant="caption" dataTestId="kept">x</Text>
        <Text variant="caption" fade dataTestId="asked">x</Text>
        <Text variant="body" dataTestId="body">x</Text>
      </ThemeProvider>,
    );
    const [kept, asked, body] = ['kept', 'asked', 'body'].map((id) => getComputedStyle(screen.getByTestId(id)).color);
    expect(kept).toBe(body);
    expectQuieter(asked ?? '', body ?? '', '#fff');
  });

  it('draws a figure at 28px, bold, on a 1.1 line, unless told otherwise', () => {
    render(
      <>
        <Text variant="figure" dataTestId="figure">12</Text>
        <Text variant="figure" size={40} weight="medium" lineHeight={1} dataTestId="told">12</Text>
      </>,
    );
    expect(screen.getByTestId('figure')).toHaveStyle({ fontSize: '1.75rem', fontWeight: '700', lineHeight: '1.1' });
    expect(screen.getByTestId('told')).toHaveStyle({ fontSize: '2.5rem', fontWeight: '500', lineHeight: '1' });
  });
});
