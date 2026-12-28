import * as React from 'react';
import { Platform, type GestureResponderEvent, type View } from 'react-native';

import { useFollowFocus } from './useFollowFocus';
import { focusOn } from '../../../platform/focus.native';
import type { WebKeyEvent } from '../../../platform/web-keys';

const IS_WEB = Platform.OS === 'web';

/** The block the focus waits for: the one just moved, by its id, or the one a "+" just asked for, by its row. */
type Awaited = { day: number } & ({ id: string } | { rowId: string });

export interface GridFocus {
  /** A block is on its way to `day`. */
  follow: (blockId: string, day: number) => void;
  /** A "+" was pressed, or held and lifted (no event): the host's new block takes its place. */
  created: (event: GestureResponderEvent | null, rowId: string, day: number) => void;
  /** A key is about to press a "+". */
  key: (event: WebKeyEvent) => void;
  /** A block was just drawn in a cell: it takes the focus if it is the awaited one. */
  arrived: (block: View | null, place: { id: string; rowId: string; day: number }) => void;
  forget: () => void;
}

/**
 * The focus goes with a block that was moved, and to the block a "+" made. In
 * a browser it is the web's own rule (`useFollowFocus`), which finds the block
 * among the elements; a device has none to search, so the block says it is there.
 */
export function useGridFocus(root: React.RefObject<View | null>): GridFocus {
  const browser = useFollowFocus(root);
  const awaited = React.useRef<Awaited | null>(null);
  return {
    follow: (id, day) => {
      if (IS_WEB) browser.follow(id, day);
      else awaited.current = { id, day };
    },
    created: (event, rowId, day) => {
      // react-native-web presses on the browser's click, and hands that event over.
      if (IS_WEB && !event) browser.followTapCreate(rowId, day);
      else if (IS_WEB) browser.followClickCreate(event as unknown as Parameters<typeof browser.followClickCreate>[0]);
      else awaited.current = { rowId, day };
    },
    key: browser.followCreate,
    arrived: (block, place) => {
      const wait = awaited.current;
      if (!wait || wait.day !== place.day) return;
      if ('id' in wait ? wait.id !== place.id : wait.rowId !== place.rowId) return;
      awaited.current = null;
      focusOn(block);
    },
    forget: () => {
      awaited.current = null;
      browser.forget();
    },
  };
}
