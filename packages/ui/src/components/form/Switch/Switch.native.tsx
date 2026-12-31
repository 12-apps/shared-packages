import * as React from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  StyleSheet,
  Text as RNText,
  View,
  type GestureResponderEvent,
  type ViewStyle,
} from 'react-native';

import { resolveSwitchProps, withoutSwitchProps, type ResolvedSwitchProps } from './Switch.helpers';
import { SwitchInternalsContext, restingTrackPaint } from './Switch.internal.native';
import {
  descriptionTextStyle,
  helperTextStyle,
  labelTextStyle,
  spinnerInk,
  switchLook,
  switchTapSlop,
  thumbStyle,
  trackInk,
  trackStyle,
  type SwitchPaint,
  type SwitchState,
} from './Switch.look.native';
import { SwitchIcon } from './Switch.icon.native';
import {
  LABEL_GAP_UNITS,
  SWITCH_ICON_SIZES,
  SWITCH_PULSE,
  SWITCH_SPINNER,
  SWITCH_TRANSITION,
  TRACK_LABEL,
  geometryOf,
  lookOf,
  showsTrackLabels,
  thumbTravel,
  type SwitchGeometry,
} from './Switch.metrics';
import type { SwitchProps } from './Switch.types.native';
import { nodeHolds } from '../../../platform/node-holds.native';
import { webKeyDown } from '../../../platform/aria';
import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { useControlPressOn, type PressOperated, type TakesControlPress } from '../../../platform/control-press';
import type { HintRuled } from '../../../platform/own-hint';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { childTestId, resolveTestId } from '../../../platform/test-id';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import type { InlineLevel } from '../../../platform/inline-level';
import { type TooltipHoldRuled } from '../../../platform/tooltip-press';

const nativeDriver = Platform.OS !== 'web';

/** The props that turn the switch off. */
const switchTakesNoPress = ({ loading, disabled }: Pick<SwitchProps, 'loading' | 'disabled'>): boolean =>
  Boolean(loading || disabled);

/** A 0→1 value that follows `on`, over MUI's 300ms curve unless animation is off. */
function useProgress(on: boolean, animated: boolean): Animated.Value {
  const progress = React.useRef(new Animated.Value(on ? 1 : 0)).current;
  React.useEffect(() => {
    const timing = Animated.timing(progress, {
      toValue: on ? 1 : 0,
      duration: animated ? SWITCH_TRANSITION.ms : 0,
      easing: Easing.bezier(0.4, 0, 0.2, 1),
      useNativeDriver: nativeDriver,
    });
    timing.start();
    return () => timing.stop();
  }, [on, animated, progress]);
  return progress;
}

/** The web's `pulseAnimation` on the thumb: it breathes to 0.7 and 0.95 and back. */
function usePulse(enabled: boolean): { opacity?: Animated.AnimatedInterpolation<number>; scale?: Animated.AnimatedInterpolation<number> } {
  const progress = React.useRef(new Animated.Value(0)).current;
  React.useEffect(() => {
    if (!enabled) return undefined;
    const loop = Animated.loop(
      Animated.timing(progress, {
        toValue: 1,
        duration: SWITCH_PULSE.ms,
        easing: Easing.inOut(Easing.ease),
        useNativeDriver: nativeDriver,
      }),
    );
    loop.start();
    return () => loop.stop();
  }, [enabled, progress]);
  if (!enabled) return {};
  return {
    opacity: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, SWITCH_PULSE.minOpacity, 1] }),
    scale: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, SWITCH_PULSE.minScale, 1] }),
  };
}

/** The wording the `label` variant prints inside the track, both halves at once. */
function TrackLabels({
  theme,
  onText,
  offText,
  ink,
  checked,
}: {
  theme: UiTheme;
  onText?: string;
  offText?: string;
  /** The two words lie on the one track. */
  ink: string;
  /** Only the word of the state is drawn; the other lies under the thumb. */
  checked: boolean;
}): React.JSX.Element {
  const inset = theme.spacing(TRACK_LABEL.insetUnits);
  const base = {
    fontFamily: theme.typography.fontFamily,
    fontSize: TRACK_LABEL.fontSize,
    fontWeight: String(TRACK_LABEL.fontWeight) as 'normal',
  };
  return (
    <View style={styles.trackLabels}>
      <RNText style={[base, { color: ink, marginLeft: inset, opacity: checked ? 1 : 0 }]}>{onText ?? ''}</RNText>
      <RNText style={[base, { color: ink, marginRight: inset, opacity: checked ? 0 : 1 }]}>
        {offText ?? ''}
      </RNText>
    </View>
  );
}

interface ControlProps extends TakesControlPress {
  props: ResolvedSwitchProps<SwitchProps>;
  theme: UiTheme;
  checked: boolean;
  inactive: boolean;
  onToggle: (event?: GestureResponderEvent) => void;
  rest: Record<string, unknown>;
  testID: string;
}

/**
 * The track, the thumb, and everything overlaid on them.
 *
 * The control carries its own NAME (FUT-1905). React Native has no `<label
 * for>` to wire the words beside it with, so the name has to be stated on the
 * pressable itself or the control announces as "checkbox, checked" and nothing
 * else — which is the defect the web half of this ticket fixed, still live
 * here. A caller's own `aria-label` wins, because a caller that wrote one meant
 * it to differ from the visible words.
 */
function SwitchControl({ props, theme, checked, inactive, onToggle, controlPress, rest, testID }: ControlProps): React.JSX.Element {
  const { variant, color, size, animated, loading, onIcon, offIcon, onText, offText } = props;
  const { restingTrack, controlStyle, controlRef } = React.useContext(SwitchInternalsContext);
  const pressedRef = useControlPressOn(controlRef, controlPress, onToggle);
  const geometry: SwitchGeometry = geometryOf(size, props.trackWidth, props.trackHeight);
  const look = lookOf(variant);
  const colours = switchLook(theme, { ...props, color }, look);
  const state: SwitchState = { checked, disabled: inactive };
  const paint: SwitchPaint = props;
  const { rest: restX, travel } = thumbTravel(look, geometry);
  const progress = useProgress(checked, animated);
  const pulse = usePulse(props.pulse && !loading);
  const iconSize = SWITCH_ICON_SIZES[size];

  return (
    <Pressable
      ref={pressedRef}
      testID={testID}
      role="checkbox"
      aria-label={(rest['aria-label'] as string | undefined) ?? props.label}
      aria-checked={checked}
      aria-disabled={inactive}
      disabled={inactive}
      onPress={onToggle}
      hitSlop={switchTapSlop(geometry, props.tapSize)}
      {...webKeyDown((event) => {
        if (event.key === ' ' || event.key === 'Spacebar') onToggle();
      })}
      style={[{ width: geometry.width, height: geometry.height }, controlStyle]}
      {...rest}
    >
      <View
        style={[
          trackStyle(colours, paint, geometry, look, state),
          restingTrackPaint(restingTrack, checked),
        ]}
      />
      {showsTrackLabels(variant, onText, offText) ? (
        <TrackLabels theme={theme} onText={onText} offText={offText} ink={trackInk(colours, state)} checked={checked} />
      ) : null}
      {onIcon == null ? null : (
        <SwitchIcon icon={onIcon} shown={checked} animated={animated} size={iconSize} side="on" width={geometry.width} ink={trackInk(colours, { ...state, checked: true })} />
      )}
      {offIcon == null ? null : (
        <SwitchIcon icon={offIcon} shown={!checked} animated={animated} size={iconSize} side="off" width={geometry.width} ink={trackInk(colours, { ...state, checked: false })} />
      )}
      <Animated.View
        style={[
          thumbStyle(colours, paint, geometry, look, state),
          { top: geometry.padding, left: restX, opacity: pulse.opacity },
          { transform: [
            { translateX: progress.interpolate({ inputRange: [0, 1], outputRange: [0, travel] }) },
            ...(pulse.scale === undefined ? [] : [{ scale: pulse.scale }]),
          ] },
        ]}
      >
        {loading ? (
          <ActivityIndicator
            size={geometry.thumbSize * SWITCH_SPINNER.sizeRatio}
            color={spinnerInk(colours, checked)}
            accessibilityLabel={props.loadingLabel ?? EN_US_COMMON_LABELS.loading}
          />
        ) : null}
      </Animated.View>
    </Pressable>
  );
}

/** The label and its description, in the column beside (or above) the control. */
function LabelBlock({
  theme,
  label,
  description,
  error,
  testID,
}: {
  theme: UiTheme;
  label: string;
  description?: string;
  error: boolean;
  testID: string;
}): React.JSX.Element {
  return (
    <View style={styles.labelBlock}>
      <RNText testID={testID} style={labelTextStyle(theme, error)}>
        {label}
      </RNText>
      {description === undefined ? null : (
        <RNText style={descriptionTextStyle(theme, error)}>{description}</RNText>
      )}
    </View>
  );
}

/** The row (or column) the label and the control share, per `labelPosition`. */
function labelRowStyle(theme: UiTheme, position: string): ViewStyle {
  const stacked = position === 'top' || position === 'bottom';
  return {
    flexDirection: position === 'top' ? 'column' : position === 'bottom' ? 'column-reverse' : 'row',
    alignItems: stacked ? 'flex-start' : 'center',
    gap: theme.spacing(stacked ? LABEL_GAP_UNITS.stacked : LABEL_GAP_UNITS.beside),
    width: '100%',
  };
}

/**
 * The native `Switch`.
 *
 * React Native's own `Switch` is the platform control at the platform's size,
 * with no track geometry, no thumb radius and no room for an icon — so this
 * draws the track and the thumb itself, off the same table the web styles MUI
 * with, and takes `role="checkbox"` with `aria-checked` for the state a hidden
 * `<input type="checkbox">` carries on the web. See `NATIVE-NOTES.md`.
 */
export const Switch = React.forwardRef<View, SwitchProps>((rawProps, ref) => {
  const props = resolveSwitchProps(rawProps);
  const {
    label, description, labelPosition, error, helperText, loading, loadingLabel: _loadingLabel, disabled,
    checked, defaultChecked, onChange, onClick, onPress, style, controlPress, ...others
  } = props as typeof props & TakesControlPress;

  const theme = useUiTheme();
  const [own, setOwn] = React.useState(defaultChecked ?? false);
  const current = checked ?? own;
  const inactive = switchTakesNoPress({ loading, disabled });
  const rest = withoutSwitchProps(others);

  // A keyboard toggle has no gesture behind it, so `onClick`/`onPress` — which
  // are press handlers — only fire when there is a press to report.
  const toggle = (event?: GestureResponderEvent): void => {
    const next = !current;
    setOwn(next);
    onChange?.({ target: { checked: next } }, next);
    if (event === undefined) return;
    onClick?.(event);
    onPress?.(event);
  };

  const control = (
    <SwitchControl
      props={props}
      theme={theme}
      checked={current}
      inactive={inactive}
      onToggle={toggle}
      controlPress={controlPress}
      rest={rest}
      testID={resolveTestId(others, 'switch') ?? 'switch'}
    />
  );

  return (
    <View ref={ref} testID={childTestId(others, 'container', 'switch')} style={style}>
      {label === undefined ? (
        control
      ) : (
        <View style={labelRowStyle(theme, labelPosition)}>
          {labelPosition === 'start' ? control : null}
          <LabelBlock
            theme={theme}
            label={label}
            description={description}
            error={error}
            testID={childTestId(others, 'label', 'switch')}
          />
          {labelPosition === 'start' ? null : control}
        </View>
      )}
      {helperText === undefined ? null : (
        <RNText testID={childTestId(others, 'helper', 'switch')} style={helperTextStyle(theme, error)}>
          {helperText}
        </RNText>
      )}
    </View>
  );
});

(Switch as NoPressRuled<SwitchProps>).takesNoPressWith = switchTakesNoPress;
(Switch as PressOperated).changesByPress = true;
(Switch as TooltipHoldRuled).takesTooltipHold = true;
/** No `checked` prop, no state: the switch's own may have moved since `defaultChecked`. */
(Switch as NoPressRuled<SwitchProps>).readsWhenOffAs = ({ checked }) => ({ role: 'checkbox', 'aria-checked': checked });
/** The description is drawn only under a label. */
(Switch as HintRuled<SwitchProps>).describingTextWith = ({ label, description, helperText }) =>
  [label === undefined ? undefined : description, helperText].filter(Boolean).join(' ') || undefined;
Switch.displayName = 'Switch';
(Switch as NoPressRuled<SwitchProps>).visibleTextWith = ({ label, checked, variant, onText, offText, onIcon, offIcon }) => checked === undefined || showsTrackLabels(variant, onText, offText) || nodeHolds([onIcon, offIcon]).words !== '' ? undefined : label;
(Switch as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  labelBlock: { flex: 1 },
  trackLabels: {
    ...StyleSheet.absoluteFill,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    pointerEvents: 'none',
  },
});
