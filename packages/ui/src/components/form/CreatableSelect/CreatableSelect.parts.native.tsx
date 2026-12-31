import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  View,
  type NativeSyntheticEvent,
  type TextInput,
  type TextInputKeyPressEventData,
} from 'react-native';

import { ARROW_REACH, CLEAR_REACH, arrowStyle, buttonStyle, buttonsStyle } from './CreatableSelect.look.native';
import { CREATABLE_SELECT, FIELD_BUTTONS } from './CreatableSelect.metrics';
import type { CreatableSelectProps } from './CreatableSelect.types.native';
import type { CreatableSelectRules } from './useCreatableSelect.native';
import { EN_US_COMMON_LABELS } from '../../../copy/en-US.common';
import { Icon } from '../../../icons/Icon.native';
import { webAria, webKeepsFocus } from '../../../platform/aria';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { iconOnPaint, wordOnPaint } from '../../../tokens/painted-ground';
import { Input } from '../Input/Input.native';
import { SELECT_ICON } from '../Select/Select.metrics';

type KeyPress = NativeSyntheticEvent<TextInputKeyPressEventData>;

/** A key that belongs to an input method still composing a character, which only a browser says. */
const isComposing = (event: KeyPress): boolean => (event.nativeEvent as { isComposing?: boolean }).isComposing === true;

interface FieldProps
  extends Pick<CreatableSelectProps, 'placeholder' | 'error' | 'clearLabel' | 'loadingLabel' | 'accessibilityHint'> {
  rules: CreatableSelectRules;
  /** The list is on the screen, so its ids exist. */
  listed: boolean;
  inputId: string;
  listId: string;
  /** The id of the row under the cursor, when one is. */
  activeId: string;
  messageId: string;
  disabled: boolean;
  loading: boolean;
  fullWidth: boolean;
  size: NonNullable<CreatableSelectProps['size']>;
  testId: string;
}

type ButtonsProps = Pick<FieldProps, 'rules' | 'listed' | 'disabled' | 'loading' | 'clearLabel' | 'loadingLabel' | 'testId'> & {
  onArrow: () => void;
};

/** The spinner, the button that empties the field, and the arrow. A press on them leaves the caret where it is. */
function FieldButtons({ rules, listed, disabled, loading, testId, ...words }: ButtonsProps): React.JSX.Element {
  const theme = useUiTheme();
  const { action, text } = theme.palette;
  const mark = iconOnPaint(theme, action.active, []);
  return (
    <View style={buttonsStyle} {...webKeepsFocus()}>
      {loading ? (
        <ActivityIndicator
          testID={`${testId}-loading`}
          // iOS has two sizes and no number between them.
          size={Platform.OS === 'ios' ? 'small' : CREATABLE_SELECT.spinner}
          color={wordOnPaint(theme, text.primary, [])}
          accessibilityLabel={words.loadingLabel ?? EN_US_COMMON_LABELS.loading}
        />
      ) : null}
      {rules.focused && rules.selected !== null ? (
        <Pressable
          testID={`${testId}-clear`}
          role="button"
          aria-label={words.clearLabel ?? EN_US_COMMON_LABELS.delete}
          onPress={rules.clear}
          hitSlop={CLEAR_REACH}
          tabIndex={-1}
          style={buttonStyle}
        >
          <Icon name="Close" size={FIELD_BUTTONS.clearIcon} color={mark} />
        </Pressable>
      ) : null}
      {/* A screen reader opens the list by the field itself, which also says whether it is open. */}
      <Pressable
        testID={`${testId}-arrow`}
        aria-hidden
        disabled={disabled}
        onPress={words.onArrow}
        hitSlop={ARROW_REACH}
        tabIndex={-1}
        style={arrowStyle(listed)}
      >
        <Icon name="ArrowDropDown" size={SELECT_ICON.size} color={disabled ? action.disabled : mark} />
      </Pressable>
    </View>
  );
}

/** The combobox: the text field, and its buttons. */
export function CreatableSelectField({ rules, listed, disabled, loading, testId, ...props }: FieldProps): React.JSX.Element {
  const field = React.useRef<TextInput>(null);
  return (
    <Input
      ref={field}
      id={props.inputId}
      testID={`${testId}-input`}
      value={rules.text}
      onChangeText={rules.type}
      onKeyPress={(event) => {
        const { key } = event.nativeEvent;
        if (isComposing(event)) return;
        if (key === 'Escape') rules.setOpen(false);
        else if (rules.move(key)) event.preventDefault();
      }}
      // The return key is heard here alone: react-native-web reports it to `onKeyPress` too.
      onSubmitEditing={(event) => {
        const row = rules.rows[rules.activeIndex];
        // Enter that picks a row sends no form.
        if (row !== undefined) event.preventDefault();
        rules.pick(row);
      }}
      onFocus={rules.focus}
      onBlur={rules.blur}
      onPress={() => rules.setOpen(true)}
      // An empty field has nothing to select: react-native-web selects late, over a letter typed at once.
      selectTextOnFocus={rules.text !== ''}
      // Its own options, never the platform's over them.
      autoComplete="off"
      autoCorrect={false}
      disabled={disabled}
      error={Boolean(props.error)}
      size={props.size}
      fullWidth={props.fullWidth}
      placeholder={props.placeholder}
      // A device has no `aria-describedby`: it reads the same words as the field's hint.
      accessibilityHint={[props.error, props.accessibilityHint].filter(Boolean).join(' ') || undefined}
      endAdornment={
        <FieldButtons
          rules={rules}
          listed={listed}
          disabled={disabled}
          loading={loading}
          clearLabel={props.clearLabel}
          loadingLabel={props.loadingLabel}
          testId={testId}
          onArrow={() => {
            field.current?.focus();
            rules.setOpen(!listed);
          }}
        />
      }
      role="combobox"
      aria-expanded={listed}
      {...webAria({
        'aria-autocomplete': 'list',
        'aria-controls': listed ? props.listId : undefined,
        'aria-activedescendant': listed && rules.activeIndex !== -1 ? props.activeId : undefined,
        'aria-describedby': props.error ? props.messageId : undefined,
      })}
    />
  );
}
