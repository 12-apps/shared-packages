import * as React from 'react';
import { Platform, Pressable, ScrollView, Text, TextInput, View } from 'react-native';

import { collectBranchIds, collectLeafIds } from './category-tree';
import {
  QUICK_REACH,
  chipInk,
  chipRemovePictureStyle,
  chipRemoveSize,
  chipRemoveStyle,
  chipStyle,
  chipTextStyle,
  chipWrapStyle,
  headStyle,
  quickActionStyle,
  quickDotStyle,
  quickRowStyle,
  quickTextStyle,
  searchClearPictureStyle,
  searchClearStyle,
  searchFieldStyle,
  searchGlyphSize,
  searchGlyphStyle,
  trayLabelStyle,
  trayScrollStyle,
  trayStyle,
} from './CategoryPanel.look.native';
import { px } from './CategorySelect.look.native';
import type { CategorySelectionChip } from './CategorySelect.types';
import { GlyphButton } from './GlyphButton.native';
import type { CategorySelectState } from './useCategorySelect';
import type { CategorySelectCopy } from '../../../copy';
import { Icon } from '../../../icons/Icon.native';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { placeholderInk } from '../Input/Input.metrics';

/** The two small × marks, in px of the library's 24-unit glyph. */
const CROSS_PX = 11;

interface QuickActionProps {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  testID: string;
}

function QuickAction({ label, onPress, disabled = false, testID }: QuickActionProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  return (
    <Pressable
      role="button"
      disabled={disabled}
      onPress={onPress}
      hitSlop={QUICK_REACH}
      testID={testID}
      {...handlers}
      style={quickActionStyle}
    >
      {({ pressed }) => <Text style={quickTextStyle(theme, { pressed, focused, disabled })}>{label}</Text>}
    </Pressable>
  );
}

interface HeadPartProps {
  state: CategorySelectState;
  dataTestId: string;
  copy: CategorySelectCopy;
}

/** Mark everything, and fold everything; each label says what its press will do. */
function QuickActions({ state, dataTestId, copy }: HeadPartProps): React.JSX.Element {
  const theme = useUiTheme();
  const { allGroups, draft, setDraft, isExpanded, setAllExpanded } = state;
  const leaves = React.useMemo(() => collectLeafIds(allGroups), [allGroups]);
  const branches = React.useMemo(() => collectBranchIds(allGroups), [allGroups]);
  const allPicked = leaves.length > 0 && draft.size >= leaves.length;
  const allExpanded = branches.length > 0 && branches.every((id) => isExpanded(id));
  return (
    <View style={quickRowStyle(theme)}>
      <QuickAction
        label={allPicked ? copy.deselectAll : copy.selectAll}
        disabled={leaves.length === 0}
        onPress={() => setDraft(new Set(allPicked ? [] : leaves))}
        testID={`${dataTestId}-select-all`}
      />
      <Text aria-hidden style={quickDotStyle(theme)}>
        ·
      </Text>
      <QuickAction
        label={allExpanded ? copy.collapseAll : copy.expandAll}
        onPress={() => setAllExpanded(!allExpanded)}
        testID={`${dataTestId}-expand-all`}
      />
    </View>
  );
}

interface PanelHeadProps extends HeadPartProps {
  single: boolean;
  sheet: boolean;
  fieldRef: React.RefObject<TextInput | null>;
  autoFocus: boolean;
  onClearQuery: () => void;
}

/** The search field, its ×, and the quick actions of multi-select. */
export function CategoryPanelHead(props: PanelHeadProps): React.JSX.Element {
  const { state, single, sheet, dataTestId, copy } = props;
  const theme = useUiTheme();
  const [focused, setFocused] = React.useState(false);
  const words = single ? copy.search.placeholderSingle : copy.search.placeholderMulti;
  return (
    <View style={headStyle(theme, sheet, single)}>
      <View style={{ justifyContent: 'center' }}>
        <View style={searchGlyphStyle(theme)}>
          <Icon name="Search" size={searchGlyphSize(theme)} color={theme.palette.text.primary} />
        </View>
        <TextInput
          ref={props.fieldRef}
          autoFocus={props.autoFocus}
          value={state.query}
          onChangeText={state.setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder={words}
          placeholderTextColor={placeholderInk(theme)}
          aria-label={words}
          autoComplete="off"
          autoCorrect={false}
          returnKeyType="search"
          // The key puts a device's keyboard away, to show more of the list; in
          // a browser Enter leaves the caret in the field.
          blurOnSubmit={Platform.OS !== 'web'}
          testID={`${dataTestId}-search`}
          style={searchFieldStyle(theme, focused)}
        />
        {state.query.length > 0 ? (
          <GlyphButton
            label={copy.search.clear}
            onPress={props.onClearQuery}
            testID={`${dataTestId}-search-clear`}
            style={searchClearStyle(theme)}
            picture={(press) => searchClearPictureStyle(theme, press)}
          >
            <Icon name="Close" size={px(theme, CROSS_PX)} color={theme.palette.text.secondary} />
          </GlyphButton>
        ) : null}
      </View>
      {single ? null : <QuickActions state={state} dataTestId={dataTestId} copy={copy} />}
    </View>
  );
}

interface PinnedTrayProps {
  chips: CategorySelectionChip[];
  onRemove: (chipId: string) => void;
  dataTestId: string;
  copy: CategorySelectCopy;
}

/** What is picked, above the list, where neither a scroll nor a search hides it. */
export function CategoryPinnedTray({ chips, onRemove, dataTestId, copy }: PinnedTrayProps): React.JSX.Element | null {
  const theme = useUiTheme();
  if (chips.length === 0) return null;
  return (
    <View testID={`${dataTestId}-pinned`} style={trayStyle(theme)}>
      <Text style={trayLabelStyle(theme)}>{copy.search.pinnedLabel(chips.length)}</Text>
      <ScrollView
        keyboardShouldPersistTaps="handled"
        style={trayScrollStyle(theme)}
        contentContainerStyle={chipWrapStyle(theme)}
      >
        {chips.map((chip) => (
          <View key={chip.id} style={chipStyle(theme)}>
            <Text style={chipTextStyle(theme)}>{chip.label}</Text>
            <View style={{ width: chipRemoveSize(theme), height: chipRemoveSize(theme) }} />
            <GlyphButton
              label={copy.search.removeChip(chip.label)}
              onPress={() => onRemove(chip.id)}
              testID={`${dataTestId}-unpin-${chip.id}`}
              style={chipRemoveStyle(theme)}
              picture={(press) => chipRemovePictureStyle(theme, press)}
            >
              <Icon name="Close" size={px(theme, CROSS_PX)} color={chipInk(theme)} />
            </GlyphButton>
          </View>
        ))}
      </ScrollView>
    </View>
  );
}
