import * as React from 'react';
import { Animated, Easing, Platform, StyleSheet, type ViewStyle } from 'react-native';

import { GLOW_INNER_ALPHA, GLOW_RADIUS, PULSE_ALPHA, PULSE_DURATION_MS, PULSE_SPREAD } from './Button.metrics';
import type { UiPaletteColor } from '../../../tokens/theme';

/** The web's `::after` pulse ring: a looped scale-and-fade behind the button. */
export function Pulse({ color, radius, testID }: { color: string; radius: number; testID: string }): React.JSX.Element {
  const progress = React.useRef(new Animated.Value(0)).current;

  React.useEffect(() => {
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: PULSE_DURATION_MS,
        easing: Easing.out(Easing.ease),
        useNativeDriver: Platform.OS !== 'web',
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [progress]);

  return (
    <Animated.View
      testID={testID}
      aria-hidden
      style={[
        StyleSheet.absoluteFill,
        {
          pointerEvents: 'none',
          borderRadius: radius,
          backgroundColor: color,
          opacity: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [PULSE_ALPHA, 0, 0] }),
          transform: [
            { scale: progress.interpolate({ inputRange: [0, 0.7, 1], outputRange: [1, 1 + PULSE_SPREAD / 40, 1] }) },
          ],
        },
      ]}
    />
  );
}

/** The glow around the button: a shadow in its own colour. */
export function glowStyle(palette: UiPaletteColor): ViewStyle {
  return Platform.select<ViewStyle>({
    android: { elevation: 8 },
    default: {
      shadowColor: palette.main,
      shadowOpacity: GLOW_INNER_ALPHA,
      shadowRadius: GLOW_RADIUS,
      shadowOffset: { width: 0, height: 0 },
    },
  });
}
