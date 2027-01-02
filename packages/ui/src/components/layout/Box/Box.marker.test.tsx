import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxProps } from './Box.types';
import { mix } from '../../../tokens/color';
import { Text } from '../../typography/Text/Text';

/** A colour as the browser writes it back. */
const asComputed = (color: string): string => {
  const probe = document.createElement('div');
  probe.style.backgroundColor = color;
  return probe.style.backgroundColor;
};

describe.each(['light', 'dark'] as const)('a Box drawn as a marker (web, %s)', (mode) => {
  const theme = createTheme({ palette: { mode } });
  const { palette } = theme;
  const draw = (props: Omit<BoxProps, 'ref'>, children?: React.ReactNode): CSSStyleDeclaration => {
    render(<ThemeProvider theme={theme}><Box {...props} dataTestId="box">{children}</Box></ThemeProvider>);
    return getComputedStyle(screen.getByTestId('box'));
  };

  it('draws a border on the edges of a list, and none on the one left out', () => {
    const edge = draw({ bordered: ['top', 'bottom', 'left'], borderWidth: 1.5 });
    expect([edge.borderTopWidth, edge.borderRightWidth, edge.borderBottomWidth, edge.borderLeftWidth]).toEqual(['1.5px', '0px', '1.5px', '1.5px']);
    expect(edge.borderTopStyle).toBe('solid');
  });

  it('lays a see-through bg or tint over an opaque ground', () => {
    const box = draw({ bg: 'selected', ground: 'default' });
    expect(box.backgroundColor).toBe(asComputed(palette.background.default));
    expect(box.backgroundImage.replace(/\s/gu, '')).toBe(`linear-gradient(180deg,${palette.action.selected},${palette.action.selected})`.replace(/\s/gu, ''));
  });

  it('draws no ground under a box that paints nothing', () => {
    const box = draw({ ground: 'paper' });
    expect(box.backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(box.backgroundImage).toBe('');
  });

  it.each([['below', 'top', 'bottom'], ['above', 'bottom', 'top']] as const)('hangs %s the box it stands in, centred across it', (side, set, unset) => {
    const box = draw({ hang: { side, gap: 6 } });
    expect(box.position).toBe('absolute');
    expect(box.left).toBe('50%');
    expect(box.transform).toBe('translateX(-50%)');
    expect(box[set]).toBe('calc(100% + 6px)');
    expect(box[unset]).toBe('');
  });

  it('draws words and edges for a white that stays white by night', () => {
    const edge = draw(
      { bg: 'white', bordered: true, borderColor: 'warning', borderStep: 'onWhite' },
      <>
        <Text color="warning" ink="onWhite" dataTestId="role">3</Text>
        <Text ink="onWhite" dataTestId="body">3</Text>
      </>,
    ).borderTopColor;
    const onWhite = asComputed(mode === 'dark' ? mix(palette.warning.main, '#000', 0.35) : palette.warning.main);
    expect(edge).toBe(onWhite);
    expect(getComputedStyle(screen.getByTestId('role')).color).toBe(onWhite);
    expect(getComputedStyle(screen.getByTestId('body')).color).toBe('rgba(0, 0, 0, 0.87)');
  });

  it('draws the day\'s body ink as a faint edge on white in both schemes', () => {
    expect(draw({ bordered: true, borderColor: 'text', borderStep: 'onWhite', borderAlpha: 0.3 }).borderTopColor).toBe('rgba(0, 0, 0, 0.3)');
  });

  it('draws the ink of a fill as the theme types it', () => {
    draw({ bg: 'warning' }, <Text color="warning" ink="onFillAsTyped" dataTestId="word">7 min</Text>);
    expect(getComputedStyle(screen.getByTestId('word')).color).toBe(asComputed(palette.warning.contrastText));
  });
});
