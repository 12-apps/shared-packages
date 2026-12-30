import * as React from 'react';
import {
  ActivityIndicator,
  Animated,
  StyleSheet,
  Text as RNText,
  View,
  type GestureResponderEvent,
  type TextStyle,
  type ViewStyle,
} from 'react-native';

import type { LabelBaseProps } from './Label.base';
import { LabelBox, type LabelPresses } from './Label.box.native';
import { HeldLabel, itemFloor, labelFloor, spinnerSize, useLabelMeasure, useNeedsFloor, type LabelMeasure } from './Label.floor.native';
import { labelItems, type LabelItem } from './Label.items.native';
import { LABEL_DEFAULTS, LABEL_GAP_UNITS, LABEL_PULSE } from './Label.metrics';
import {
  labelBoxStyle,
  labelHelperStyle,
  labelInk,
  labelMarkInk,
  labelTextStyle,
  type LabelTextStyle,
  type LabelLook,
} from './Label.styles.native';
import type { LabelProps } from './Label.types.native';
import { inkedIcon } from '../../../icons/inked-icon.native';
import { useLoopedProgress } from '../../../platform/animation';
import { easeEachHalf } from '../../../platform/entrance.native';
import { useFieldLabel } from '../../../platform/field-focus.native';
import type { InlineLevel } from '../../../platform/inline-level';
import type { HintRuled } from '../../../platform/own-hint';
import { useReducedMotion } from '../../../platform/reduced-motion.native';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { flatten, plainText, renderTextChildren, textContent } from '../../../platform/text-children';
import { boxPresses, type TakesTooltipPress, type TooltipPressRuled } from '../../../platform/tooltip-press';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { withDefaults } from '../../../utils/withDefaults';
import { VisuallyHidden } from '../../utility/VisuallyHidden/VisuallyHidden.native';

type ResolvedProps = LabelProps & Required<Pick<LabelProps, keyof typeof LABEL_DEFAULTS>>;
type Side = NonNullable<LabelBaseProps['asteriskPlacement']>;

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

const hasIcon = (icon: React.ReactNode): boolean => React.Children.toArray(icon).length > 0;

interface LabelWordsProps {
  items: LabelItem[];
  text: LabelTextStyle;
  gap: number;
  numberOfLines: number | undefined;
  floorOf: (at: number) => ViewStyle;
  measure: LabelMeasure;
}

/** The label's children side by side. Every text may wrap, and beside another none gives up a word the other could keep whole. */
function LabelWords({ items, text, gap, numberOfLines, floorOf, measure }: LabelWordsProps): React.JSX.Element | null {
  // No box for no words: it would only add a gap beside the mark.
  if (items.length === 0) return null;
  const draw = (item: LabelItem, at: number): React.ReactNode => {
    if (item.kind === 'run') {
      return <RNText key={`text-${at}`} style={[text, floorOf(at)]} numberOfLines={numberOfLines}>{item.words}</RNText>;
    }
    if (item.kind === 'unseen') return item.element;
    const { element } = item;
    const { alignSelf } = StyleSheet.flatten(element.props.style) ?? {};
    // The same box round every element, whatever it holds now: a component inside keeps its state when that changes.
    return (
      <View
        key={element.key}
        style={[item.kind === 'fixed' && items.length > 1 ? styles.fixed : styles.shrinks, floorOf(at), { alignSelf }]}
        onLayout={measure({ width: `drawn${element.key}` })}
      >
        {element}
      </View>
    );
  };
  return (
    // One box round whatever the words are, an element too, so that they have a height to hold.
    <View style={[styles.line, styles.words, { gap }]} onLayout={measure({ height: 'words' })}>
      {items.map(draw)}
    </View>
  );
}

interface LabelBodyProps extends Pick<LabelWordsProps, 'items' | 'floorOf'> {
  label: ResolvedProps;
  theme: UiTheme;
  look: LabelLook;
  text: LabelTextStyle;
  measure: LabelMeasure;
}

/** The mark and the icon on the side each was asked for, the words, and the spinner after it all. */
function LabelBody({ label, items, floorOf, theme, look, text, measure }: LabelBodyProps): React.JSX.Element {
  const { icon, iconPosition, required, asteriskPlacement, loading, nowrap, truncate } = label;
  const margin = theme.spacing(LABEL_GAP_UNITS);
  const markAt = (side: Side): React.ReactNode => {
    if (!required || asteriskPlacement !== side) return null;
    const mark: TextStyle = {
      ...text,
      flexShrink: 0,
      color: labelMarkInk(theme, look),
      ...(side === 'start' ? { marginRight: margin } : { marginLeft: margin }),
    };
    return <RNText style={mark} onLayout={measure({ width: 'mark' })}>*</RNText>;
  };
  const iconAt = (side: Side): React.ReactNode => {
    if (!hasIcon(icon) || iconPosition !== side) return null;
    return (
      <View style={[styles.line, { gap: margin }]} onLayout={measure({ width: 'icon' })}>
        {renderTextChildren(flatten(icon).map((part) => inkedIcon(part, text.color)), { ...text, flexShrink: 0 })}
      </View>
    );
  };

  return (
    <>
      {markAt('start')}
      {iconAt('start')}
      <LabelWords
        items={items}
        text={text}
        gap={margin}
        numberOfLines={nowrap || truncate ? 1 : undefined}
        floorOf={floorOf}
        measure={measure}
      />
      {iconAt('end')}
      {markAt('end')}
      {loading ? (
        <ActivityIndicator
          size={spinnerSize(text.fontSize)}
          color={labelInk(theme, look)}
          style={{ marginLeft: margin }}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  line: { flexDirection: 'row', alignItems: 'center' },
  words: { flexShrink: 1, minWidth: 0 },
  shrinks: { flexShrink: 1 },
  fixed: { flexShrink: 0, maxWidth: '100%' },
});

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

/** A `Tooltip` round a label with an `onClick` opens on its long press, and hands it what that needs. */
function pressesOf(
  { disabled, tooltipPress, onPressIn, onLongPress }: Pick<LabelProps, 'disabled'> & TakesTooltipPress & Pick<LabelPresses, 'onPressIn' | 'onLongPress'>,
  press: LabelPresses['onPress'],
): LabelPresses {
  const handed = boxPresses(tooltipPress && disabled ? undefined : press, press && tooltipPress);
  return { onPress: handed.onPress, onLongPress: onLongPress ?? handed.onLongPress, onPressIn };
}

/**
 * The native `Label`. Pressing it focuses the `Input` whose `id` is its
 * `htmlFor`, which it also names (`platform/field-focus.native.tsx`). As a
 * browser's `<label>`, it is neither a button nor a stop of the tab order.
 */
export const Label = React.forwardRef<View, LabelProps>((props, ref) => {
  const label = withDefaults(props, LABEL_DEFAULTS) as ResolvedProps & TakesTooltipPress & Pick<LabelPresses, 'onPressIn' | 'onLongPress'>;
  const {
    children, htmlFor, required, disabled, error, variant, size, color, glow, pulse, loading,
    helperText, asteriskPlacement: _asteriskPlacement, icon, iconPosition: _iconPosition, srOnly, weight,
    transform, align, nowrap: _nowrap, truncate: _truncate, onClick, onPress, style, tooltipPress: _tooltipPress, onPressIn: _onPressIn, onLongPress: _onLongPress, ...others
  } = label;
  const theme = useUiTheme();
  const press = usePress({ onClick, onPress }, useFieldLabel(htmlFor, spokenName(label)));
  const beat = usePulse(pulse);
  const [measured, measure] = useLabelMeasure();
  const look: LabelLook = { variant, size, color, weight, transform, align, error, disabled, glow, pulse };
  const text = labelTextStyle(theme, look);
  const items = labelItems(children);
  const isMeasured = useNeedsFloor(items, measured, text);

  if (srOnly) return <VisuallyHidden testID={resolveTestId(others)}>{children}</VisuallyHidden>;

  const ownBox = labelBoxStyle(theme, look);
  const parts = { items, required, loading, hasIcon: hasIcon(icon) };
  const floor = isMeasured ? labelFloor(measured, parts, style) : null;
  const box = {
    // One stop for the words and their mark; a link inside keeps its own.
    accessible: plainText(children) !== null,
    ...withoutTestIdProps(others),
    testID: resolveTestId(others),
    style: [ownBox, floor, { cursor: onClick || onPress ? 'pointer' : 'auto' } as const, beat, style],
  };
  const body = (
    <>
      <LabelBody label={label} items={items} floorOf={(at) => (isMeasured ? itemFloor(measured, items, at) : {})} theme={theme} look={look} text={text} measure={measure} />
      {isMeasured ? <HeldLabel {...parts} theme={theme} text={text} box={[ownBox, style]} measure={measure} /> : null}
    </>
  );

  return (
    <>
      <LabelBox boxRef={ref} presses={pressesOf(label, press)} box={box}>
        {body}
      </LabelBox>
      {helperText ? <RNText style={labelHelperStyle(theme, error)}>{helperText}</RNText> : null}
    </>
  );
});

Label.displayName = 'Label';
/** Greyed, it is still text: with no role of its own, a `Tooltip` would read it as a button. */
(Label as NoPressRuled<LabelProps>).readsWhenOffAs = () => ({ role: 'none' });
// Its field's `Pressable` stays under the finger while it is disabled, and a tooltip opens in its place.
(Label as TooltipPressRuled).takesTooltipPressOff = true;
(Label as HintRuled<LabelProps>).describingTextWith = ({ helperText, srOnly }) => (srOnly ? undefined : helperText);
// A block-level caption under it breaks the line on the web; the label alone shares it.
(Label as InlineLevel).inlineLevel = ({ helperText, srOnly }) => !helperText || srOnly === true;
