import * as React from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { PasswordStrengthVariant } from './PasswordStrength.base';
import { barPaint, dialPaint, stepPaint } from './PasswordStrength.look';
import {
  BAR,
  DIAL,
  MOTION,
  STEPS,
  stepStates,
  strengthTone,
  type StepState,
  type StrengthTone,
} from './PasswordStrength.metrics';
import { CSS_EASE } from '../../../platform/entrance.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { drop } from '../../../tokens/shadow';
import type { UiPaletteColor, UiTheme } from '../../../tokens/theme';
import { CircularDial } from '../../data-display/Progress/Progress.dial.native';
import {
  CIRCULAR_ROTATION_DEG,
  CIRCULAR_VIEWBOX,
  circularCircumference,
  circularDashOffset,
} from '../../data-display/Progress/Progress.metrics';

/** MUI's `error` is `danger` in the native theme. */
export const tonePalette = (theme: UiTheme, tone: StrengthTone): UiPaletteColor =>
  theme.palette[tone === 'error' ? 'danger' : tone];

interface GradientStop {
  color: string;
  /** The share of the colour that is painted. */
  share: number;
}

/** A gradient over the box it is in, corner to corner. It is stretched, so it needs no measure. */
export function GradientFill({ from, to }: { from: GradientStop; to: GradientStop }): React.JSX.Element {
  // `useId` writes `:` or `«»`, which a `url(#…)` cannot carry.
  const id = `strength${React.useId().replace(/\W/g, '')}`;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2="1">
          <Stop offset={0} stopColor={from.color} stopOpacity={from.share} />
          <Stop offset={1} stopColor={to.color} stopOpacity={to.share} />
        </LinearGradient>
      </Defs>
      <Rect width="1" height="1" fill={`url(#${id})`} />
    </Svg>
  );
}

/** The bar's far end, eased to each new strength; at once for a person who asked for less motion. */
function useEasedStrength(strength: number, animated: boolean): Animated.Value {
  const reduced = useReducedMotion();
  const eased = React.useRef(new Animated.Value(strength)).current;
  React.useEffect(() => {
    const timing = Animated.timing(eased, {
      toValue: strength,
      duration: animated && !reduced ? MOTION.changeMs : 0,
      easing: CSS_EASE,
      // `left` is a layout property, which the native driver cannot move.
      useNativeDriver: false,
    });
    timing.start();
    return () => timing.stop();
  }, [strength, animated, reduced, eased]);
  return eased;
}

interface MeterProps {
  strength: number;
  animated: boolean;
}

/** The fill is as wide as the track and slides in from the left, as MUI's bar does. */
function LinearMeter({ strength, animated }: MeterProps): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const eased = useEasedStrength(strength, animated);
  const paint = barPaint(theme, tonePalette(theme, strengthTone(strength)));
  const radius = BAR.radius * fontScale;
  return (
    <View
      style={{
        height: BAR.height * fontScale,
        borderRadius: radius,
        overflow: 'hidden',
        backgroundColor: paint.track,
      }}
    >
      <Animated.View
        testID="strength-bar-fill"
        style={{
          position: 'absolute',
          top: 0,
          bottom: 0,
          width: '100%',
          left: eased.interpolate({ inputRange: [0, 100], outputRange: ['-100%', '0%'] }),
          borderRadius: radius,
          backgroundColor: paint.fill,
        }}
      />
    </View>
  );
}

const DIAL_THICKNESS = ((DIAL.size - DIAL.centre) / 2 / DIAL.size) * CIRCULAR_VIEWBOX;

function CircularMeter({ strength }: Pick<MeterProps, 'strength'>): React.JSX.Element {
  const theme = useUiTheme();
  // The dial grows with the figure inside it.
  const { fontScale } = useWindowDimensions();
  const diameter = DIAL.size * fontScale;
  const centre = DIAL.centre * fontScale;
  const paint = dialPaint(theme, strength);
  return (
    <View
      style={[
        styles.dial,
        {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          boxShadow: drop(DIAL.shadowOffset, DIAL.shadowBlur, paint.glow),
        },
      ]}
    >
      <View style={StyleSheet.absoluteFill}>
        <CircularDial
          diameter={diameter}
          thickness={DIAL_THICKNESS}
          stroke={paint.track}
        />
      </View>
      {strength > 0 ? (
        <View
          testID="strength-arc"
          style={[StyleSheet.absoluteFill, { transform: [{ rotate: `${CIRCULAR_ROTATION_DEG}deg` }] }]}
        >
          <CircularDial
            diameter={diameter}
            thickness={DIAL_THICKNESS}
            stroke={paint.fill}
            strokeDasharray={circularCircumference(DIAL_THICKNESS)}
            strokeDashoffset={circularDashOffset(strength, DIAL_THICKNESS)}
          />
        </View>
      ) : null}
      <View
        style={[
          styles.centre,
          { width: centre, height: centre, borderRadius: centre / 2, backgroundColor: theme.palette.background.paper },
        ]}
      >
        <Text
          numberOfLines={1}
          style={[muiTypeStyle(theme, 'h6'), { fontWeight: 'bold', color: theme.palette.text.primary }]}
        >
          {strength}%
        </Text>
      </View>
    </View>
  );
}

function Step({ state }: { state: StepState }): React.JSX.Element {
  const theme = useUiTheme();
  const { fontScale } = useWindowDimensions();
  const { success, warning } = theme.palette;
  const paint = stepPaint(theme, state === 'completed' ? success : warning);
  return (
    <View
      testID={`strength-step-${state}`}
      style={{
        flex: 1,
        height: STEPS.height * fontScale,
        borderRadius: STEPS.radius * fontScale,
        backgroundColor: state === 'idle' ? paint.track : paint.fill,
        boxShadow: state === 'completed' ? drop(STEPS.shadowOffset, STEPS.shadowBlur, paint.glow) : undefined,
      }}
    />
  );
}

function StepsMeter({ strength }: Pick<MeterProps, 'strength'>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={{ flexDirection: 'row', gap: theme.spacing(1) }}>
      {stepStates(strength).map((state, index) => (
        <Step key={index} state={state} />
      ))}
    </View>
  );
}

/**
 * The meter in its three shapes, each one stop for a screen reader: its name,
 * and the band it is in, or the bare value while there is no password.
 */
export function StrengthMeter({
  variant,
  label,
  band,
  ...meter
}: MeterProps & { variant: PasswordStrengthVariant; label: string; band: string }): React.JSX.Element {
  return (
    <View
      accessible
      role="progressbar"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={meter.strength}
      aria-valuetext={band || undefined}
      testID="strength-meter"
      style={variant === 'circular' ? styles.start : null}
    >
      {variant === 'circular' ? <CircularMeter strength={meter.strength} /> : null}
      {variant === 'steps' ? <StepsMeter strength={meter.strength} /> : null}
      {variant === 'linear' ? <LinearMeter {...meter} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  start: { alignSelf: 'flex-start' },
  dial: { alignItems: 'center', justifyContent: 'center' },
  centre: { alignItems: 'center', justifyContent: 'center' },
});
