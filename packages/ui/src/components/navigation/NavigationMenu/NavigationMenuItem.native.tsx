import * as React from 'react';
import { useWindowDimensions, View, type ViewStyle } from 'react-native';

import { flyoutKeys } from './NavigationMenu.keys.native';
import { dividerStyle, type RowLook } from './NavigationMenu.look.native';
import type { NavigationMenuItem as Item } from './NavigationMenu.types.native';
import { NavigationMenuRow } from './NavigationMenuRow.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import type { UiTheme } from '../../../tokens/theme';
import { useAnchorRect } from '../../../platform/use-anchored-panel.native';
import { POPOVER_EDGE_GAP } from '../../data-display/Popover/Popover.metrics';
import { Popover } from '../../data-display/Popover/Popover.native';

const NO_ITEMS: readonly Item[] = [];
const BELOW = { vertical: 'bottom', horizontal: 'left' } as const;
const BESIDE = { vertical: 'top', horizontal: 'right' } as const;
const ABOVE = { vertical: 'top', horizontal: 'left' } as const;
const FLYOUT_MIN_WIDTH = 200;

interface NestedProps {
  look: RowLook;
  level: number;
  /** Runs after a press on an item with no children, at any depth. */
  onLeafPress?: () => void;
}

interface ItemListProps extends NestedProps {
  items: readonly Item[];
}

function ItemList({ items, ...nested }: ItemListProps): React.JSX.Element {
  return (
    <View role="list">
      {items.map((item) => (
        <NavigationMenuItem key={item.id} item={item} {...nested} />
      ))}
    </View>
  );
}

interface FlyoutProps {
  item: Item;
  look: RowLook;
  anchor: View | null;
  onClose: () => void;
}

/**
 * The widest a flyout beside its row may be: the room right of the row, so a
 * long label wraps there instead of the window pushing the flyout over the
 * rail. `undefined` under a bar's row, which the window may push sideways.
 */
function useRoomBeside(beside: boolean, anchor: View | null): number | undefined {
  const { width } = useWindowDimensions();
  const rect = useAnchorRect(beside, anchor);
  return beside && rect !== null ? Math.max(0, width - (rect.x + rect.width) - POPOVER_EDGE_GAP) : undefined;
}

/** A submenu over the page: under its row in a bar, beside it on a collapsed rail. */
function Flyout({ item, look, anchor, onClose }: FlyoutProps): React.JSX.Element {
  const theme = useUiTheme();
  const bar = look.variant === 'horizontal';
  const room = useRoomBeside(!bar, anchor);
  return (
    <Popover
      open
      onClose={onClose}
      anchorEl={anchor}
      anchorOrigin={bar ? BELOW : BESIDE}
      transformOrigin={ABOVE}
      paperStyle={{
        borderRadius: theme.spacing(2),
        ...(bar ? { marginTop: theme.spacing(0.5) } : {}),
        ...(room === undefined ? {} : { maxWidth: room }),
      }}
      aria-label={item.label}
      dataTestId={`navigation-menu-flyout-${item.id}`}
    >
      <View {...flyoutKeys()} style={{ minWidth: Math.min(FLYOUT_MIN_WIDTH, room ?? FLYOUT_MIN_WIDTH), padding: theme.spacing(1) }}>
        <ItemList
          items={item.children ?? NO_ITEMS}
          look={{ ...look, variant: 'vertical', collapsed: false }}
          level={0}
          onLeafPress={onClose}
        />
      </View>
    </Popover>
  );
}

interface SubmenuProps extends NestedProps {
  item: Item;
  anchor: View | null;
  onClose: () => void;
}

/** An open submenu: a flyout from a bar or beside a collapsed rail, in place from a column. */
function Submenu({ item, look, level, anchor, onClose, onLeafPress }: SubmenuProps): React.JSX.Element {
  if (opensOver(look)) return <Flyout item={item} look={look} anchor={anchor} onClose={onClose} />;
  return <ItemList items={item.children ?? NO_ITEMS} look={look} level={level + 1} onLeafPress={onLeafPress} />;
}

/** A bar's submenu, and a collapsed rail's, open over the page; a column's opens in place. */
const opensOver = (look: RowLook): boolean => look.variant === 'horizontal' || look.collapsed;

/** Where a submenu is open: its state is kept per place, so a rail that collapses opens nothing by itself. */
type OpenAt = 'over' | 'place' | null;

/** The item's box and the box of its row. */
function itemStyles(theme: UiTheme, bar: boolean, level: number, maxWidth?: number): Record<'item' | 'row', ViewStyle> {
  if (!bar) return { item: {}, row: { paddingStart: theme.spacing(2 * level) } };
  return {
    item: { flexDirection: 'row', alignItems: 'center', flexShrink: 0, maxWidth },
    row: { flexShrink: 1, minWidth: 0 },
  };
}

export interface NavigationMenuItemProps extends NestedProps {
  item: Item;
  /** Draws the rule that parts it from the item before it. */
  divided?: boolean;
  /** The most it may take of a bar, which scrolls sideways. */
  maxWidth?: number;
}

/** Where an item's submenu is open, and the presses that move it. */
function useOpenAt(parent: boolean, over: boolean): { open: boolean; toggle: () => void; close: () => void } {
  const [openAt, setOpenAt] = React.useState<OpenAt>(null);
  const here: OpenAt = over ? 'over' : 'place';
  const open = openAt === here;
  // A submenu that lost its items and gets new ones later starts closed.
  if (openAt !== null && !parent) setOpenAt(null);
  // A flyout closes when the rail expands, so collapsing it again opens nothing by itself.
  if (openAt === 'over' && !over) setOpenAt(null);
  return { open, toggle: () => setOpenAt(open ? null : here), close: () => setOpenAt(null) };
}

/** One item with its submenu: in place under it, or in a flyout over the page for a bar's and a collapsed rail's. */
export function NavigationMenuItem({
  item,
  look,
  level,
  onLeafPress,
  divided,
  maxWidth,
}: NavigationMenuItemProps): React.JSX.Element {
  const theme = useUiTheme();
  const [anchor, setAnchor] = React.useState<View | null>(null);
  const parent = Boolean(item.children?.length);
  const bar = look.variant === 'horizontal';
  const over = opensOver(look);
  const { open, toggle, close } = useOpenAt(parent, over);
  const styles = itemStyles(theme, bar, level, maxWidth);

  return (
    <View role="listitem" style={styles.item}>
      {divided ? <View aria-hidden style={dividerStyle(theme, look.variant)} /> : null}
      <View style={styles.row}>
        <NavigationMenuRow
          item={item}
          look={look}
          rowRef={over ? setAnchor : undefined}
          submenu={parent ? { open, flyout: over } : undefined}
          onPress={parent ? toggle : onLeafPress}
        />
      </View>
      {open ? (
        <Submenu
          item={item}
          look={look}
          level={level}
          anchor={anchor}
          onClose={close}
          onLeafPress={onLeafPress}
        />
      ) : null}
    </View>
  );
}
