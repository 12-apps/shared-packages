import * as React from 'react';
import {
  ActivityIndicator,
  Animated,
  Easing,
  Platform,
  Pressable,
  Text as RNText,
  type GestureResponderEvent,
  type TextStyle,
  type View,
} from 'react-native';

import type { LabelBaseProps } from './Label.base';
import { LABEL_DEFAULTS, LABEL_GAP_UNITS, LABEL_PULSE } from './Label.metrics';
import {
  labelBoxStyle,
  labelHelperStyle,
  labelInk,
  labelMarkInk,
  labelTextStyle,
  type LabelLook,
} from './Label.styles.native';
import type { LabelProps } from './Label.types.native';
import { useLoopedProgress } from '../../../platform/animation';
import { useFieldLabel } from '../../../platform/field-focus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { plainText, renderTextChildren, textContent } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { withDefaults } from '../../../utils/withDefaults';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

type ResolvedProps = LabelProps & Required<Pick<LabelProps, keyof typeof LABEL_DEFAULTS>>;
type Side = NonNullable<LabelBaseProps['asteriskPlacement']>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

/** CSS's own `ease`, which its keyframes run once on the way down and once on the way back. */
const cssEase = Easing.bezier(0.25, 0.1, 0.25, 1);
const easeEachHalf = (value: number): number =>
  value < 0.5 ? cssEase(value * 2) / 2 : 0.5 + cssEase(value * 2 - 1) / 2;

/** The web's `pulse` keyframes, or `null` where the label stands still. */
function usePulse(pulse: boolean): { opacity: Animated.AnimatedInterpolation<number> } | null {
  const reducedMotion = useReducedMotion();
  const moving = pulse && !reducedMotion;
  const progress = useLoopedProgress(moving, { durationMs: LABEL_PULSE.durationMs, easing: easeEachHalf });
  if (!moving) return null;
  return { opacity: progress.interpolate({ inputRange: [0, 0.5, 1], outputRange: [1, LABEL_PULSE.lowOpacity, 1] }) };
}

/** What a browser would name the field with: the label's words and its marks, in the order drawn. */
function spokenName({ children, icon, iconPosition, required, asteriskPlacement, srOnly, ...rest }: ResolvedProps): string {
  if (srOnly) return textContent(children);
  if (rest['aria-label']) return rest['aria-label'];
  const at = (side: Side): string => (required && asteriskPlacement === side ? '*' : '');
  const drawnAt = (side: Side): string => (iconPosition === side ? textContent(icon) : '');
  const parts = [at('start'), drawnAt('start'), textContent(children), drawnAt('end'), at('end')];
  return parts.filter(Boolean).join(' ');
}

interface LabelBodyProps {
  label: ResolvedProps;
  theme: UiTheme;
  look: LabelLook;
}

/** The mark and the icon on the side each was asked for, the words, and the spinner after it all. */
function LabelBody({ label, theme, look }: LabelBodyProps): React.JSX.Element {
  const { children, icon, iconPosition, required, asteriskPlacement, loading, nowrap, truncate } = label;
  const text = labelTextStyle(theme, look);
  const margin = theme.spacing(LABEL_GAP_UNITS);
  const markAt = (side: Side): React.ReactNode => {
    if (!required || asteriskPlacement !== side) return null;
    const mark: TextStyle = {
      ...text,
      flexShrink: 0,
      color: labelMarkInk(theme, look),
      ...(side === 'start' ? { marginRight: margin } : { marginLeft: margin }),
    };
    return <RNText style={mark}>*</RNText>;
  };
  const iconAt = (side: Side): React.ReactNode =>
    iconPosition === side ? renderTextChildren(icon, { ...text, flexShrink: 0 }) : null;

  return (
    <>
      {markAt('start')}
      {iconAt('start')}
      {renderTextChildren(children, text, nowrap || truncate ? 1 : undefined)}
      {iconAt('end')}
      {markAt('end')}
      {loading ? (
        <ActivityIndicator
          size={Platform.OS === 'ios' ? 'small' : text.fontSize}
          color={labelInk(theme, look)}
          style={{ marginLeft: margin }}
        />
      ) : null}
    </>
  );
}

/** The caller's handlers first, then the field, unless one of them prevented it: a browser's order. */
function usePress(
  { onClick, onPress }: Pick<LabelProps, 'onClick' | 'onPress'>,
  focusField: (() => void) | undefined,
): ((event: GestureResponderEvent) => void) | undefined {
  if (!onClick && !onPress && !focusField) return undefined;
  return (event) => {
    onClick?.(event);
    onPress?.(event);
    if (!event.defaultPrevented) focusField?.();
  };
}

/**
 * The native `Label`. Pressing it focuses the `Input` whose `id` is its
 * `htmlFor`, which it also names (`platform/field-focus.native.tsx`). As a
 * browser's `<label>`, it is neither a button nor a stop of the tab order.
 */
export const Label = React.forwardRef<View, LabelProps>((props, ref) => {
  const label = withDefaults(props, LABEL_DEFAULTS) as ResolvedProps;
  const {
    children, htmlFor, required: _required, disabled, error, variant, size, color, glow, pulse, loading: _loading,
    helperText, asteriskPlacement: _asteriskPlacement, icon: _icon, iconPosition: _iconPosition, srOnly, weight,
    transform, align, nowrap: _nowrap, truncate: _truncate, onClick, onPress, style, ...others
  } = label;
  const theme = useUiTheme();
  const press = usePress({ onClick, onPress }, useFieldLabel(htmlFor, spokenName(label)));
  const beat = usePulse(pulse);

  if (srOnly) return <VisuallyHidden testID={resolveTestId(others)}>{children}</VisuallyHidden>;

  const look: LabelLook = { variant, size, color, weight, transform, align, error, disabled, glow };
  const box = {
    // One stop for the words and their mark; a link inside keeps its own.
    accessible: plainText(children) !== null,
    ...withoutTestIdProps(others),
    testID: resolveTestId(others),
    style: [labelBoxStyle(theme, look), { cursor: onClick || onPress ? 'pointer' : 'auto' } as const, beat, style],
  };
  const body = <LabelBody label={label} theme={theme} look={look} />;

  return (
    <>
      {press ? (
        <AnimatedPressable ref={ref} tabIndex={-1} {...box} onPress={press}>
          {body}
        </AnimatedPressable>
      ) : (
        <Animated.View ref={ref} {...box}>
          {body}
        </Animated.View>
      )}
      {helperText ? <RNText style={labelHelperStyle(theme, error)}>{helperText}</RNText> : null}
    </>
  );
});

Label.displayName = 'Label';
// A block-level caption under it breaks the line on the web; the label alone shares it.
(Label as InlineLevel).inlineLevel = ({ helperText, srOnly }) => !helperText || srOnly === true;
