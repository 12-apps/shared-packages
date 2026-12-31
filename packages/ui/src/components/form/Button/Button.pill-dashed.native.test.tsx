import { render, screen } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { Button } from './Button.native';
import type { ButtonProps } from './Button.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/**
 * Each `Pressable` writes the names of the props it is handed round itself:
 * react-native-web drops an unknown one before the DOM, a phone's view does not.
 */
vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof ReactNative>();
  const { createElement, forwardRef } = await import('react');
  const Pressable = forwardRef<ReactNative.View, ReactNative.PressableProps>((props, ref) =>
    createElement('div', { 'data-handed': Object.keys(props).join(' ') }, createElement(actual.Pressable, { ...props, ref })),
  );
  return { ...actual, Pressable };
});

/** `shape="pill"` and `borderStyle` on the native button (FUT-9455). */
describe('Button pill and dashed (native)', () => {
  const theme = createUiTheme({ mode: 'light' });
  const edgeOf = (props: ButtonProps): [string, string] => {
    const { unmount } = render(
      <UiProvider theme={theme}>
        <Button variant="outline" dataTestId="edge" {...props}>Another</Button>
      </UiProvider>,
    );
    const { borderTopStyle, borderTopLeftRadius } = getComputedStyle(screen.getByTestId('edge'));
    unmount();
    return [borderTopStyle, borderTopLeftRadius];
  };

  it('draws the field corner and a solid line when neither is asked', () => {
    expect(edgeOf({})).toEqual(['solid', `${theme.radius.field}px`]);
  });

  it.each([['at rest', {}], ['disabled', { disabled: true }], ['loading', { loading: true }]] as const)(
    'keeps the ends round and the line dashed %s',
    (_name, props) => {
      expect(edgeOf({ ...props, shape: 'pill', borderStyle: 'dashed' })).toEqual(['dashed', '999px']);
    },
  );

  it.each(['text', 'solid', 'ghost', 'gradient'] as const)('draws no line on %s, which has no border', (variant) => {
    render(
      <UiProvider theme={theme}>
        <Button variant={variant} borderStyle="dashed" dataTestId="edge">Another</Button>
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('edge')).borderTopWidth).toBe('0px');
  });

  it('keeps both props off the pressable', () => {
    render(
      <UiProvider theme={theme}>
        <Button shape="pill" borderStyle="dashed" dataTestId="edge">Another</Button>
      </UiProvider>,
    );
    const names = screen.getByTestId('edge').parentElement?.getAttribute('data-handed')?.split(' ');
    expect(names).toContain('testID');
    expect(names).not.toContain('shape');
    expect(names).not.toContain('borderStyle');
  });

  it('rounds the progress fill with the button', () => {
    render(
      <UiProvider theme={theme}>
        <Button shape="pill" progress={{ fraction: 0.5, label: 'Sending' }} dataTestId="edge">Another</Button>
      </UiProvider>,
    );
    expect(getComputedStyle(screen.getByTestId('edge-progress-track')).borderTopLeftRadius).toBe('999px');
  });
});
