import { render } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';

afterEach(() => vi.restoreAllMocks());

type ViewProps = React.ComponentProps<typeof ReactNative.View>;

/** The props the native `Box` handed its outer `View`, read before react-native-web turns them into DOM. */
function outerViewProps(element: React.ReactElement, testID: string): ViewProps | undefined {
  const RealView = ReactNative.View;
  const seen: ViewProps[] = [];
  const Recording = React.forwardRef<ReactNative.View, ViewProps>((props, ref) => {
    seen.push(props);
    return <RealView ref={ref} {...props} />;
  });
  vi.spyOn(ReactNative, 'View', 'get').mockReturnValue(Recording as unknown as typeof ReactNative.View);
  render(element);
  return seen.find((props) => props.testID === testID);
}

/**
 * Native `inert` hides what the box holds from the screen reader, as the web's
 * `inert` attribute does, not only from touches (FUT-7008 R1 B2).
 */
describe('Box inert (native) and the screen reader', () => {
  it('hides the subtree from TalkBack on Android', () => {
    expect(outerViewProps(<Box inert dataTestId="android" />, 'android')?.importantForAccessibility).toBe('no-hide-descendants');
    expect(outerViewProps(<Box inert scroll dataTestId="android-scroll" />, 'android-scroll')?.importantForAccessibility).toBe('no-hide-descendants');
  });

  it('hides the subtree from VoiceOver on iOS', () => {
    expect(outerViewProps(<Box inert dataTestId="ios" />, 'ios')?.accessibilityElementsHidden).toBe(true);
    expect(outerViewProps(<Box inert scroll dataTestId="ios-scroll" />, 'ios-scroll')?.accessibilityElementsHidden).toBe(true);
  });

  it('leaves a box that is not inert in reach', () => {
    const props = outerViewProps(<Box dataTestId="open" />, 'open');
    expect(props?.importantForAccessibility).toBeUndefined();
    expect(props?.accessibilityElementsHidden).toBeUndefined();
  });
});
