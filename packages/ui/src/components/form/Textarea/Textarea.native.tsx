import * as React from 'react';
import {
  PixelRatio,
  StyleSheet,
  TextInput as RNTextInput,
  View,
  useWindowDimensions,
  type LayoutChangeEvent,
} from 'react-native';

import {
  boxHeights,
  boxStyle,
  textareaHelperStyle,
  textareaLabelStyle,
  type TextareaState,
} from './Textarea.look.native';
import { TEXTAREA_MIN_ROWS, TEXTAREA_PLACEHOLDER_OPACITY } from './Textarea.metrics';
import type { TextareaProps } from './Textarea.types.native';
import { fadedInk } from '../Input/Input.metrics';
import { Line, fieldValueRead, useFocusState, useLabelledField } from '../Input/Input.native';
import { webAria, webDisabled } from '../../../platform/aria';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import type { HintRuled } from '../../../platform/own-hint';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { textChangeHandler } from '../../../platform/text-change.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { backOnPage } from '../../../tokens/page-around';
import { withDefaults } from '../../../utils/withDefaults';

const DEFAULTS: Required<
  Pick<TextareaProps, 'variant' | 'color' | 'size' | 'error' | 'disabled' | 'required' | 'readOnly' | 'minRows'>
> = {
  variant: 'default',
  color: 'primary',
  size: 'md',
  error: false,
  disabled: false,
  required: false,
  readOnly: false,
  minRows: TEXTAREA_MIN_ROWS,
};

/** A laid-out height is snapped to the device's pixels, so the cap is met within one dp. */
const SNAP = 1;

/**
 * Whether the box has met its cap, read from its own layout.
 *
 * Under the cap there is nothing to scroll, and an iOS text view that may scroll
 * anyway jumps its text up a line before the box grows, and takes the drag from
 * the screen's own scroller.
 */
function useAtCap(maxHeight: number | undefined): {
  atCap: boolean;
  handleLayout: (event: LayoutChangeEvent) => void;
} {
  const [height, setHeight] = React.useState(0);
  return {
    atCap: maxHeight !== undefined && height > maxHeight - SNAP,
    handleLayout: (event) => setHeight(event.nativeEvent.layout.height),
  };
}

/**
 * The native `Textarea`: label, box and helper text, stacked as the web stacks
 * them. `Textarea.look.native.ts` decides the paint and the height; the text
 * itself grows the box between its floor and its cap.
 */
export const Textarea = React.forwardRef<RNTextInput, TextareaProps>((rawProps, ref) => {
  const {
    variant, color, size, error, disabled, required, readOnly, minRows, maxRows,
    label, helperText, 'aria-describedby': describedBy,
    onChange, onFocus, onBlur, ...others
  } = withDefaults(rawProps, DEFAULTS) as TextareaProps & typeof DEFAULTS;

  const theme = useUiTheme();
  // The box is the page's paper; the label and the helper stand on what lies around it.
  const page = backOnPage(theme);
  const { fontScale } = useWindowDimensions();
  const { focused, handleFocus, handleBlur } = useFocusState(onFocus, onBlur);
  // An empty label draws nothing, so it is no name of its own either.
  const { field, pressLabel, name, hint } = useLabelledField(ref, disabled, { ...rawProps, label: label || undefined });
  const state: TextareaState = { focused: focused && !disabled, error, disabled };
  const heights = boxHeights(
    size,
    { minRows, maxRows: variant === 'autosize' ? maxRows : undefined },
    { fontScale, pixelRatio: PixelRatio.get() },
  );
  const { atCap, handleLayout } = useAtCap(heights.maxHeight);
  const testId = resolveTestId(others);

  return (
    <View style={styles.root} testID={testId === undefined ? undefined : `${testId}-wrapper`}>
      <Line text={label || undefined} style={textareaLabelStyle(theme, error)} onPress={pressLabel} />
      <RNTextInput
        {...withoutTestIdProps(others)}
        ref={field}
        testID={testId}
        multiline
        scrollEnabled={atCap}
        style={[boxStyle(page, color, size, state), heights]}
        placeholderTextColor={fadedInk(page.palette.text.secondary, TEXTAREA_PLACEHOLDER_OPACITY)}
        editable={!disabled && !readOnly}
        aria-label={name}
        accessibilityHint={hint}
        aria-disabled={disabled}
        onChange={textChangeHandler(onChange)}
        onFocus={handleFocus}
        onBlur={handleBlur}
        onLayout={handleLayout}
        {...webDisabled(disabled)}
        {...webAria({ 'aria-describedby': describedBy, 'aria-invalid': error, 'aria-required': required })}
      />
      <Line text={helperText || undefined} style={textareaHelperStyle(theme, error)} />
    </View>
  );
});

(Textarea as KeepsTouch).keepsItsTouch = true;
(Textarea as NoPressRuled<TextareaProps>).coveredWhenOffWith = () => true;
(Textarea as NoPressRuled<TextareaProps>).visibleTextWith = (props) => (props.value === undefined ? undefined : props.label);
Textarea.displayName = 'Textarea';
(Textarea as NoPressRuled<TextareaProps>).readsWhenOffAs = fieldValueRead;
(Textarea as HintRuled<TextareaProps>).describingTextWith = ({ helperText }) => helperText || undefined;
(Textarea as InlineLevel).inlineLevel = false;

const styles = StyleSheet.create({
  root: {
    position: 'relative',
    alignSelf: 'stretch',
    width: '100%',
  },
});
