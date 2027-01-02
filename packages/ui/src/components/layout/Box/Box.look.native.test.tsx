import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import type { BoxShadow } from './box-look';
import { nativeBoxLayout, resolveBoxLayout } from './box-layout';
import { UiProvider } from '../../../provider/UiProvider.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { RowButton } from '../RowButton/RowButton.native';

const theme = createUiTheme();
const native = (props: Parameters<typeof resolveBoxLayout>[0]) => nativeBoxLayout(resolveBoxLayout(props, theme));

/** FUT-8509: the look props of the native `Box`, set and unset. */
describe('Box (native): shadow', () => {
  it.each<[BoxShadow, string]>([
    ['xs', '0 1px 2px rgba(0, 0, 0, 0.05)'],
    ['sm', '0 1px 4px rgba(0, 0, 0, 0.2)'],
    ['md-tight', '0 2px 6px rgba(0, 0, 0, 0.18)'],
    ['md-faint', '0 2px 8px rgba(0, 0, 0, 0.08)'],
    ['md-soft', '0 2px 8px rgba(0, 0, 0, 0.2)'],
    ['md', '0 2px 8px rgba(0, 0, 0, 0.22)'],
    ['md-strong', '0 2px 8px rgba(0, 0, 0, 0.25)'],
    ['md-left', '-2px 0 6px rgba(0, 0, 0, 0.22)'],
    ['md-right', '2px 0 6px rgba(0, 0, 0, 0.22)'],
    ['lg', '0 12px 18px rgba(0, 0, 0, 0.3)'],
  ])('draws %s with React Native\'s boxShadow', (shadow, drawn) => {
    expect(native({ shadow })).toEqual({ boxShadow: drawn });
  });

  it('draws in the theme\'s body ink with shadowColor, and nothing with no shadow', () => {
    expect(native({ shadow: 'lg', shadowColor: 'text' })).toEqual({ boxShadow: `0 12px 18px ${alpha(theme.palette.text.primary, 0.3)}` });
    expect(native({ shadowColor: 'text' })).toEqual({});
    expect(native({ shadow: 'none' })).toEqual({});
  });

  it('paints on a Box, a scrolling Box and a RowButton, and nothing when unset', () => {
    render(
      <>
        <Box shadow="md" testID="box" />
        <Box shadow="md" scroll testID="scroller" />
        <RowButton shadow="md" onClick={() => undefined} aria-label="Abrir" testID="row" />
        <Box testID="unset" />
      </>,
    );
    for (const id of ['box', 'scroller', 'row']) expect(getComputedStyle(screen.getByTestId(id)).boxShadow).toContain('2px 8px');
    expect(getComputedStyle(screen.getByTestId('scroller-viewport')).boxShadow).toBe('');
    expect(getComputedStyle(screen.getByTestId('unset')).boxShadow).toBe('');
  });
});

describe('Box (native): cursor, bgFade, grayscale', () => {
  it('writes no zoom-in, which React Native has not', () => {
    expect(native({ cursor: 'zoom-in' })).toEqual({});
    expect(native({ cursor: 'pointer' })).toEqual({ cursor: 'pointer' });
    expect(native({ cursor: 'default' })).toEqual({ cursor: 'auto' });
  });

  it('writes no help either', () => {
    expect(native({ cursor: 'help' })).toEqual({});
  });

  it('writes no not-allowed either', () => {
    expect(native({ cursor: 'not-allowed' })).toEqual({});
  });

  it.each(['light', 'dark'] as const)('draws a fading ground solid in %s, as the same bg without it', (mode) => {
    const scheme = createUiTheme({ mode });
    render(
      <UiProvider theme={scheme}>
        <Box bg="paper" bgFade testID="fade" /><Box bg="paper" testID="flat" />
      </UiProvider>,
    );
    const [fade, flat] = [screen.getByTestId('fade'), screen.getByTestId('flat')];
    expect(fade.className).toBe(flat.className);
    expect(fade.getAttribute('style')).toBe(flat.getAttribute('style'));
    expect(fade.getAttributeNames().map((name) => name.toLowerCase())).not.toContain('bgfade');
    expect(resolveBoxLayout({ bg: 'paper', bgFade: true }, scheme)).toEqual({ backgroundColor: scheme.palette.background.paper });
  });

  it('fades to 0.4 in place of the inert dim, times an opacity of its own', () => {
    expect(native({ grayscale: 'faded' })).toEqual({ opacity: 0.4 });
    expect(native({ grayscale: 'faded', opacity: 0.5 })).toEqual({ opacity: 0.2 });
    expect(native({ grayscale: true })).toEqual({});
    render(<><Box grayscale="faded" inert testID="box" /><Box inert testID="inert" /></>);
    expect(getComputedStyle(screen.getByTestId('box')).opacity).toBe('0.4');
    expect(getComputedStyle(screen.getByTestId('inert')).opacity).toBe('0.38');
  });

  it('accepts transition="filter" and draws the end state at once', () => {
    render(<><Box transition="filter" testID="box" /><Box testID="still" /></>);
    expect(screen.getByTestId('box').className).toBe(screen.getByTestId('still').className);
    expect(screen.getByTestId('box').getAttributeNames()).not.toContain('transition');
  });
});
