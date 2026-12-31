import * as React from 'react';
import {
  Platform,
  Pressable,
  StyleSheet,
  Text as RNText,
  View,
  type ViewStyle,
} from 'react-native';

import { OptionList } from './OptionList.native';
import {
  fieldWords,
  resolveSelectProps,
  selectItems,
  selectTestIds,
  toggled,
  type FieldWords,
  type HeldValue,
  type SelectItem,
} from './Select.helpers';
import { selectLook, type SelectLook } from './Select.look.native';
import {
  SELECT_GLOW,
  SELECT_ICON,
  inputVariantFor,
  selectInputSize,
} from './Select.metrics';
import { splitNaming, triggerNaming } from './Select.naming.native';
import type { SelectListProps, SelectOption, SelectProps } from './Select.types.native';
import { Icon } from '../../../icons/Icon.native';
import { webAria } from '../../../platform/aria';
import { controlHandle } from '../../../platform/control-handle.native';
import type { KeepsTouch } from '../../../platform/control-press';
import { focusOn } from '../../../platform/focus.native';
import type { HintRuled } from '../../../platform/own-hint';
import { useRaisesHolder } from '../../../platform/raised-layer.native';
import { readsValue, type NoPressRuled } from '../../../platform/takes-no-press';
import { resolveTestId, withoutTestIdProps } from '../../../platform/test-id';
import { webKeyDown, type WebKeyEvent } from '../../../platform/web-keys';
import { fieldHeightPx } from '../../../tokens/field-height.core';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { roleHalo } from '../../../tokens/role-paint';
import type { UiTheme } from '../../../tokens/theme';
import { FieldPulse } from '../field-pulse.native';
import { behindLabel, helperStyle, labelStyle, type FieldState } from '../Input/Input.look.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { tooltipHold, type TooltipHold, type TooltipHoldRuled } from '../../../platform/tooltip-press';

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
  /** What a Tooltip around the field opens its hint with. */
  hold: TooltipHold;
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
      {...props.hold}
      style={[look.box, glow ? glowStyle(roleHalo(theme.palette.primary, 1)) : null]}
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
        color={look.icon}
        testID={`${testID}-icon`}
        style={[
          { marginLeft: look.iconGap },
          open ? { transform: [{ rotate: `${SELECT_ICON.openRotateDeg}deg` }] } : null,
        ]}
      />
    </Pressable>
  );
}

/**
 * What this component reads: `Select`'s props, with what only `MenuSelect` says
 * of the choice and of the list. One component draws both entries.
 */
type AnySelectProps = Omit<SelectProps, 'value' | 'defaultValue' | 'onChange'> &
  SelectListProps &
  FieldWords & {
    multiple?: boolean;
    value?: HeldValue;
    defaultValue?: HeldValue;
    onChange?: (event: { target: { value: HeldValue } }, option: SelectOption) => void;
  };

/** The value the control shows, controlled by the caller or held here. */
function useSelectValue(
  value: HeldValue | undefined,
  defaultValue: HeldValue | undefined,
  multiple: boolean,
): [HeldValue, (next: HeldValue) => void] {
  const [own, setOwn] = React.useState<HeldValue>(defaultValue ?? (multiple ? [] : ''));
  return [value ?? own, setOwn];
}

/** What `inputRef` hands out: a `focus()` that lands on the trigger, or nowhere while disabled. */
function useTriggerFocus(inputRef: SelectProps['inputRef'], disabled: boolean): React.RefObject<View | null> {
  const triggerRef = React.useRef<View | null>(null);
  React.useImperativeHandle(inputRef, () => controlHandle(() => (disabled ? null : triggerRef.current)), [disabled]);
  return triggerRef;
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

type OpenListProps = Pick<SelectProps, 'inputRef' | 'onOpen' | 'onClose'> & { disabled: boolean };

/** Whether the list is open, the trigger, and the ways to open and close it. */
function useOpenList({ disabled, inputRef, onOpen, onClose }: OpenListProps): {
  open: boolean;
  openList: () => void;
  triggerRef: React.RefObject<View | null>;
  closeList: () => void;
  /** Closes the list; `then` runs after `onClose`. */
  closeListThen: (then: () => void) => void;
} {
  const [open, setOpen] = React.useState(false);
  const triggerRef = useTriggerFocus(inputRef, disabled);
  const closing = React.useRef<(() => void) | null>(null);

  const openList = (): void => {
    if (open) return;
    setOpen(true);
    onOpen?.();
  };

  const closeListThen = (then: () => void): void => {
    if (!open) return;
    closing.current = () => {
      onClose?.();
      then();
    };
    setOpen(false);
  };
  // Takes nothing: a device's `Modal` hands its event to whatever closes it.
  const closeList = (): void => closeListThen(() => undefined);

  // Only once the list is gone: while it is mounted, react-native-web's focus trap takes
  // back any focus that leaves it. The option that held the focus went with the list, so
  // the trigger has it first, as in MUI's menu, and a callback may still send it on.
  React.useEffect(() => {
    if (open || closing.current === null) return;
    const callbacks = closing.current;
    closing.current = null;
    focusOn(triggerRef.current);
    callbacks();
  }, [open, triggerRef]);

  return { open, openList, triggerRef, closeList, closeListThen };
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
      fill={theme.palette.primary.main}
      radius={theme.radius.field}
      height={fieldHeightPx(theme.fieldHeight, size ?? 'md')}
      testID={testID}
    />
  );
}

/** What the open list alone reads, apart from the field's own props. */
function splitList<P extends SelectListProps>({ maxHeight, placement, tickChosen, touchRows, ...rest }: P): [SelectListProps, Omit<P, keyof SelectListProps>] {
  return [{ maxHeight, placement, tickChosen, touchRows }, rest];
}

interface Picking {
  current: HeldValue;
  setCurrent: (value: HeldValue) => void;
  multiple: boolean;
  onChange: AnySelectProps['onChange'];
  closeListThen: (then: () => void) => void;
}

/** A pressed option: one more or one less in a list of several, which stays open; the answer, and a closed list, otherwise. */
const picker =
  ({ current, setCurrent, multiple, onChange, closeListThen }: Picking) =>
  ({ option, value }: SelectItem): void => {
    if (option === undefined) return;
    if (multiple) {
      const next = toggled(current, value);
      setCurrent(next);
      onChange?.({ target: { value: next } }, option);
      return;
    }
    setCurrent(value);
    closeListThen(() => onChange?.({ target: { value } }, option));
  };

/** The label's words, held over what the effects of the field paint under them. */
const labelOver = (theme: UiTheme, { variant, size, glow, pulse }: Pick<ReturnType<typeof resolveSelectProps>, 'variant' | 'size' | 'glow' | 'pulse'>, state: FieldState) =>
  labelStyle(theme, inputVariantFor(variant), size, { ...state, behind: behindLabel(theme, glow ? SELECT_GLOW.rest.alpha : 0, pulse) });

/**
 * The native `Select`.
 *
 * The open list is over the page, in the native `Popover`'s `Modal`: drawn under
 * the field it was covered by whatever the page painted next, and clipped by any
 * parent that hides its overflow. As in MUI's menu, the focus is in the list
 * while it is open and back on the trigger once it closes.
 */
const SelectField = React.forwardRef<View, AnySelectProps>((rawProps, ref) => {
  const {
    variant, options, label, helperText, fullWidth, size, placeholder, error, glow, pulse,
    disabled, value, defaultValue, onChange, onOpen, onClose, inputRef, style, wrapOptions: _wrapOptions,
    multiple = false,
    renderValue,
    displayEmpty,
    ...unnamed
  } = resolveSelectProps(rawProps);

  const theme = useUiTheme();
  const { open, openList, triggerRef, closeList, closeListThen } = useOpenList({ disabled, inputRef, onOpen, onClose });
  useRaisesHolder(open);
  const [current, setCurrent] = useSelectValue(value, defaultValue, multiple);
  const labelId = React.useId();
  const helperId = React.useId();

  const items = selectItems(options, placeholder);
  const display = fieldWords(items, current, { renderValue, displayEmpty });
  const [list, others] = splitList(unnamed);
  const [caller, rest] = splitNaming(others);
  const ids = selectTestIds(resolveTestId(rest));
  const state: FieldState = { focused: open && !disabled, error, disabled };
  const look = selectLook(theme, variant, size, state);

  const pick = picker({ current, setCurrent, multiple, onChange, closeListThen });

  return (
    <View
      ref={ref}
      testID={ids.root}
      style={[styles.root, fullWidth ? styles.fullWidth : styles.auto, style]}
      {...withoutTestIdProps(rest)}
    >
      {pulse ? <SelectPulse theme={theme} size={size} testID={`${ids.trigger}-pulse`} /> : null}
      {label === undefined ? null : (
        <RNText id={labelId} style={labelOver(theme, { variant, size, glow, pulse }, state)}>
          {label}
        </RNText>
      )}
      <View style={styles.anchor}>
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
          hold={tooltipHold(rawProps)}
          onToggle={() => (open ? closeList() : openList())}
          onKey={(event) => {
            if (!disabled) openByKey(event, openList);
          }}
        />
        {open ? (
          <OptionList
            items={items}
            value={current}
            multiple={multiple}
            {...list}
            label={caller['aria-label'] ?? label}
            triggerRef={triggerRef}
            testID={`${ids.trigger}-list`}
            testIdFor={ids.option}
            onPick={pick}
            onClose={closeList}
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

/** The native `Select`; `Select.menu.native.tsx` types the same component for its second entry. */
export const Select = SelectField as React.ForwardRefExoticComponent<SelectProps & React.RefAttributes<View>>;

(Select as KeepsTouch).keepsItsTouch = true;
Select.displayName = 'Select';
(Select as TooltipHoldRuled).takesTooltipHold = true;
// On a device the helper text is its hint, which a hint handed to it would replace.
(Select as HintRuled<SelectProps>).describingTextWith = ({ helperText }) => helperText;
(Select as HintRuled<SelectProps>).describingTextIsHint = true;
/** A `Select` that keeps its own choice says none: `defaultValue` says where it started. */
(Select as NoPressRuled<AnySelectProps>).readsWhenOffAs = (props) => {
  const { value, options, placeholder } = resolveSelectProps(props);
  return value === undefined ? {} : readsValue(fieldWords(selectItems(options, placeholder), value, props));
};
// With no `value` of the caller's, the choice or the placeholder it shows is its own.
(Select as NoPressRuled<SelectProps>).visibleTextWith = ({ label, value }) => (value === undefined ? undefined : label);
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
