import * as React from 'react';
import { ActivityIndicator, Platform, StyleSheet, View } from 'react-native';
import type { TextStyle } from 'react-native';

import { BUTTON_SPINNER_SIZE } from './Button.metrics';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { childTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useOptionSlot } from '../../layout/ChoiceRow/option-slot.native';
import { textOnFill } from '../../typography/Text/Text.on-fill.native';

/**
 * The native Button's loading state (FUT-3646): the label and icon stay laid
 * out under the spinner — so the button keeps its width and shape — and the
 * button keeps its name. Split from `Button.native.tsx` to keep that file
 * under the line ceiling.
 */

/**
 * The spinner over the label while loading, across the whole button; `role`
 * comes from react-native's ActivityIndicator. It used to REPLACE the label, so
 * a loading button had no accessible name (FUT-3646).
 */
export function Spinner({
  color,
  testID,
  label = EN_US_UI_LABELS.common.loading,
}: {
  color: string;
  testID: string;
  label?: string;
}): React.JSX.Element {
  return (
    <View style={styles.spinner}>
      <ActivityIndicator
        size={Platform.OS === 'ios' ? 'small' : BUTTON_SPINNER_SIZE}
        color={color}
        testID={testID}
        accessibilityLabel={label}
      />
    </View>
  );
}

/**
 * The button's name while loading: its text label, said outright. The label
 * stays laid out (transparent) so the width holds, but a screen reader may skip
 * a view at opacity 0 — VoiceOver does — so the name cannot ride on it alone.
 * A caller's own `aria-label` still wins, being spread after this.
 */
export const loadingName = (loading: boolean | undefined, children: React.ReactNode): string | undefined =>
  loading ? textOf(children) : undefined;

/**
 * The text of a label made only of strings and numbers — `Salvar`, or
 * `Salvar {n}`, which React hands over as an array. Anything else (an element)
 * has no text to say here, so the name is left to the label itself.
 */
function textOf(children: React.ReactNode): string | undefined {
  const parts = React.Children.toArray(children);
  const textual = parts.every((part) => typeof part === 'string' || typeof part === 'number');
  return textual && parts.length > 0 ? parts.join('') : undefined;
}

/** Laid out but unseen under the spinner while loading, so the width holds. */
const hiddenWhile = (loading: boolean | undefined) => (loading ? styles.hidden : null);

/** The text label; while loading, kept laid out but unseen under the spinner. */
function Label({
  loading,
  label,
  testID,
  onFill,
  wrap,
  children,
}: {
  loading: boolean | undefined;
  label: TextStyle;
  /** The label sits on a brand fill, so a `Text` among the children writes in the label's ink. */
  onFill: boolean;
  testID: string | undefined;
  /** A stacked option of a `ChoiceRow`, or a caller's `wrapLabel`: the label may take more lines. Elsewhere it is one line. */
  wrap?: boolean;
  children: React.ReactNode;
}): React.ReactNode {
  const nested = onFill ? textOnFill(label.color as string) : undefined;
  const text = renderTextChildren(children, wrap ? { ...label, ...styles.wrapping } : label, wrap ? undefined : 1, undefined, nested);
  return loading ? (
    <View style={wrap ? [styles.hidden, styles.wrapping] : styles.hidden} testID={testID}>
      {text}
    </View>
  ) : (
    text
  );
}

/**
 * The icon and the label, in the order asked. Kept apart from the button that
 * holds them because an option of a `ChoiceRow` draws them twice: in the
 * button, and in the hidden copy its one-line width is read from, which takes
 * no `testID` and so names nothing.
 */
export function ButtonContent({
  icon,
  iconPosition,
  loading,
  label,
  onFill,
  testID,
  wrap,
  children,
}: {
  icon: React.ReactNode;
  iconPosition: 'left' | 'right' | undefined;
  loading: boolean | undefined;
  label: TextStyle;
  onFill: boolean;
  testID?: string;
  /** The caller's `wrapLabel`: the label breaks into lines inside the button. */
  wrap?: boolean;
  children: React.ReactNode;
}): React.JSX.Element {
  const slot = useOptionSlot();
  const idFor = (suffix: string) => (testID === undefined ? undefined : childTestId({ testID }, suffix, 'button'));
  const iconNode = icon ? (
    <View style={[styles.icon, hiddenWhile(loading)]} testID={idFor('icon')}>
      {icon}
    </View>
  ) : null;
  return (
    <>
      {iconPosition === 'left' ? iconNode : null}
      <Label loading={loading} label={label} onFill={onFill} testID={idFor('busy-label')} wrap={Boolean(wrap) || slot?.wrap}>
        {children}
      </Label>
      {iconPosition === 'right' ? iconNode : null}
    </>
  );
}

/**
 * A wrapping label gives way to the button's own width, so the text breaks
 * into lines inside it: the Button's `wrapLabel`, and the rule a library piece
 * that sets its own label inside a Button (the native `SocialLoginButton`) reads.
 */
export const BUTTON_LABEL_WRAP = { flexShrink: 1, minWidth: 0 } as const satisfies TextStyle;

const styles = StyleSheet.create({
  icon: { alignItems: 'center', justifyContent: 'center' },
  // The label and icon under the spinner: laid out, so the width holds, but unseen.
  hidden: {
    opacity: 0,
  },
  wrapping: BUTTON_LABEL_WRAP,
  spinner: {
    ...StyleSheet.absoluteFill,
    pointerEvents: 'none',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
