import * as React from 'react';
import {
  ActivityIndicator,
  Animated,
  Platform,
  Pressable,
  Text as RNText,
  type GestureResponderEvent,
  type LayoutChangeEvent,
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
  labelShrinkStyle,
  labelTextStyle,
  type LabelLook,
} from './Label.styles.native';
import type { LabelProps } from './Label.types.native';
import { useLoopedProgress } from '../../../platform/animation';
import { easeEachHalf } from '../../../platform/entrance.native';
import { useFieldLabel } from '../../../platform/field-focus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import type { HintRuled } from '../../../platform/own-hint';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { plainText, renderTextChildren, textContent } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { withDefaults } from '../../../utils/withDefaults';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

type ResolvedProps = LabelProps & Required<Pick<LabelProps, keyof typeof LABEL_DEFAULTS>>;
type Side = NonNullable<LabelBaseProps['asteriskPlacement']>;

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);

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
  const given = rest['aria-label'] ?? rest.accessibilityLabel;
  if (given) return given;
  // The words of a component child cannot be read: no name, rather than a bare "*".
  if (!textContent(children)) return '';
  const at = (side: Side): string => (required && asteriskPlacement === side ? '*' : '');
  const drawnAt = (side: Side): string => (iconPosition === side ? textContent(icon) : '');
  const parts = [at('start'), drawnAt('start'), textContent(children), drawnAt('end'), at('end')];
  return parts.filter(Boolean).join(' ');
}

interface LabelBodyProps {
  label: ResolvedProps;
  theme: UiTheme;
  look: LabelLook;
  onWordsLayout: ((event: LayoutChangeEvent) => void) | undefined;
}

/** The mark and the icon on the side each was asked for, the words, and the spinner after it all. */
function LabelBody({ label, theme, look, onWordsLayout }: LabelBodyProps): React.JSX.Element {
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
      {renderTextChildren(children, text, nowrap || truncate ? 1 : undefined, onWordsLayout)}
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
    children, htmlFor, required, disabled, error, variant, size, color, glow, pulse, loading,
    helperText, asteriskPlacement: _asteriskPlacement, icon, iconPosition: _iconPosition, srOnly, weight,
    transform, align, nowrap: _nowrap, truncate: _truncate, onClick, onPress, style, ...others
  } = label;
  const theme = useUiTheme();
  const press = usePress({ onClick, onPress }, useFieldLabel(htmlFor, spokenName(label)));
  const beat = usePulse(pulse);
  const [wordsHeight, setWordsHeight] = React.useState(0);

  if (srOnly) return <VisuallyHidden testID={resolveTestId(others)}>{children}</VisuallyHidden>;

  const look: LabelLook = { variant, size, color, weight, transform, align, error, disabled, glow };
  const pieces = [required, icon, loading].filter(Boolean).length;
  const givesWay = labelShrinkStyle(theme, look, textContent(children), pieces, wordsHeight);
  const box = {
    // One stop for the words and their mark; a link inside keeps its own.
    accessible: plainText(children) !== null,
    ...withoutTestIdProps(others),
    testID: resolveTestId(others),
    style: [labelBoxStyle(theme, look), givesWay, { cursor: onClick || onPress ? 'pointer' : 'auto' } as const, beat, style],
  };
  const measure = (event: LayoutChangeEvent): void => setWordsHeight(Math.floor(event.nativeEvent.layout.height));
  const body = <LabelBody label={label} theme={theme} look={look} onWordsLayout={givesWay ? measure : undefined} />;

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
/** Greyed, it is still text: with no role of its own, a `Tooltip` would read it as a button. */
(Label as NoPressRuled<LabelProps>).readsWhenOffAs = () => ({ role: 'none' });
(Label as HintRuled<LabelProps>).describingTextWith = ({ helperText, srOnly }) => (srOnly ? undefined : helperText);
// A block-level caption under it breaks the line on the web; the label alone shares it.
(Label as InlineLevel).inlineLevel = ({ helperText, srOnly }) => !helperText || srOnly === true;
