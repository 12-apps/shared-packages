import * as React from 'react';
import { Pressable, StyleSheet, Text, View, type LayoutChangeEvent, type TextStyle, type ViewStyle } from 'react-native';

import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { MENU_ITEM_FONT_SIZE, MENU_ITEM_MIN_HEIGHT, MENU_ITEM_PADDING_Y } from './DropdownMenu.metrics';
import { webAria, webRole } from '../../../platform/aria';
import { renderTextChildren } from '../../../platform/text-children';
import { alpha } from '../../../tokens/color';
import { tintOf } from '../../../tokens/declared-role';
import type { UiTheme } from '../../../tokens/theme';
import { selectedWashAlpha } from '../../form/Select/Select.metrics';

/** The paper and the rows of a native menu: `DropdownMenu` and `ContextMenu` draw the same ones. */

export type MenuRowSize = keyof typeof MENU_ITEM_MIN_HEIGHT;

/** The three sizes a row has: every other name is the middle one. */
export function menuRowSize(size: string | undefined): MenuRowSize {
  return size === 'sm' || size === 'lg' ? size : 'md';
}

/** What a menu's rows are drawn with, besides each row's own ink. */
export interface MenuLook {
  text: string;
  secondary: string;
  disabled: string;
  divider: string;
  pressed: string;
  /** The room around a row. */
  row: ViewStyle;
  header?: TextStyle;
}

export function menuLook(theme: UiTheme): MenuLook {
  const { text, divider, action } = theme.palette;
  return {
    text: text.primary,
    secondary: text.secondary,
    disabled: text.disabled,
    divider,
    pressed: action.hover,
    row: { marginHorizontal: theme.spacing(1), marginVertical: theme.spacing(0.5) },
  };
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center' },
  /**
   * Grown and not `flex: 1`: a menu is as wide as its widest row, and a basis of
   * 0 would count the words as nothing.
   */
  words: { flexGrow: 1, flexShrink: 1, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' },
  /** The auto margin keeps it at the row's end on a line of its own too. */
  shortcut: { maxWidth: '100%', marginLeft: 'auto', fontSize: 12 },
});

const INK = ['primary', 'secondary', 'success', 'warning', 'info', 'danger', 'neutral'] as const;

export function inkOf(theme: UiTheme, color: DropdownMenuItem['color']): string {
  return color !== undefined && INK.includes(color) ? theme.palette[color].main : theme.palette.text.primary;
}

interface MenuEntryProps {
  item: DropdownMenuItem;
  size: MenuRowSize;
  showIconSpace?: boolean;
  theme: UiTheme;
  look: MenuLook;
  /** The colour of an enabled row's label and icon. */
  ink: string;
  onPick: () => void;
  itemRef?: ((node: View | null) => void) | undefined;
  onLayout?: ((event: LayoutChangeEvent) => void) | undefined;
}

/** A row that is pressed, as opposed to a divider, a header or a custom node. */
export function isLeaf(item: Pick<DropdownMenuItem, 'type' | 'component'>): boolean {
  return item.type !== 'divider' && item.type !== 'header' && !item.component;
}

/** "Selected" for the one item that is: a browser says it from `aria-current`, a device from its state. */
const announcesSelected = ({ selected }: DropdownMenuItem): object =>
  selected ? { accessibilityState: { selected: true }, ...webAria({ 'aria-current': 'true' }) } : {};

/** What a row is heard as: its own name for a screen reader, else its label. */
const nameOf = ({ accessibilityLabel, label }: DropdownMenuItem): string | undefined => accessibilityLabel ?? label;

/** What is behind a row: the press while it lasts, then the wash of the selected one. */
function rowWash({ item, theme, look }: Pick<MenuEntryProps, 'item' | 'theme' | 'look'>, pressed: boolean): string | undefined {
  if (pressed && !item.disabled) return look.pressed;
  return item.selected ? alpha(tintOf(theme.palette.primary), selectedWashAlpha(theme)) : undefined;
}

/** One row. Its shortcut takes a line of its own where the label leaves it no room. */
function ItemRow({
  item,
  size,
  showIconSpace,
  theme,
  look,
  ink,
  onPick,
  itemRef,
  onLayout,
}: MenuEntryProps): React.JSX.Element {
  const label: TextStyle = {
    flexGrow: 1,
    flexShrink: 1,
    maxWidth: '100%',
    color: item.disabled ? look.disabled : ink,
    fontSize: MENU_ITEM_FONT_SIZE[size],
  };
  const hasChildren = (item.children?.length ?? 0) > 0;
  return (
    <Pressable
      ref={itemRef}
      onLayout={onLayout}
      role="menuitem"
      // A checkable item is the web's `menuitemcheckbox`, which React Native's `Role` lacks;
      // a device reads its state from `aria-checked` (`accessibilityState.checked`).
      {...(item.checked === undefined ? {} : webRole('menuitemcheckbox'))}
      {...announcesSelected(item)}
      aria-label={nameOf(item)}
      aria-checked={item.checked}
      aria-disabled={item.disabled ? true : undefined}
      disabled={item.disabled}
      testID={item.dataTestId}
      onPress={onPick}
      style={({ pressed }) => [
        styles.row,
        {
          minHeight: MENU_ITEM_MIN_HEIGHT[size],
          paddingVertical: MENU_ITEM_PADDING_Y[size],
          paddingHorizontal: theme.spacing(2),
          paddingLeft: showIconSpace && !item.icon ? theme.spacing(5) : theme.spacing(2),
          ...look.row,
          borderRadius: theme.spacing(0.5),
          backgroundColor: rowWash({ item, theme, look }, pressed),
        },
      ]}
    >
      {item.icon ? (
        <View style={{ marginRight: theme.spacing(1.5) }}>{renderTextChildren(item.icon, { color: ink })}</View>
      ) : null}
      <View style={[styles.words, { columnGap: theme.spacing(2) }]}>
        <Text style={label}>{item.label}</Text>
        {item.shortcut ? <Text style={[styles.shortcut, { color: look.secondary }]}>{item.shortcut}</Text> : null}
      </View>
      {hasChildren && item.showChevron !== false ? (
        <Text style={{ color: look.secondary, marginLeft: theme.spacing(1) }}>{'›'}</Text>
      ) : null}
    </Pressable>
  );
}

export function MenuEntry(props: MenuEntryProps): React.JSX.Element {
  const { item, theme, look } = props;
  if (item.type === 'divider') {
    return <View role="separator" style={{ height: 1, marginVertical: theme.spacing(0.5), backgroundColor: look.divider }} />;
  }
  if (item.type === 'header') {
    return (
      <Text
        role="heading"
        style={{
          paddingHorizontal: theme.spacing(2),
          paddingVertical: theme.spacing(1),
          fontSize: 12,
          fontWeight: '600',
          textTransform: 'uppercase',
          color: look.secondary,
          ...look.header,
        }}
      >
        {item.label}
      </Text>
    );
  }
  if (item.component) {
    return (
      <View style={{ paddingHorizontal: theme.spacing(2), paddingVertical: theme.spacing(1) }}>
        {renderTextChildren(item.component, { color: look.text })}
      </View>
    );
  }
  return <ItemRow {...props} />;
}

export function menuPaperStyle(theme: UiTheme, bordered: boolean): ViewStyle {
  return {
    backgroundColor: theme.palette.background.paper,
    borderRadius: theme.spacing(1),
    borderWidth: bordered ? 1 : 0,
    borderColor: theme.palette.divider,
    overflow: 'hidden',
    zIndex: theme.zIndex.modal,
    boxShadow: [{ offsetX: 0, offsetY: 4, blurRadius: 16, spreadDistance: 0, color: 'rgba(0,0,0,0.2)' }],
  };
}
