import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box';
import type { BoxProps } from './Box.types';
import { getContrastRatio, mix } from '../../../tokens/color';
import { Icon } from '../../../icons/Icon';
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

  it('takes the black a host names for the ink on white, and plain black for one that cannot be read', () => {
    const inkWith = (black: string): string[] => {
      const named = createTheme({ palette: { mode } });
      named.palette.common.black = black;
      const { container, unmount } = render(
        <ThemeProvider theme={named}>
          <Box bg="white" bordered borderColor="text" borderStep="onWhite"><Text ink="onWhite">3</Text><Icon name="Close" ink="onWhite" /></Box>
        </ThemeProvider>,
      );
      const drawn = [screen.getByText('3'), container.querySelector('svg')!].map((one) => getComputedStyle(one).color);
      const edge = getComputedStyle(container.firstElementChild!).borderTopColor;
      unmount();
      return [...drawn, edge];
    };
    expect(inkWith('#160605')).toEqual(Array(3).fill('rgba(22, 6, 5, 0.87)'));
    expect(inkWith('var(--ink)')).toEqual(Array(3).fill('rgba(0, 0, 0, 0.87)'));
  });

  it('draws a fill a step deeper, and words and edges in that colour on white', () => {
    const deep = mix(palette.warning.main, '#000', 0.22);
    expect(draw({ bg: 'warning', bgStep: 'deep' }).backgroundColor).toBe(asComputed(deep));
    cleanup();
    const edge = draw(
      { bg: 'white', bordered: true, borderColor: 'warning', borderStep: 'deepOnWhite' },
      <>
        <Text color="warning" ink="deepOnWhite" dataTestId="role">3</Text>
        <Text ink="deepOnWhite" dataTestId="body">3</Text>
      </>,
    ).borderTopColor;
    const onWhite = asComputed(mode === 'dark' ? mix(deep, '#000', 0.35) : deep);
    expect([edge, getComputedStyle(screen.getByTestId('role')).color]).toEqual([onWhite, onWhite]);
    expect(getComputedStyle(screen.getByTestId('body')).color).toBe(asComputed('rgba(0, 0, 0, 0.87)'));
  });

  it('moves the solid fill of a signal until the ink typed for it reads', () => {
    // White on this grey reads 4.48:1, just short.
    const grey = createTheme({ palette: { mode, warning: { main: '#777', contrastText: '#fff' } } });
    render(<ThemeProvider theme={grey}><Box bg="warning" bgStep="solid" dataTestId="box" /></ThemeProvider>);
    expect(getContrastRatio('#fff', getComputedStyle(screen.getByTestId('box')).backgroundColor)).toBeGreaterThanOrEqual(4.5);
  });

  it('draws the ink of a fill as the theme types it', () => {
    draw({ bg: 'warning' }, <Text color="warning" ink="onFillAsTyped" dataTestId="word">7 min</Text>);
    expect(getComputedStyle(screen.getByTestId('word')).color).toBe(asComputed(palette.warning.contrastText));
  });
});
