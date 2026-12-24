import * as React from 'react';
import { Animated, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import type { PasswordStrengthVariant } from './PasswordStrength.base';
import {
  BAR,
  DIAL,
  MOTION,
  STEPS,
  stepStates,
  strengthBarShade,
  strengthTone,
  type StepState,
  type StrengthTone,
} from './PasswordStrength.metrics';
import { CSS_EASE } from '../../../platform/entrance.native';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { usePageTheme } from '../../../provider/PageTheme.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { alpha } from '../../../tokens/color';
import { muiTypeStyle } from '../../../tokens/mui-type';
import { roleRun } from '../../../tokens/role-run';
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
  opacity: number;
}

/** A gradient over the box it is in: left to right, or corner to corner. It is stretched, so it needs no measure. */
export function GradientFill({
  from,
  to,
  diagonal = false,
}: {
  from: GradientStop;
  to: GradientStop;
  diagonal?: boolean;
}): React.JSX.Element {
  // `useId` writes `:` or `«»`, which a `url(#…)` cannot carry.
  const id = `strength${React.useId().replace(/\W/g, '')}`;
  return (
    <Svg width="100%" height="100%" viewBox="0 0 1 1" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
      <Defs>
        <LinearGradient id={id} x1="0" y1="0" x2="1" y2={diagonal ? '1' : '0'}>
          <Stop offset={0} stopColor={from.color} stopOpacity={from.opacity} />
          <Stop offset={1} stopColor={to.color} stopOpacity={to.opacity} />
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
  const color = tonePalette(theme, strengthTone(strength))[strengthBarShade(strength)];
  const radius = BAR.radius * fontScale;
  return (
    <View
      style={{
        height: BAR.height * fontScale,
        borderRadius: radius,
        overflow: 'hidden',
        backgroundColor: alpha(theme.palette.action.disabled, BAR.trackAlpha),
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
          overflow: 'hidden',
        }}
      >
        <GradientFill from={{ color, opacity: 1 }} to={{ color, opacity: BAR.fillEndAlpha }} />
      </Animated.View>
    </View>
  );
}

const DIAL_THICKNESS = ((DIAL.size - DIAL.centre) / 2 / DIAL.size) * CIRCULAR_VIEWBOX;

function CircularMeter({ strength }: Pick<MeterProps, 'strength'>): React.JSX.Element {
  const theme = useUiTheme();
  const page = usePageTheme();
  // The dial grows with the figure inside it.
  const { fontScale } = useWindowDimensions();
  const diameter = DIAL.size * fontScale;
  const centre = DIAL.centre * fontScale;
  const ink = theme.palette.success.main;
  return (
    <View
      style={[
        styles.dial,
        {
          width: diameter,
          height: diameter,
          borderRadius: diameter / 2,
          boxShadow: drop(DIAL.shadowOffset, DIAL.shadowBlur, alpha(ink, strength / DIAL.shadowStrengthDivisor)),
        },
      ]}
    >
      <View style={StyleSheet.absoluteFill}>
        <CircularDial
          diameter={diameter}
          thickness={DIAL_THICKNESS}
          stroke={alpha(theme.palette.action.disabled, DIAL.trackAlpha)}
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
            stroke={ink}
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
          style={[muiTypeStyle(theme, 'h6'), { fontWeight: 'bold', color: page.palette.text.primary }]}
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
  const { success, warning, action } = theme.palette;
  const radius = STEPS.radius * fontScale;
  const [from = '', to = from] = roleRun(theme, state === 'completed' ? success : warning, ['main', 'light']);
  return (
    <View
      testID={`strength-step-${state}`}
      style={{
        flex: 1,
        height: STEPS.height * fontScale,
        borderRadius: radius,
        backgroundColor: state === 'idle' ? alpha(action.disabled, STEPS.idleAlpha) : undefined,
        boxShadow:
          state === 'completed' ? drop(STEPS.shadowOffset, STEPS.shadowBlur, alpha(success.main, STEPS.shadowAlpha)) : undefined,
      }}
    >
      {state === 'idle' ? null : (
        // Clipped in a box of its own: `overflow` on the step would cut its shadow.
        <View style={[StyleSheet.absoluteFill, { borderRadius: radius, overflow: 'hidden' }]}>
          <GradientFill from={{ color: from, opacity: 1 }} to={{ color: to, opacity: 1 }} />
        </View>
      )}
    </View>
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
