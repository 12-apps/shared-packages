import * as React from 'react';
import type { View } from 'react-native';

import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { isLeaf } from './MenuPaper.native';
import { moveKeyboardFocus } from '../../../platform/focus.native';
import { COLUMN_KEYS, rovingTarget } from '../../../platform/roving-focus';
import { webKeyDown } from '../../../platform/web-keys';

type ItemRef = (node: View | null) => void;

interface MenuKeys {
  /** The ref of the item `id`; the first one also takes the focus as it mounts. */
  itemRef: (id: string) => ItemRef;
  /** `{ onKeyDown }` for the `role="menu"` panel. */
  panelKeys: object;
}

/**
 * The menu's keyboard where there is one (react-native-web): ArrowDown and
 * ArrowUp move the focus to the next and previous item that can be pressed,
 * round the ends, and Home and End to the first and last, as MUI's `MenuList`
 * does; a disabled row, a divider, a header and a custom node are passed over.
 * A device sends no key events: its own focus navigation walks the items there.
 */
export function useMenuKeys(level: DropdownMenuItem[], firstId: string | undefined, focusFirst: ItemRef): MenuKeys {
  const nodes = React.useRef(new Map<string, View>());
  // One callback per item for the menu's life: a new one at each render would detach and attach the row again.
  const refs = React.useRef(new Map<string, ItemRef>());

  const itemRef = (id: string): ItemRef => {
    const key = id === firstId ? `${id}\u0000first` : id;
    let ref = refs.current.get(key);
    if (ref === undefined) {
      ref = (node: View | null): void => {
        if (node) nodes.current.set(id, node);
        else nodes.current.delete(id);
        if (key !== id) focusFirst(node);
      };
      refs.current.set(key, ref);
    }
    return ref;
  };

  const panelKeys = webKeyDown((event) => {
    const on = level.flatMap((item, index) => (isLeaf(item) && !item.disabled ? [index] : []));
    const from = level.findIndex((item) => nodes.current.get(item.id) === event.target);
    // A key typed in a custom node (a search field in the menu) is that node's: Home and End move its caret.
    if (from === -1) return;
    // MUI's MenuList leaves a key held with Ctrl, Alt or Meta to the browser and the app's shortcuts.
    if (event.ctrlKey === true || event.altKey === true || event.metaKey === true) return;
    const target = rovingTarget(on, from, event.key, COLUMN_KEYS);
    if (target === undefined) return;
    event.preventDefault();
    moveKeyboardFocus(nodes.current.get(level[target]!.id));
  });

  return { itemRef, panelKeys };
}
