import * as React from 'react';
import { Platform, Pressable, Text, View } from 'react-native';

import { px } from './CategorySelect.look.native';
import {
  caretGlyphSize,
  caretStyle,
  countPillStyle,
  countTextStyle,
  triggerBoxStyle,
  triggerClearPictureStyle,
  triggerClearSize,
  triggerClearStyle,
  triggerInk,
  triggerLabelStyle,
  triggerStyle,
  type TriggerState,
} from './CategoryTrigger.look.native';
import { GlyphButton } from './GlyphButton.native';
import type { CategorySelectCopy } from '../../../copy';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { asPage } from '../../../platform/as-page.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { SizeValue } from '../../../tokens/vocabulary';
import { type TooltipHold } from '../../../platform/tooltip-press';

/** The ×, drawn in a 24-unit box with a third of it empty. */
const CLEAR_GLYPH_PX = 12;

interface CategoryTriggerProps {
  /** The field's label, which the control is named by. */
  name: string | undefined;
  placeholder: string;
  /** The resolved label in single-select; absent leaves the placeholder. */
  selectionLabel: string | undefined;
  /** How many are applied, in multi-select. */
  count: number;
  error: string | undefined;
  /** The id of the error's text, for a browser. */
  errorId: string;
  open: boolean;
  disabled: boolean;
  fullWidth: boolean;
  size: SizeValue | undefined;
  onOpen: () => void;
  /** Absent draws no ×. */
  onClear: (() => void) | undefined;
  triggerRef: React.RefObject<View | null>;
  dataTestId: string;
  copy: CategorySelectCopy;
  /** A `Tooltip`'s hold, for the trigger's own press. */
  hold: TooltipHold;
}

/** What the trigger shows, in words: the pill's bare number says what it counts. */
export function shownText({
  selectionLabel,
  placeholder,
  count,
  copy,
}: Pick<CategoryTriggerProps, 'selectionLabel' | 'placeholder' | 'count' | 'copy'>): string {
  const text = selectionLabel ?? placeholder;
  return count > 0 ? `${text}, ${copy.footer.selectedCount(count)}` : text;
}

/**
 * The trigger's name and the error beside it. A browser has the whole in the
 * name and the error by its id; a device reads a value after the name, and the
 * error as the hint, because an id says nothing there.
 */
function triggerNaming(props: CategoryTriggerProps): object {
  const { name, error, errorId } = props;
  const shown = shownText(props);
  if (Platform.OS === 'web') {
    return {
      'aria-label': name === undefined ? shown : `${name}, ${shown}`,
      ...webAria({ 'aria-haspopup': 'dialog', ...(error === undefined ? {} : { 'aria-describedby': errorId }) }),
    };
  }
  return {
    ...(name === undefined
      ? { accessibilityLabel: shown }
      : { accessibilityLabel: name, accessibilityValue: { text: shown } }),
    accessibilityHint: error,
  };
}

/**
 * The closed control. The × is the trigger's sibling, laid over the room the
 * trigger keeps for it: a button inside a button is one stop to a screen
 * reader, which could then never clear.
 */
export const CategoryTrigger = asPage(function CategoryTrigger(props: CategoryTriggerProps): React.JSX.Element {
  const { placeholder, selectionLabel, count, open, disabled, fullWidth, size, onOpen, onClear, dataTestId, copy } = props;
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const selected = selectionLabel !== undefined || count > 0;
  const ink = triggerInk(theme, selected);
  const error = props.error !== undefined;
  const state: TriggerState = { selected, open, disabled, error, fullWidth, size, focused, pressed: false };
  const clears = selected && onClear !== undefined;

  return (
    <View style={triggerBoxStyle(state)}>
      <Pressable
        ref={props.triggerRef}
        role="button"
        aria-expanded={open}
        disabled={disabled}
        onPress={onOpen}
        {...props.hold}
        testID={`${dataTestId}-trigger`}
        {...handlers}
        {...triggerNaming(props)}
        style={({ pressed }) => triggerStyle(theme, { ...state, pressed })}
      >
        <Text numberOfLines={1} style={triggerLabelStyle(theme, selected, fullWidth)}>
          {selectionLabel ?? placeholder}
        </Text>
        {count > 0 ? (
          <View testID={`${dataTestId}-count`} style={countPillStyle(theme)}>
            <Text style={countTextStyle(theme)}>{count}</Text>
          </View>
        ) : null}
        {clears ? <View style={{ width: triggerClearSize(theme) }} /> : null}
        <View style={caretStyle(theme, open)}>
          <Icon name="KeyboardArrowDown" size={caretGlyphSize(theme)} color={ink} style={{ flexShrink: 0 }} />
        </View>
      </Pressable>
      {clears ? (
        <GlyphButton
          label={copy.clearSelection}
          onPress={onClear}
          disabled={disabled}
          testID={`${dataTestId}-clear-trigger`}
          style={triggerClearStyle(theme, size)}
          picture={(press) => triggerClearPictureStyle(theme, press)}
        >
          <Icon name="Close" size={px(theme, CLEAR_GLYPH_PX)} color={ink} />
        </GlyphButton>
      ) : null}
    </View>
  );
}, ({ selectionLabel, count }) => ({ off: selectionLabel !== undefined || count > 0 }));
