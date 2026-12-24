import * as React from 'react';
import { Linking, View, type TextInput } from 'react-native';

import type { AutocompleteBaseProps } from './Autocomplete.base';
import { defaultGetKey, defaultGetLabel, defaultGetSuggestionType } from './Autocomplete.helpers';
import { suggestionLabelStyle } from './Autocomplete.look.native';
import { AutocompleteField, ChipList, DefaultSuggestion } from './Autocomplete.parts.native';
import type { AutocompleteOption, AutocompleteProps } from './Autocomplete.types.native';
import { useAutocompleteRules, type AutocompleteRules } from './useAutocompleteRules';
import type { KeepsTouch } from '../../../platform/control-press';
import type { InlineLevel } from '../../../platform/inline-level';
import type { NoPressRuled } from '../../../platform/takes-no-press';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { useBoundOpener } from '../../navigation/Link/navigation-context';
import { fieldCovered } from '../Input/Input.native';
import { FieldWithList } from '../field-list/FieldWithList.native';
import type { FieldListMessage, FieldListRow } from '../field-list/FieldWithList.types.native';

/** The host's own way out of the app when it binds one, else the system's; a refusal is swallowed, never unhandled. */
function useOpenLink(): (url: string) => void {
  const open = useBoundOpener();
  return open ?? ((url) => void Linking.openURL(url).catch(() => undefined));
}

/** The caller's own row, or the default one. */
function SuggestionContent<T>({ item, active, query, props }: {
  item: T;
  active: boolean;
  query: string;
  props: AutocompleteBaseProps<T>;
}): React.JSX.Element {
  const theme = useUiTheme();
  // A caller's bare words need a `Text` here, as they do not on the web.
  if (props.renderSuggestion) {
    return <>{renderTextChildren(props.renderSuggestion(item, { active, query }), suggestionLabelStyle(theme))}</>;
  }
  return (
    <DefaultSuggestion
      label={(props.getLabel ?? defaultGetLabel)(item)}
      description={props.getDescription?.(item)}
      type={(props.getSuggestionType ?? defaultGetSuggestionType)(item)}
      query={query}
      matchMode={props.matchMode ?? 'contains'}
    />
  );
}

function rowsOf<T>(props: AutocompleteBaseProps<T>, rules: AutocompleteRules<T, TextInput>): FieldListRow[] {
  const { activeIndex, inputValue } = rules.state;
  return rules.visibleSuggestions.map((item, index) => {
    const active = index === activeIndex;
    return {
      key: (props.getKey ?? defaultGetKey)(item),
      id: `${rules.optionIdPrefix}-${index}`,
      content: <SuggestionContent item={item} active={active} query={inputValue} props={props} />,
      selected: active,
      onPick: () => rules.selectItem(item),
      testID: `suggestion-item-${index}`,
    };
  });
}

function messageOf<T>(props: AutocompleteBaseProps<T>, showsNoResults: boolean): FieldListMessage | undefined {
  if (props.isLoading === true) return { text: props.copy.loading, busy: true };
  return showsNoResults ? { text: props.copy.noResults } : undefined;
}

/** How many there are, then the one under the cursor. */
function spokenOf<T>(props: AutocompleteProps<T>, rules: AutocompleteRules<T, TextInput>): string {
  const items = rules.visibleSuggestions;
  const count = props.countLabel?.(items.length) ?? String(items.length);
  const active = items[rules.state.activeIndex];
  return active === undefined ? count : `${count}, ${(props.getLabel ?? defaultGetLabel)(active)}`;
}

/** What is chosen, in `multiple` mode alone. */
function SelectedItems<T>({ props, onRemove }: { props: AutocompleteProps<T>; onRemove: (item: T) => void }): React.JSX.Element | null {
  const items = props.selectedItems ?? [];
  if (props.multiple !== true || items.length === 0) return null;
  return (
    <ChipList
      items={items}
      getKey={props.getKey ?? defaultGetKey}
      getLabel={props.getLabel ?? defaultGetLabel}
      onRemove={onRemove}
      removeLabel={props.removeLabel}
    />
  );
}

/**
 * The native `Autocomplete`: the web's rules (`useAutocompleteRules`) on a
 * device's field, with the list drawn by the nearest `PortalHost`.
 */
export function Autocomplete<T = AutocompleteOption>(props: AutocompleteProps<T>): React.JSX.Element {
  const openLink = useOpenLink();
  const rules = useAutocompleteRules<T, TextInput>(props, { openLink, holdsNewerText: true });
  const { state } = rules;
  const message = messageOf(props, rules.showsNoResults);
  // With no text and nothing to suggest there is no list to draw, nor to name.
  // A disabled field has none either: the rules open it again while it says it is focused.
  const listed = state.open && props.disabled !== true && (message !== undefined || rules.visibleSuggestions.length > 0);
  return (
    <View testID="autocomplete-container" style={props.style}>
      <SelectedItems props={props} onRemove={rules.removeSelectedItem} />
      <FieldWithList
        open={listed}
        onDismiss={rules.onClickAway}
        listId={rules.listId}
        label={props.inputAriaLabel}
        rows={rowsOf(props, rules)}
        activeIndex={state.activeIndex}
        onHover={state.setActiveIndex}
        message={message}
        spoken={message?.text ?? spokenOf(props, rules)}
        paperTestID="suggestions-dropdown"
        listTestID="suggestions-list"
      >
        <AutocompleteField
          rules={rules}
          listed={listed}
          placeholder={props.placeholder ?? props.copy.placeholder}
          showGhost={props.showGhostText ?? true}
          startAdornment={props.startAdornment}
          inputAriaLabel={props.inputAriaLabel}
          autoFocus={props.autoFocus}
          disabled={props.disabled}
          isLoading={props.isLoading}
          // Not of its public type: a `Tooltip` that is no stop over the field hands it its title.
          accessibilityHint={(props as { accessibilityHint?: string }).accessibilityHint}
        />
      </FieldWithList>
    </View>
  );
}

(Autocomplete as KeepsTouch).keepsItsTouch = true;
// The chips of a field with several answers are removed by touch, disabled or not.
const hasControls = ({ multiple, selectedItems, startAdornment }: AutocompleteProps): boolean =>
  (multiple === true && (selectedItems?.length ?? 0) > 0) || !fieldCovered({ startAdornment });
(Autocomplete as NoPressRuled<AutocompleteProps>).coveredWhenOffWith = (props) => !hasControls(props);
(Autocomplete as NoPressRuled<AutocompleteProps>).holdsOwnControlWith = hasControls;
Autocomplete.displayName = 'Autocomplete';
(Autocomplete as InlineLevel).inlineLevel = false;
