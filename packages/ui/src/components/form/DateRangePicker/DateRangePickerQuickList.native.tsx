import * as React from 'react';
import { Pressable, ScrollView, Text as RNText, View } from 'react-native';

import { quickEntries, quickEntry, quickLabel, quickReason, type EntryState } from './DateRangePicker.look.native';
import type { ResolvedQuickRange } from './DateRangePicker.types.native';
import { webAria } from '../../../platform/aria';
import { useFocusRing } from '../../../platform/focus-ring.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';

interface QuickEntryProps {
  option: ResolvedQuickRange;
  active: boolean;
  narrow: boolean;
  reason: string;
  testID: string;
  onPick: (option: ResolvedQuickRange) => void;
}

/** One quick range: a button that stays pressed while the draft is its window. */
function QuickEntry({ option, active, narrow, reason, testID, onPick }: QuickEntryProps): React.JSX.Element {
  const theme = useUiTheme();
  const { focused, handlers } = useFocusRing();
  const reasonId = React.useId();
  const look: EntryState = { narrow, active, overMax: option.overMax, pressed: false, focused };

  return (
    <Pressable
      role="button"
      testID={testID}
      aria-pressed={active}
      accessibilityState={{ selected: active }}
      // Over the cap it is offered and refused, its reason in its own text: a
      // screen reader on a device still lands on a disabled button and reads both.
      disabled={option.overMax}
      {...webAria({ 'aria-describedby': option.overMax ? reasonId : undefined })}
      onPress={() => onPick(option)}
      {...handlers}
      style={({ pressed }) => quickEntry(theme, { ...look, pressed })}
    >
      <RNText style={quickLabel(theme, look)}>{option.label}</RNText>
      {option.overMax ? (
        <RNText nativeID={reasonId} style={quickReason(theme)}>
          {reason}
        </RNText>
      ) : null}
    </Pressable>
  );
}

export interface DateRangeQuickListProps {
  options: ResolvedQuickRange[];
  /** The entry the current draft equals, if any. */
  activeId: string | undefined;
  onPick: (option: ResolvedQuickRange) => void;
  /** Why an entry is refused, rendered under it. */
  reasonFor: (option: ResolvedQuickRange) => string;
  /** Accessible name of the group. */
  label: string;
  dataTestId: string;
  /** Over the months: ONE row of pills that scrolls, so the months stay in view. */
  narrow: boolean;
}

/** The quick ranges: a column beside the months, a row of pills that scrolls over them. */
export function DateRangeQuickList(props: DateRangeQuickListProps): React.JSX.Element {
  const { options, activeId, onPick, reasonFor, label, dataTestId, narrow } = props;
  const theme = useUiTheme();
  const entries = options.map((option) => (
    <QuickEntry
      key={option.id}
      option={option}
      active={option.id === activeId}
      narrow={narrow}
      reason={option.overMax ? reasonFor(option) : ''}
      testID={`${dataTestId}-quick-${option.id}`}
      onPick={onPick}
    />
  ));
  const box = quickEntries(theme, narrow);

  return (
    <View role="group" aria-label={label} testID={`${dataTestId}-quick-list`}>
      {narrow ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          // A typed day keeps its keyboard up: the first tap on a pill must still pick it.
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={box}
        >
          {entries}
        </ScrollView>
      ) : (
        <View style={box}>{entries}</View>
      )}
    </View>
  );
}
