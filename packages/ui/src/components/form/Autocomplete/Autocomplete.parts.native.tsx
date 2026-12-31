import * as React from 'react';
import {
  ActivityIndicator,
  Platform,
  Text,
  View,
  type LayoutChangeEvent,
  type NativeSyntheticEvent,
  type TextInput,
  type TextInputKeyPressEventData,
} from 'react-native';

import type { AutocompleteBaseProps, SuggestionType } from './Autocomplete.base';
import { highlightLabel, type MatchMode } from './Autocomplete.helpers';
import type { AutocompleteKeyEvent } from './Autocomplete.keys';
import {
  chipsStyle,
  ghostPlaceStyle,
  ghostTextStyle,
  matchStyle,
  suggestionDescriptionStyle,
  suggestionLabelStyle,
  suggestionStyle,
  suggestionTextStyle,
} from './Autocomplete.look.native';
import { AUTOCOMPLETE_SPINNER } from './Autocomplete.metrics';
import type { AutocompleteRules } from './useAutocompleteRules';
import { Icon } from '../../../icons/Icon.native';
import { webAria, webKeepsFocus } from '../../../platform/aria';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { markOnPaint } from '../../../tokens/painted-ground';
import { Chip } from '../../data-display/Chip/Chip.native';
import { GhostText } from '../ghost-text.native';
import { Input } from '../Input/Input.native';

type KeyPress = NativeSyntheticEvent<TextInputKeyPressEventData>;

/** A key that belongs to an input method still composing a character, which only a browser says. */
const isComposing = (event: KeyPress): boolean => (event.nativeEvent as { isComposing?: boolean }).isComposing === true;

interface FieldProps<T>
  extends Pick<AutocompleteBaseProps<T>, 'startAdornment' | 'inputAriaLabel' | 'autoFocus' | 'disabled' | 'isLoading'> {
  rules: AutocompleteRules<T, TextInput>;
  /** The list is on the screen, so its ids exist. */
  listed: boolean;
  placeholder: string;
  showGhost: boolean;
  accessibilityHint: string | undefined;
}

function LoadingMark(): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <ActivityIndicator
      // iOS has two sizes and no number between them.
      size={Platform.OS === 'ios' ? 'small' : AUTOCOMPLETE_SPINNER}
      color={markOnPaint(theme, theme.palette.primary)}
    />
  );
}

/** The combobox: a text field, and the ghost text over it. */
export function AutocompleteField<T>({ rules, listed, placeholder, showGhost, ...props }: FieldProps<T>): React.JSX.Element {
  const theme = useUiTheme();
  const [textBox, setTextBox] = React.useState<{ x: number; width: number } | null>(null);
  const { state } = rules;
  const press = (key: string, event: Pick<KeyPress, 'preventDefault'>): void =>
    rules.onKeyDown({ key, preventDefault: () => event.preventDefault() } satisfies AutocompleteKeyEvent);
  return (
    <View>
      <Input
        ref={state.inputRef}
        fullWidth
        id={rules.id}
        value={state.inputValue}
        onChangeText={rules.onText}
        onKeyPress={(event) => {
          const { key } = event.nativeEvent;
          // The return key is heard in `onSubmitEditing` alone: react-native-web
          // reports it here too, and a suggestion must be picked once.
          if (key !== 'Enter' && !isComposing(event)) press(key, event);
        }}
        onSubmitEditing={(event) => press('Enter', event)}
        onFocus={rules.onFocus}
        onBlur={() => {
          rules.onBlur();
          // On a device nothing else tells that the reader went elsewhere.
          rules.onClickAway();
        }}
        onLayout={({ nativeEvent }: LayoutChangeEvent) => setTextBox(nativeEvent.layout)}
        autoFocus={props.autoFocus ?? false}
        // Its own suggestions, never the platform's over them.
        autoComplete="off"
        autoCorrect={false}
        disabled={props.disabled ?? false}
        placeholder={placeholder}
        startAdornment={props.startAdornment}
        endAdornment={props.isLoading === true ? <LoadingMark /> : undefined}
        role="combobox"
        accessibilityHint={props.accessibilityHint}
        aria-label={props.inputAriaLabel}
        aria-expanded={listed}
        {...webAria({
          'aria-autocomplete': 'list',
          'aria-controls': listed ? rules.listId : undefined,
          // Typing can leave the cursor past the end of a shorter list.
          'aria-activedescendant':
            listed && state.activeIndex < rules.visibleSuggestions.length ? rules.activeDescendant : undefined,
        })}
      />
      {showGhost && state.ghost !== '' && state.isInputFocused ? (
        <GhostText
          value={state.inputValue}
          ghost={state.ghost}
          style={ghostTextStyle(theme)}
          place={ghostPlaceStyle(textBox)}
        />
      ) : null}
    </View>
  );
}

interface ChipListProps<T> {
  items: T[];
  getKey: (item: T) => string;
  getLabel: (item: T) => string;
  onRemove: (item: T) => void;
  removeLabel: ((label: string) => string) | undefined;
}

/** What is selected, in `multiple` mode. Removing one leaves the caret in the field. */
export function ChipList<T>({ items, getKey, getLabel, onRemove, removeLabel }: ChipListProps<T>): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View testID="selected-items-container" style={chipsStyle(theme)} {...webKeepsFocus()}>
      {items.map((item, index) => (
        <Chip
          key={`${getKey(item)}-${index}`}
          label={getLabel(item)}
          color="neutral"
          size="sm"
          deletable
          onDelete={() => onRemove(item)}
          deleteLabel={removeLabel?.(getLabel(item))}
          testID={`selected-chip-${index}`}
        />
      ))}
    </View>
  );
}

const TYPE_ICON = { link: 'Link', search: 'Search' } as const;

export interface DefaultSuggestionProps {
  label: string;
  description: string | undefined;
  type: SuggestionType | undefined;
  query: string;
  matchMode: MatchMode;
}

/** A suggestion's own row: the icon of its type, the label with what matched in bold, the description. */
export function DefaultSuggestion({ label, description, type, query, matchMode }: DefaultSuggestionProps): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <View style={suggestionStyle(theme)}>
      {type === undefined ? null : <Icon name={TYPE_ICON[type]} size={20} color={theme.palette.text.secondary} />}
      <View style={suggestionTextStyle(Boolean(description))}>
        <Text style={suggestionLabelStyle(theme)}>
          {highlightLabel(label, query, matchMode).map((segment, index) => (
            // The runs come from one label and never reorder.
            <Text key={index} style={segment.match ? matchStyle : undefined}>
              {segment.text}
            </Text>
          ))}
        </Text>
        {description ? <Text style={suggestionDescriptionStyle(theme)}>{description}</Text> : null}
      </View>
    </View>
  );
}
