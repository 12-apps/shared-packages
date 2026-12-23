import * as React from 'react';
import {
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text as RNText,
  View,
  useWindowDimensions,
  type StyleProp,
  type ViewStyle,
} from 'react-native';

import {
  displayLabel,
  resolveSelectProps,
  selectItems,
  selectTestIds,
  type SelectItem,
} from './Select.helpers';
import { menuStyle, optionStyle, optionTextStyle, selectLook, type SelectLook } from './Select.look.native';
import {
  SELECT_GLOW,
  SELECT_ICON,
  SELECT_MENU,
  inputVariantFor,
  selectInputSize,
} from './Select.metrics';
import { splitNaming, triggerNaming } from './Select.naming.native';
import type { SelectProps, SelectValue } from './Select.types.native';
import { Icon } from '../../../icons/Icon.native';
import { webAria, webRole } from '../../../platform/aria';
import { focusOn } from '../../../platform/focus.native';
import type { HintRuled } from '../../../platform/own-hint';
import { useRaisesHolder } from '../../../platform/raised-layer.native';
import { readsValue, type NoPressRuled } from '../../../platform/takes-no-press';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { webKeyDown, type WebKeyEvent } from '../../../platform/web-keys';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { FieldPulse } from '../field-pulse.native';
import { useEscapeKey } from '../../utility/TopLayer/TopLayer.native';
import { helperStyle, labelStyle, type FieldState } from '../Input/Input.look.native';
import type { InlineLevel } from '../../../platform/inline-level';

/** MUI's halo on the outlined input, painted as a shadow. */
function glowStyle(color: string): ViewStyle {
  return Platform.select<ViewStyle>({
    android: { elevation: SELECT_GLOW.rest.blur / 2 },
    default: {
      shadowColor: color,
      shadowOpacity: SELECT_GLOW.rest.alpha,
      shadowRadius: SELECT_GLOW.rest.blur,
      shadowOffset: { width: 0, height: 0 },
    },
  });
}

interface MenuProps {
  items: SelectItem[];
  value: SelectValue;
  testIdFor: (value: SelectValue) => string;
  onPick: (item: SelectItem) => void;
  onKey: (event: WebKeyEvent) => void;
}

/** The option list: MUI's `Menu`, under the field rather than portalled over it. */
function SelectMenu({ items, value, testIdFor, onPick, onKey }: MenuProps): React.JSX.Element {
  const theme = useUiTheme();
  const { height } = useWindowDimensions();
  const textStyle = optionTextStyle(theme);

  return (
    <View
      style={menuStyle(theme, height - SELECT_MENU.maxHeightInset)}
      {...webRole('listbox')}
      {...webKeyDown(onKey)}
    >
      <ScrollView>
        {items.map((item) => {
          const selected = String(item.value) === String(value);
          return (
            <Pressable
              key={`${item.placeholder ? 'placeholder' : 'option'}-${item.value}`}
              role="option"
              aria-selected={selected}
              aria-disabled={item.disabled}
              disabled={item.disabled}
              testID={item.placeholder ? undefined : testIdFor(item.value)}
              onPress={() => onPick(item)}
              style={optionStyle(theme, selected, item.disabled)}
            >
              <RNText style={textStyle}>{item.label}</RNText>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

interface TriggerProps {
  testID: string;
  look: SelectLook;
  open: boolean;
  disabled: boolean;
  error: boolean;
  glow: boolean;
  display: string;
  /** Its accessible name and description, from `triggerNaming`. */
  naming: object;
  triggerRef: React.Ref<View>;
  onToggle: () => void;
  onKey: (event: WebKeyEvent) => void;
}

/**
 * The field itself: MUI's display slot and its arrow, under one `combobox`.
 *
 * `tabIndex` is spelled out because react-native-web only makes a handful of
 * roles focusable on its own, and `combobox` is not one of them — without it
 * the control would not be a tab stop. It goes to -1 when disabled, which is
 * what the web does by leaving the attribute off a disabled field entirely.
 */
function SelectTrigger(props: TriggerProps): React.JSX.Element {
  const theme = useUiTheme();
  const { testID, look, open, disabled, error, glow, display } = props;

  return (
    <Pressable
      ref={props.triggerRef}
      testID={testID}
      role="combobox"
      tabIndex={disabled ? -1 : 0}
      aria-expanded={open}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={props.onToggle}
      style={[look.box, glow ? glowStyle(theme.palette.primary.main) : null]}
      {...webAria({
        'aria-haspopup': 'listbox',
        'aria-invalid': error,
      })}
      {...props.naming}
      {...webKeyDown(props.onKey)}
    >
      <RNText style={look.display} numberOfLines={1}>
        {display}
      </RNText>
      <Icon
        name="ArrowDropDown"
        size={SELECT_ICON.size}
        color={disabled ? theme.palette.action.disabled : theme.palette.action.active}
        testID={`${testID}-icon`}
        style={[
          { marginLeft: look.iconGap },
          open ? { transform: [{ rotate: `${SELECT_ICON.openRotateDeg}deg` }] } : null,
        ]}
      />
    </Pressable>
  );
}

/** The value the control shows, controlled by the caller or held here. */
function useSelectValue(
  value: SelectValue | undefined,
  defaultValue: SelectValue | undefined,
): [SelectValue, (next: SelectValue) => void] {
  const [own, setOwn] = React.useState<SelectValue>(defaultValue ?? '');
  return [value ?? own, setOwn];
}

/** What `inputRef` hands out: a `focus()` that lands on the trigger, or nowhere while disabled. */
function useTriggerFocus(inputRef: SelectProps['inputRef'], disabled: boolean): React.RefObject<View | null> {
  const triggerRef = React.useRef<View | null>(null);
  React.useImperativeHandle(
    inputRef,
    () => ({
      focus: () => {
        if (!disabled) focusOn(triggerRef.current);
      },
    }),
    [disabled],
  );
  return triggerRef;
}

/**
 * Android's Back closes an open list instead of leaving the screen, and is left
 * alone while the list is closed. A browser has Escape, on the trigger and in the
 * list, and react-native-web logs an error when `BackHandler` is subscribed to.
 */
function useBackCloses(open: boolean, close: () => void): void {
  useEscapeKey(close, { active: open && Platform.OS !== 'web' });
}

/** The keys that open MUI's select. `Enter` is not here: `Pressable` answers it as a press. */
const OPENING_KEYS = [' ', 'ArrowDown', 'ArrowUp'];

/**
 * The opening keys, on the trigger. They only ever open, and none of them
 * scrolls the page under the field, as on the web. `Pressable` leaves Space
 * alone on a `combobox` (it answers it for a button), so nothing toggles twice.
 */
function openByKey(event: WebKeyEvent, open: () => void): void {
  if (!OPENING_KEYS.includes(event.key)) return;
  event.preventDefault();
  open();
}

/** Escape, on the trigger and in the list; a control disabled with its list open still closes. */
function closeByKey(event: WebKeyEvent, close: () => void): void {
  if (event.key === 'Escape') close();
}

type OpenListProps = Pick<SelectProps, 'inputRef' | 'onOpen' | 'onClose'> & { disabled: boolean };

/** Whether the list is open, the trigger, and the ways to open and close it. */
function useOpenList({ disabled, inputRef, onOpen, onClose }: OpenListProps): {
  open: boolean;
  setOpenState: (next: boolean) => void;
  triggerRef: React.RefObject<View | null>;
  closeToTrigger: () => void;
} {
  const [open, setOpen] = React.useState(false);
  const triggerRef = useTriggerFocus(inputRef, disabled);

  const setOpenState = (next: boolean): void => {
    if (next === open) return;
    setOpen(next);
    (next ? onOpen : onClose)?.();
  };

  // The option that held the focus goes with the list: hand it back to the trigger,
  // as MUI's menu does, before any callback so a caller can still move it.
  const closeToTrigger = (): void => {
    if (!open) return;
    focusOn(triggerRef.current);
    setOpenState(false);
  };
  useBackCloses(open, closeToTrigger);

  return { open, setOpenState, triggerRef, closeToTrigger };
}

/** The pulse bar, at the field's own height and corner. */
function SelectPulse({
  theme,
  size,
  testID,
}: {
  theme: UiTheme;
  size: SelectProps['size'];
  testID: string;
}): React.JSX.Element {
  return (
    <FieldPulse
      color={theme.palette.primary.main}
      radius={theme.radius.field}
      height={fieldHeightPx(theme.fieldHeight, size ?? 'md')}
      testID={testID}
    />
  );
}

/**
 * The field's own box. Raised while open: react-native-web gives every View
 * `z-index: 0`, so the anchor's z-index stays inside this root, and the next
 * field down would paint over the list and take its taps.
 */
function rootStyle(theme: UiTheme, fullWidth: boolean | undefined, open: boolean): StyleProp<ViewStyle> {
  return [styles.root, fullWidth ? styles.fullWidth : styles.auto, open ? { zIndex: theme.zIndex.modal } : null];
}

/**
 * The native `Select`.
 *
 * The list is an absolutely positioned panel under the field rather than a
 * portal over the screen: React Native's `Modal` traps focus, which is right
 * for a dialog and wrong for a dropdown — and wrong for the shared stories,
 * which expect the trigger to keep focus while the list is open. The trade is
 * recorded in `NATIVE-NOTES.md`.
 */
export const Select = React.forwardRef<View, SelectProps>((rawProps, ref) => {
  const {
    variant, options, label, helperText, fullWidth, size, placeholder, error, glow, pulse,
    disabled, value, defaultValue, onChange, onOpen, onClose, inputRef, style, wrapOptions: _wrapOptions, ...others
  } = resolveSelectProps(rawProps);

  const theme = useUiTheme();
  const { open, setOpenState, triggerRef, closeToTrigger } = useOpenList({ disabled, inputRef, onOpen, onClose });
  useRaisesHolder(open);
  const [current, setCurrent] = useSelectValue(value, defaultValue);
  const labelId = React.useId();
  const helperId = React.useId();

  const items = selectItems(options, placeholder);
  const display = displayLabel(items, current);
  const [caller, rest] = splitNaming(others);
  const ids = selectTestIds(resolveTestId(rest));
  const state: FieldState = { focused: open && !disabled, error, disabled };
  const look = selectLook(theme, variant, size, state);

  const pick = (item: SelectItem): void => {
    closeToTrigger();
    if (item.option === undefined) return;
    setCurrent(item.value);
    onChange?.({ target: { value: item.value } }, item.option);
  };

  return (
    <View
      ref={ref}
      testID={ids.root}
      style={[rootStyle(theme, fullWidth, open), style]}
      {...withoutTestIdProps(rest)}
    >
      {pulse ? <SelectPulse theme={theme} size={size} testID={`${ids.trigger}-pulse`} /> : null}
      {label === undefined ? null : (
        <RNText id={labelId} style={labelStyle(theme, inputVariantFor(variant), size, state)}>
          {label}
        </RNText>
      )}
      <View style={[styles.anchor, open ? { zIndex: theme.zIndex.modal } : null]}>
        <SelectTrigger
          testID={ids.trigger}
          look={look}
          open={open}
          disabled={disabled}
          error={error}
          glow={glow}
          display={display}
          naming={triggerNaming({ caller, label, labelId, helperText, helperId, display })}
          triggerRef={triggerRef}
          onToggle={() => setOpenState(!open)}
          onKey={(event) => {
            closeByKey(event, closeToTrigger);
            if (!disabled) openByKey(event, () => setOpenState(true));
          }}
        />
        {open ? (
          <SelectMenu
            items={items}
            value={current}
            testIdFor={ids.option}
            onPick={pick}
            onKey={(event) => closeByKey(event, closeToTrigger)}
          />
        ) : null}
      </View>
      {helperText === undefined ? null : (
        <RNText id={helperId} style={helperStyle(theme, inputVariantFor(variant), selectInputSize(size), state)}>
          {helperText}
        </RNText>
      )}
    </View>
  );
});

Select.displayName = 'Select';
// On a device the helper text is its hint, which a hint handed to it would replace.
(Select as HintRuled<SelectProps>).describingTextWith = ({ helperText }) => helperText;
(Select as HintRuled<SelectProps>).describingTextIsHint = true;
/** A `Select` that keeps its own choice says none: `defaultValue` says where it started. */
(Select as NoPressRuled<SelectProps>).readsWhenOffAs = (props) => {
  const { value, options, placeholder } = resolveSelectProps(props);
  return value === undefined ? {} : readsValue(displayLabel(selectItems(options, placeholder), value));
};
(Select as InlineLevel).inlineLevel = ({ fullWidth }) => fullWidth === false;

const styles = StyleSheet.create({
  root: {
    position: 'relative',
  },
  anchor: {
    position: 'relative',
  },
  fullWidth: {
    alignSelf: 'stretch',
    width: '100%',
  },
  auto: {
    alignSelf: 'flex-start',
  },
});
