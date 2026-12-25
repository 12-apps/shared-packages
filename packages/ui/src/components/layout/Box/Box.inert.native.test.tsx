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

/** The style the outer `View` draws with, flattened as React Native would. */
function drawnStyle(element: React.ReactElement, testID: string): ReactNative.ViewStyle {
  return ReactNative.StyleSheet.flatten(outerViewProps(element, testID)?.style) ?? {};
}

/**
 * An inert box with an `opacity` of its own draws that one, not the dim: a
 * reserved row at `opacity={0}` holds its room and draws nothing (FUT-9055).
 */
describe('Box inert (native) and its own opacity', () => {
  it('dims a box that sets no opacity to the disabled step', () => {
    expect(drawnStyle(<Box inert dataTestId="dim" />, 'dim').opacity).toBe(0.38);
    expect(drawnStyle(<Box inert scroll dataTestId="dim-scroll" />, 'dim-scroll').opacity).toBe(0.38);
  });

  it('draws the opacity the box sets, still out of reach', () => {
    const style = drawnStyle(<Box inert opacity={0} dataTestId="reserved" />, 'reserved');
    expect(style.opacity).toBe(0);
    expect(style.pointerEvents).toBe('none');
    expect(drawnStyle(<Box inert opacity={0} scroll dataTestId="reserved-scroll" />, 'reserved-scroll').opacity).toBe(0);
    expect(drawnStyle(<Box inert opacity={0.6} dataTestId="faint" />, 'faint').opacity).toBe(0.6);
  });

  it('hides the subtree on react-native-web, which reads aria-hidden only', () => {
    expect(outerViewProps(<Box inert dataTestId="web" />, 'web')?.['aria-hidden']).toBe(true);
    expect(outerViewProps(<Box dataTestId="shown" />, 'shown')?.['aria-hidden']).toBeUndefined();
  });
});
