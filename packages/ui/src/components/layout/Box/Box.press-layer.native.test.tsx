import { render } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

const realOs = ReactNative.Platform.OS;

afterEach(() => {
  vi.restoreAllMocks();
  ReactNative.Platform.OS = realOs;
});

/** The props the native `Box` handed its outer `View`, on the platform named. */
function outerView(props: BoxProps, os: typeof ReactNative.Platform.OS = 'android'): ReactNative.ViewProps {
  ReactNative.Platform.OS = os;
  const RealView = ReactNative.View;
  const seen: ReactNative.ViewProps[] = [];
  const Recording = React.forwardRef<ReactNative.View, ReactNative.ViewProps>(({ collapsable: _kept, ...viewProps }, ref) => {
    seen.push({ ...viewProps, collapsable: _kept });
    return <RealView ref={ref} {...viewProps} />;
  });
  vi.spyOn(ReactNative, 'View', 'get').mockReturnValue(Recording as unknown as typeof ReactNative.View);
  render(
    <UiProvider theme={createUiTheme({ mode: 'light' })}>
      <Box testID="box" {...props} />
    </UiProvider>,
  );
  vi.restoreAllMocks();
  const outer = seen.find((each) => each.testID === 'box');
  if (outer === undefined) throw new Error('the box drew no view');
  return outer;
}

const LAYER: BoxProps = { position: 'absolute', top: 'px(-8)', bottom: 'px(-8)', left: 0, right: 0 };

/** FUT-9595: a device draws no view for a box that only lays out, and lands a touch on no other. */
describe('Box pressLayer (native)', () => {
  it.each(['android', 'ios'] as const)('keeps an empty press layer a view of its own on %s', (os) => {
    expect(outerView({ ...LAYER, pressLayer: true }, os).collapsable).toBe(false);
  });

  it('places the layer where it was asked, with no style of its own', () => {
    expect(ReactNative.StyleSheet.flatten(outerView({ ...LAYER, pressLayer: true }).style)).toEqual({ position: 'absolute', top: -8, bottom: -8, left: 0, right: 0 });
  });

  it('keeps the outer view of a scrolling box too', () => {
    expect(outerView({ scroll: true, pressLayer: true }).collapsable).toBe(false);
  });

  it('leaves a box that does not ask as it was, free to be flattened', () => {
    expect(outerView(LAYER)).not.toHaveProperty('collapsable', false);
    expect(outerView({ ...LAYER, pressLayer: false }).collapsable).toBeUndefined();
  });

  it('writes nothing to a page react-native-web draws: the same element with it and without', () => {
    const drawn = (pressLayer: boolean): string =>
      render(
        <UiProvider theme={createUiTheme({ mode: 'light' })}>
          <Box testID="box" {...LAYER} pressLayer={pressLayer} />
        </UiProvider>,
      ).container.innerHTML;
    const plain = drawn(false);
    expect(plain).toContain('data-testid="box"');
    expect(drawn(true)).toBe(plain);
  });
});
