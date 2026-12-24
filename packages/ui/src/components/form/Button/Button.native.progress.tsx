import * as React from 'react';
import { ActivityIndicator, Animated, Easing, Platform, StyleSheet, Text as RNText, View } from 'react-native';
import type { TextStyle } from 'react-native';

import type { ButtonProgress } from './Button.base';
import { BUTTON_SPINNER_SIZE } from './Button.metrics';
import { buttonProgressColors } from './Button.progress.colors';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { webData } from '../../../platform/web-data';
import { useHeldTheme } from '../../../provider/PageTheme.native';
import { declaredPair } from '../../../tokens/declared-role';
import type { UiPaletteColor } from '../../../tokens/theme';

/** MUI's `transitions.duration.short`, which the web's fill grows over. */
const FILL_DURATION_MS = 250;

/** The done part of the bar; it grows to `percent`, or jumps there under reduced motion. */
function Fill({ percent, color, testID }: { percent: number; color: string; testID: string }): React.JSX.Element {
  const reduced = useReducedMotion();
  const width = React.useRef(new Animated.Value(percent)).current;

  React.useEffect(() => {
    if (reduced) {
      width.setValue(percent);
      return undefined;
    }
    const growth = Animated.timing(width, {
      toValue: percent,
      duration: FILL_DURATION_MS,
      easing: Easing.linear,
      // A width cannot be driven natively.
      useNativeDriver: false,
    });
    growth.start();
    return () => growth.stop();
  }, [percent, reduced, width]);

  return (
    <Animated.View
      testID={testID}
      {...webData({ value: String(percent) })}
      style={[
        styles.fill,
        { backgroundColor: color, width: width.interpolate({ inputRange: [0, 100], outputRange: ['0%', '100%'] }) },
      ]}
    />
  );
}

/**
 * What gives the bar its width: the words, and the spinner beside them when no
 * fraction is known. Apart from the bar because an option of a `ChoiceRow` draws
 * it again, with no `idFor`, in the hidden copy its one-line width is read from.
 */
export function ProgressLabel({
  progress,
  label,
  idFor,
}: {
  progress: ButtonProgress;
  label: TextStyle;
  idFor?: (suffix: string) => string;
}): React.JSX.Element {
  const theme = useHeldTheme();
  return (
    <View testID={idFor?.('progress-label')} style={[styles.label, { gap: theme.spacing(1) }]}>
      {progress.fraction === null ? (
        <View aria-hidden>
          <ActivityIndicator
            size={Platform.OS === 'ios' ? 'small' : BUTTON_SPINNER_SIZE}
            color={label.color}
            testID={idFor?.('progress-spinner')}
          />
        </View>
      ) : null}
      <RNText style={[label, styles.words]}>{progress.label}</RNText>
    </View>
  );
}

/**
 * The button as the bar of what it waits for, as the web's
 * `ButtonProgressContent`: the fill behind the label, or a spinner beside it
 * when no fraction is known. The fill is clipped by a view of its own, since an
 * Android button never clips (`overflowOf`).
 */
export function ProgressContent({
  progress,
  palette,
  radius,
  label,
  idFor,
}: {
  progress: ButtonProgress;
  palette: UiPaletteColor;
  radius: number;
  label: TextStyle;
  idFor: (suffix: string) => string;
}): React.JSX.Element {
  const theme = useHeldTheme();
  const { fraction } = progress;
  const percent = Math.round(Math.min(1, Math.max(0, fraction ?? 0)) * 100);
  return (
    <>
      {fraction === null ? null : (
        // Decorative: the label carries the words, `aria-busy` the state.
        <View aria-hidden testID={idFor('progress-track')} style={[styles.clip, { borderRadius: radius }]}>
          <Fill percent={percent} color={buttonProgressColors(palette.main, palette.contrastText, theme.contrast.text, declaredPair(palette)).fill} testID={idFor('progress-fill')} />
        </View>
      )}
      <ProgressLabel progress={progress} label={label} idFor={idFor} />
    </>
  );
}

const styles = StyleSheet.create({
  clip: { ...StyleSheet.absoluteFill, overflow: 'hidden', pointerEvents: 'none' },
  fill: { position: 'absolute', top: 0, bottom: 0, left: 0 },
  label: { flexDirection: 'row', alignItems: 'center', flexShrink: 1 },
  // The label says why the button waits, so a long one wraps, as on the web, and is never cut.
  words: { flexShrink: 1 },
});
