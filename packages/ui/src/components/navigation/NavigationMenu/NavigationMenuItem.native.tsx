import * as React from 'react';
import { View } from 'react-native';

import { dividerStyle, type RowLook } from './NavigationMenu.look.native';
import type { NavigationMenuItem as Item } from './NavigationMenu.types.native';
import { NavigationMenuRow } from './NavigationMenuRow.native';
import { useUiTheme } from '../../../provider/use-ui-theme.native';
import { Popover } from '../../data-display/Popover/Popover.native';

const NO_ITEMS: readonly Item[] = [];
const BELOW = { vertical: 'bottom', horizontal: 'left' } as const;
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

function Flyout({ item, look, anchor, onClose }: { item: Item; look: RowLook; anchor: View | null; onClose: () => void }): React.JSX.Element {
  const theme = useUiTheme();
  return (
    <Popover
      open
      onClose={onClose}
      anchorEl={anchor}
      anchorOrigin={BELOW}
      transformOrigin={ABOVE}
      paperStyle={{ borderRadius: theme.spacing(2), marginTop: theme.spacing(0.5) }}
      aria-label={item.label}
      dataTestId={`navigation-menu-flyout-${item.id}`}
    >
      <View style={{ minWidth: FLYOUT_MIN_WIDTH, padding: theme.spacing(1) }}>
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

export interface NavigationMenuItemProps extends NestedProps {
  item: Item;
  /** Draws the rule that parts it from the item before it. */
  divided?: boolean;
  /** The most it may take of a bar, which scrolls sideways. */
  maxWidth?: number;
}

/** One item with its submenu: in place under it, or in a flyout over the page for a bar's. */
export function NavigationMenuItem({
  item,
  look,
  level,
  onLeafPress,
  divided,
  maxWidth,
}: NavigationMenuItemProps): React.JSX.Element {
  const theme = useUiTheme();
  const [open, setOpen] = React.useState(false);
  const [anchor, setAnchor] = React.useState<View | null>(null);
  const children = item.children ?? NO_ITEMS;
  const parent = children.length > 0;
  const bar = look.variant === 'horizontal';
  // A submenu that lost its items and gets new ones later starts closed.
  if (open && !parent) setOpen(false);
  const close = (): void => setOpen(false);

  return (
    <View role="listitem" style={bar ? { flexDirection: 'row', alignItems: 'center', flexShrink: 0, maxWidth } : null}>
      {divided ? <View aria-hidden style={dividerStyle(theme, look.variant)} /> : null}
      <View style={bar ? { flexShrink: 1, minWidth: 0 } : { paddingStart: theme.spacing(2 * level) }}>
        <NavigationMenuRow
          item={item}
          look={look}
          rowRef={bar ? setAnchor : undefined}
          submenu={parent ? { open, flyout: bar } : undefined}
          onPress={parent ? () => setOpen(!open) : onLeafPress}
        />
      </View>
      {open && bar ? <Flyout item={item} look={look} anchor={anchor} onClose={close} /> : null}
      {open && !bar && !look.collapsed ? (
        <ItemList items={children} look={look} level={level + 1} onLeafPress={onLeafPress} />
      ) : null}
    </View>
  );
}
