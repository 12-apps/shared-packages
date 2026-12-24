import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  Pressable,
  StyleSheet,
  Text as RNText,
  type TextInput,
  View,
} from 'react-native';

import { useOwnPress } from './Command.click.native';
import {
  CommandInkContext,
  descriptionStyle,
  fieldStyle,
  hairlineStyle,
  headingStyle,
  inputRowStyle,
  labelStyle,
  messageBoxStyle,
  messageStyle,
  paperInks,
  rowStyle,
  shortcutBoxStyle,
  shortcutTextStyle,
  type CommandInks,
} from './Command.look.native';
import { groupItems } from './Command.state';
import type {
  CommandEmptyProps,
  CommandGroupProps,
  CommandInputProps,
  CommandItemProps,
  CommandListProps,
  CommandLoadingProps,
  CommandSeparatorProps,
} from './Command.types.native';
import { EN_US_UI_LABELS } from '../../../en-US.labels';
import { Icon } from '../../../icons/Icon.native';
import { webDisabled, webKeepsFocus, webRole } from '../../../platform/aria';
import type { KeepsTouch } from '../../../platform/control-press';
import { CloseButton } from '../../../platform/close-button.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import type { InlineLevel } from '../../../platform/inline-level';
import { PlaceholderField } from '../../../platform/placeholder-field.native';
import { resolveTestId } from '../../../platform/test-id';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';

const SPINNER_SIZE = 24;
const CLEAR_LABEL = 'Clear search';

/** The theme, and the inks of the surface the part stands on. */
export function useCommandInks(): { theme: UiTheme; inks: CommandInks } {
  const theme = useUiTheme();
  return { theme, inks: React.useContext(CommandInkContext) ?? paperInks(theme) };
}

export interface CommandFieldProps extends CommandInputProps {
  fieldRef: React.RefObject<TextInput | null>;
}

/** The search row: the icon, the field, and the button that empties it. */
export function CommandField({ fieldRef, ...props }: CommandFieldProps): React.JSX.Element {
  const { theme, inks } = useCommandInks();
  const ownPress = useOwnPress('clear');
  const { value, disabled = false, onChange } = props;
  const testId = resolveTestId(props);
  return (
    <View style={[inputRowStyle(theme), props.style]}>
      <Icon name="Search" color={inks.icon} />
      <PlaceholderField
        fieldRef={fieldRef}
        value={value}
        onChangeText={onChange}
        onFocus={() => props.onFocus?.()}
        onBlur={() => props.onBlur?.()}
        editable={!disabled}
        aria-disabled={disabled}
        {...webDisabled(disabled)}
        autoFocus={props.autoFocus}
        placeholder={props.placeholder}
        placeholderInk={inks.quiet}
        returnKeyType="search"
        // The key puts a device's keyboard away, to show more of the list; in a
        // browser Enter leaves the caret in the field, as in the web's.
        blurOnSubmit={Platform.OS !== 'web'}
        testID={testId}
        style={fieldStyle(theme, inks, disabled)}
      />
      {value ? (
        <View {...ownPress}>
          <CloseButton
            label={props.clearLabel ?? CLEAR_LABEL}
            testID={`${testId ?? 'command-input'}-clear`}
            color={inks.icon}
            onPress={() => {
              onChange?.('');
              // The button goes with the text, and the focus would go with it.
              fieldRef.current?.focus();
            }}
          />
        </View>
      ) : null}
    </View>
  );
}

export function CommandInput(props: CommandInputProps): React.JSX.Element {
  const fieldRef = React.useRef<TextInput>(null);
  return <CommandField {...props} fieldRef={fieldRef} />;
}

export function CommandEmpty({ message = EN_US_UI_LABELS.command.empty, ...props }: CommandEmptyProps): React.JSX.Element {
  const { theme, inks } = useCommandInks();
  return (
    <View testID={resolveTestId(props)} style={[messageBoxStyle(theme), props.style]}>
      <RNText style={messageStyle(theme, inks)}>{message}</RNText>
    </View>
  );
}

export function CommandLoading({ message = EN_US_UI_LABELS.command.loading, ...props }: CommandLoadingProps): React.JSX.Element {
  const { theme, inks } = useCommandInks();
  return (
    <View testID={resolveTestId(props)} style={[messageBoxStyle(theme), props.style]}>
      <ActivityIndicator
        accessibilityLabel={message}
        color={inks.accent}
        size={Platform.OS === 'ios' ? 'small' : SPINNER_SIZE}
      />
      <RNText style={messageStyle(theme, inks)}>{message}</RNText>
    </View>
  );
}

export function CommandSeparator({ style }: CommandSeparatorProps): React.JSX.Element {
  const { theme, inks } = useCommandInks();
  return <View {...webRole('separator')} style={[hairlineStyle(inks), { marginVertical: theme.spacing(1) }, style]} />;
}

function Shortcut({ keys }: { keys: string }): React.JSX.Element {
  const { theme, inks } = useCommandInks();
  return (
    <View style={[styles.shortcut, shortcutBoxStyle(theme, inks)]}>
      <RNText style={shortcutTextStyle(theme, inks)}>{keys}</RNText>
    </View>
  );
}

/** One command. Its shortcut takes a line of its own where the words leave it no room. */
function CommandRow(props: CommandItemProps): React.JSX.Element {
  const { theme, inks } = useCommandInks();
  const ring = useFocusRing();
  const ownPress = useOwnPress('row');
  const { disabled = false, selected = false } = props;
  return (
    <Pressable
      role="button"
      aria-selected={selected ? true : undefined}
      disabled={disabled}
      onPress={props.onSelect}
      testID={resolveTestId(props)}
      {...ownPress}
      {...webKeepsFocus()}
      {...ring.handlers}
      style={({ pressed }) => [
        rowStyle(theme, inks, { selected, pressed, disabled, focused: ring.focused }),
        disabled && Platform.OS === 'web' ? styles.clickThrough : null,
      ]}
    >
      {props.icon ? <View style={styles.icon}>{renderTextChildren(props.icon, labelStyle(theme, inks, false))}</View> : null}
      <View style={styles.words}>
        <View style={styles.text}>
          <RNText style={labelStyle(theme, inks, selected)}>{props.label}</RNText>
          {props.showDescription && props.description ? (
            <RNText style={descriptionStyle(theme, inks)}>{props.description}</RNText>
          ) : null}
        </View>
        {props.showShortcut && props.shortcut ? <Shortcut keys={props.shortcut} /> : null}
      </View>
    </Pressable>
  );
}

export function CommandGroup({ heading, items = [], onSelect, selectedId, ...props }: CommandGroupProps): React.JSX.Element {
  const { theme, inks } = useCommandInks();
  return (
    <View testID={resolveTestId(props, heading ? `command-group-${heading}` : undefined)} style={props.style}>
      {heading ? <RNText style={headingStyle(theme, inks)}>{heading}</RNText> : null}
      {items.map((item) => (
        <CommandRow
          key={item.id}
          {...item}
          selected={selectedId === item.id}
          onSelect={() => onSelect?.(item)}
          showShortcut={props.showShortcuts}
          showDescription={props.showDescriptions}
          dataTestId={`command-item-${item.id}`}
        />
      ))}
    </View>
  );
}

export function CommandList({ items = [], emptyMessage, showCategories, loading, ...props }: CommandListProps): React.JSX.Element {
  const { theme } = useCommandInks();
  const groups = React.useMemo(() => groupItems(items, showCategories), [items, showCategories]);
  const testId = resolveTestId(props);
  const childId = (suffix: string): string | undefined => (testId ? `${testId}-${suffix}` : undefined);

  if (loading) return <CommandLoading dataTestId={childId('loading')} />;
  if (items.length === 0) return <CommandEmpty message={emptyMessage} dataTestId={childId('empty')} />;

  return (
    <View testID={testId} style={[{ paddingVertical: theme.spacing(1) }, props.style]}>
      {Object.entries(groups).map(([category, categoryItems]) => (
        <CommandGroup
          key={category}
          heading={category}
          items={categoryItems}
          onSelect={props.onSelect}
          selectedId={props.selectedId}
          showShortcuts={props.showShortcuts}
          showDescriptions={props.showDescriptions}
        />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  /** A browser makes no click on a disabled button: it goes to the paper, as on the web. */
  clickThrough: { pointerEvents: 'none' },
  icon: { minWidth: 40, alignItems: 'flex-start' },
  words: { flex: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 8 },
  text: { flexGrow: 1, flexShrink: 1, maxWidth: '100%', marginVertical: 4 },
  /** The auto margin keeps it at the row's end on a line of its own too. */
  shortcut: { maxWidth: '100%', marginLeft: 'auto' },
});

(CommandInput as KeepsTouch).keepsItsTouch = true;
CommandInput.displayName = 'CommandInput';
(CommandInput as InlineLevel).inlineLevel = false;
CommandEmpty.displayName = 'CommandEmpty';
(CommandEmpty as InlineLevel).inlineLevel = false;
CommandLoading.displayName = 'CommandLoading';
(CommandLoading as InlineLevel).inlineLevel = false;
CommandSeparator.displayName = 'CommandSeparator';
(CommandSeparator as InlineLevel).inlineLevel = false;
CommandGroup.displayName = 'CommandGroup';
(CommandGroup as InlineLevel).inlineLevel = false;
CommandList.displayName = 'CommandList';
(CommandList as InlineLevel).inlineLevel = false;
