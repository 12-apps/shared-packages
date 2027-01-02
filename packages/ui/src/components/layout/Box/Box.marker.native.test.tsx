import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { hangStyle } from './box-hang';
import type { BoxProps } from './Box.types.native';
import { BoxButton } from '../BoxButton/BoxButton.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { mix } from '../../../tokens/color';
import { inkOn } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { Text } from '../../typography/Text/Text.native';

/** A colour as react-native-web writes it into the page. */
const asComputed = (color: string): string => {
  const probe = document.createElement('div');
  probe.style.backgroundColor = String(ReactNative.StyleSheet.flatten({ backgroundColor: color }).backgroundColor);
  return getComputedStyle(probe).backgroundColor;
};

describe.each(['light', 'dark'] as const)('a Box drawn as a marker (native, %s)', (mode) => {
  const theme = createUiTheme({ mode });
  const { palette } = theme;
  const draw = (props: BoxProps, children?: React.ReactNode): CSSStyleDeclaration => {
    render(<UiProvider theme={theme}><Box {...props} testID="box">{children}</Box></UiProvider>);
    return getComputedStyle(screen.getByTestId('box'));
  };

  it('draws a border on the edges of a list, and none on the one left out', () => {
    const edge = draw({ bordered: ['top', 'bottom', 'left'], borderWidth: 1.5 });
    expect([edge.borderTopWidth, edge.borderRightWidth, edge.borderBottomWidth, edge.borderLeftWidth]).toEqual(['1.5px', '0px', '1.5px', '1.5px']);
  });

  it('flattens a see-through bg onto its opaque ground', () => {
    const flat = inkOn(palette.action.selected, palette.background.default);
    expect(draw({ bg: 'selected', ground: 'default' }).backgroundColor).toBe(asComputed(flat));
  });

  it('draws words and edges for a white that stays white by night', () => {
    const edge = draw(
      { bg: 'white', bordered: true, borderColor: 'warning', borderStep: 'onWhite' },
      <>
        <Text color="warning" ink="onWhite" testID="role">3</Text>
        <Text ink="onWhite" testID="body">3</Text>
      </>,
    ).borderTopColor;
    const onWhite = asComputed(mode === 'dark' ? mix(palette.warning.main, '#000', 0.35) : palette.warning.main);
    expect(edge).toBe(onWhite);
    expect(getComputedStyle(screen.getByTestId('role')).color).toBe(onWhite);
    expect(getComputedStyle(screen.getByTestId('body')).color).toBe(asComputed('rgba(0, 0, 0, 0.87)'));
  });

  it('draws a fill a step deeper, and words and edges in that colour on white', () => {
    const deep = mix(palette.warning.main, '#000', 0.22);
    expect(draw({ bg: 'warning', bgStep: 'deep' }).backgroundColor).toBe(asComputed(deep));
    cleanup();
    const edge = draw(
      { bg: 'white', bordered: true, borderColor: 'warning', borderStep: 'deepOnWhite' },
      <>
        <Text color="warning" ink="deepOnWhite" testID="role">3</Text>
        <Text ink="deepOnWhite" testID="body">3</Text>
      </>,
    ).borderTopColor;
    const onWhite = asComputed(mode === 'dark' ? mix(deep, '#000', 0.35) : deep);
    expect([edge, getComputedStyle(screen.getByTestId('role')).color]).toEqual([onWhite, onWhite]);
    expect(getComputedStyle(screen.getByTestId('body')).color).toBe(asComputed('rgba(0, 0, 0, 0.87)'));
  });

  it('draws the ink of a fill as the theme types it', () => {
    draw({ bg: 'warning' }, <Text color="warning" ink="onFillAsTyped" testID="word">7 min</Text>);
    expect(getComputedStyle(screen.getByTestId('word')).color).toBe(asComputed(palette.warning.contrastText));
  });
});

describe('hang (native)', () => {
  it('stands past the edge by a margin, where the web writes a calc()', () => {
    expect(hangStyle({ side: 'below', gap: 6 })).toEqual({ position: 'absolute', left: '50%', transform: [{ translateX: '-50%' }], top: '100%', marginTop: 6 });
    expect(hangStyle({ side: 'above', gap: 6 })).toEqual({ position: 'absolute', left: '50%', transform: [{ translateX: '-50%' }], bottom: '100%', marginBottom: 6 });
  });

  it('is what the View wears', () => {
    render(<Box hang={{ side: 'below', gap: 6 }} testID="hung" />);
    const hung = getComputedStyle(screen.getByTestId('hung'));
    expect([hung.position, hung.left, hung.top, hung.marginTop, hung.transform]).toEqual(['absolute', '50%', '100%', '6px', 'translateX(-50%)']);
  });
  it('is worn by a BoxButton too', () => {
    render(<BoxButton hang={{ side: 'above', gap: 6 }} testID="hung" />);
    const hung = getComputedStyle(screen.getByTestId('hung'));
    expect([hung.position, hung.bottom, hung.marginBottom]).toEqual(['absolute', '100%', '6px']);
  });
});
