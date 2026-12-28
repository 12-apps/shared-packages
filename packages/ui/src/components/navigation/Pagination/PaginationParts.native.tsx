import * as React from 'react';
import { Pressable, StyleSheet, Text as RNText, View, type GestureResponderEvent } from 'react-native';

import { itemTestSuffix, type PaginationBaseProps } from './Pagination.base';
import {
  asideTextStyle,
  ellipsisStyle,
  itemHitSlop,
  itemInk,
  itemStyle,
  itemTextStyle,
  minimalLineStyle,
  type ItemLook,
  type ItemState,
} from './Pagination.look.native';
import { ITEMS_PER_PAGE_MIN_WIDTH, MUI_PAGINATION_ITEM, PAGE_INFO_FONT, scaleFor } from './Pagination.metrics';
import type { PaginationItemModel, PaginationItemType } from './Pagination.range';
import FirstPage from '../../../icons/glyphs/FirstPage';
import LastPage from '../../../icons/glyphs/LastPage';
import NavigateBefore from '../../../icons/glyphs/NavigateBefore';
import NavigateNext from '../../../icons/glyphs/NavigateNext';
import { Icon } from '../../../icons/Icon.native';
import type { IconGlyph } from '../../../icons/Icon.types';
import { renderTextChildren } from '../../../platform/text-children';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { SizeValue } from '../../../tokens/vocabulary';
import { Select } from '../../form/Select/Select.native';

export type StepIcons = Pick<PaginationBaseProps, 'firstIcon' | 'lastIcon' | 'previousIcon' | 'nextIcon'>;

const STEP_ICON: Partial<Record<PaginationItemType, { slot: keyof StepIcons; glyph: IconGlyph }>> = {
  first: { slot: 'firstIcon', glyph: FirstPage },
  last: { slot: 'lastIcon', glyph: LastPage },
  previous: { slot: 'previousIcon', glyph: NavigateBefore },
  next: { slot: 'nextIcon', glyph: NavigateNext },
};

interface ItemProps {
  item: PaginationItemModel;
  look: ItemLook;
  icons: StepIcons;
  label: string;
  testId: string;
  onPress: (event: GestureResponderEvent, page: number) => void;
}

/** What an item draws inside its box: a number, a step's icon, or nothing for a dot. */
function ItemContent({ item, look, icons, state }: Pick<ItemProps, 'item' | 'look' | 'icons'> & { state: ItemState }): React.ReactNode {
  const theme = useUiTheme();
  const step = STEP_ICON[item.type];
  if (step) {
    const icon = icons[step.slot];
    if (icon) return renderTextChildren(icon, itemTextStyle(theme, look, state));
    return <Icon glyph={step.glyph} size={MUI_PAGINATION_ITEM.icon} color={itemInk(theme, look.variant, state)} />;
  }
  if (look.variant === 'dots') return null;
  return (
    <>
      <RNText style={itemTextStyle(theme, look, state)}>{item.page}</RNText>
      {look.variant === 'minimal' && state.selected ? <View style={minimalLineStyle(theme)} /> : null}
    </>
  );
}

/** One item of the row: a button that goes to its page, or the ellipsis between two. */
export function PaginationItem({ item, look, icons, label, testId, onPress }: ItemProps): React.JSX.Element {
  const theme = useUiTheme();
  const { page, selected, disabled } = item;

  if (page === null) {
    return (
      <View style={ellipsisStyle(theme, look, disabled)}>
        <RNText style={itemTextStyle(theme, look, { selected: false, disabled, pressed: false })}>…</RNText>
      </View>
    );
  }
  return (
    <Pressable
      testID={`${testId}-${itemTestSuffix(item.type, page)}`}
      role="button"
      aria-label={label}
      // A browser reads `aria-current`; a device has no such state and reads "selected".
      {...(selected ? { 'aria-current': 'page' } : {})}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      hitSlop={itemHitSlop(theme, look)}
      onPress={(event) => onPress(event, page)}
      style={({ pressed }) => itemStyle(theme, look, { selected, disabled, pressed })}
    >
      {({ pressed }) => <ItemContent item={item} look={look} icons={icons} state={{ selected, disabled, pressed }} />}
    </Pressable>
  );
}

export interface ItemsPerPageProps {
  /** The label in front of the select. */
  pageSizeLabel: string;
  value: number;
  options: number[];
  size: SizeValue;
  disabled: boolean;
  testId: string;
  /** Whether the list is open, which the whole control has to be raised for. */
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onChange: (value: number) => void;
}

export function ItemsPerPageSelect(props: ItemsPerPageProps): React.JSX.Element {
  const theme = useUiTheme();
  const { pageSizeLabel, value, options, size, disabled, testId, open, onOpenChange, onChange } = props;
  return (
    <View style={[styles.aside, { gap: theme.spacing(1) }, open ? { zIndex: theme.zIndex.modal } : null]}>
      <RNText style={[asideTextStyle(theme), styles.shrinks]}>{pageSizeLabel}</RNText>
      <Select
        dataTestId={testId}
        size={size}
        fullWidth={false}
        disabled={disabled}
        value={value}
        options={options.map((option) => ({ value: option, label: String(option) }))}
        onChange={(event) => onChange(Number(event.target.value))}
        onOpen={() => onOpenChange(true)}
        onClose={() => onOpenChange(false)}
        style={styles.select}
      />
    </View>
  );
}

export function PageInfo({ size, testId, children }: { size: SizeValue; testId: string; children: string }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <RNText testID={testId} style={[asideTextStyle(theme, scaleFor(size, PAGE_INFO_FONT)), styles.shrinks]}>
      {children}
    </RNText>
  );
}

const styles = StyleSheet.create({
  aside: { flexDirection: 'row', alignItems: 'center', maxWidth: '100%' },
  shrinks: { flexShrink: 1 },
  select: { minWidth: ITEMS_PER_PAGE_MIN_WIDTH, alignSelf: 'center' },
});
