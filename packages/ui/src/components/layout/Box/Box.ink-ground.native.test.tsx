import { render } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import type { BoxProps } from './Box.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';

const realOs = ReactNative.Platform.OS;

afterEach(() => {
  vi.restoreAllMocks();
  ReactNative.Platform.OS = realOs;
});

/** The style the native `Box` handed its outer `View`, flattened, on the platform named. */
function outerStyle(props: BoxProps, os: typeof ReactNative.Platform.OS = 'android', mode: 'light' | 'dark' = 'light'): ReactNative.ViewStyle {
  ReactNative.Platform.OS = os;
  const RealView = ReactNative.View;
  const seen: ReactNative.ViewProps[] = [];
  const Recording = React.forwardRef<ReactNative.View, ReactNative.ViewProps>((viewProps, ref) => {
    seen.push(viewProps);
    return <RealView ref={ref} {...viewProps} />;
  });
  vi.spyOn(ReactNative, 'View', 'get').mockReturnValue(Recording as unknown as typeof ReactNative.View);
  render(
    <UiProvider theme={createUiTheme({ mode })}>
      <Box testID="box" {...props} />
    </UiProvider>,
  );
  vi.restoreAllMocks();
  return ReactNative.StyleSheet.flatten(seen.find((each) => each.testID === 'box')?.style) as ReactNative.ViewStyle;
}

describe.each(['light', 'dark'] as const)('Box ink grounds (native, %s)', (mode) => {
  const theme = createUiTheme({ mode });

  it('paints inverse-opaque as the ink flattened onto the paper, with no alpha', () => {
    const painted = outerStyle({ bg: 'inverse-opaque' }, 'android', mode).backgroundColor;
    expect(painted).toBe(blend(theme.palette.background.paper, theme.palette.text.primary, 0.9));
    expect(painted).toMatch(/^rgb\(/);
  });

  it('leaves inverse as the body ink itself', () => {
    expect(outerStyle({ bg: 'inverse' }, 'android', mode).backgroundColor).toBe(theme.palette.text.primary);
  });
});

describe('Box androidElevation (native)', () => {
  it('raises a layered box on Android when asked', () => {
    expect(outerStyle({ position: 'absolute', zIndex: 40, androidElevation: 40 })).toEqual({ position: 'absolute', zIndex: 40, elevation: 40 });
  });

  it('raises a scrolling box on its outer view', () => {
    expect(outerStyle({ scroll: true, androidElevation: 8 }).elevation).toBe(8);
  });

  it('leaves a box that only names a zIndex as it was', () => {
    expect(outerStyle({ position: 'absolute', zIndex: 40 })).toEqual({ position: 'absolute', zIndex: 40 });
    expect(outerStyle({ zIndex: 'modal', scroll: true })).not.toHaveProperty('elevation');
  });

  it('writes no elevation on iOS', () => {
    expect(outerStyle({ zIndex: 40, androidElevation: 40 }, 'ios')).toEqual({ zIndex: 40 });
  });
});
