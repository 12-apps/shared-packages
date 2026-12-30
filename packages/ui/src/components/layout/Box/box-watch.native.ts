import * as React from 'react';
import { Platform, StyleSheet, type View, type ViewProps } from 'react-native';

import { HIDDEN } from './box-states.native';

/** WHEN A BOX LOOKS AGAIN AT WHAT IT HOLDS (native): a child that starts or stops drawing by its own state renders no box above it. */

/** The part of the element tree both platforms can be asked for. A React Native without it answers nothing. */
export interface Drawn {
  childElementCount?: number;
  parentElement?: Drawn | null;
  previousElementSibling?: Drawn | null;
  nextElementSibling?: Drawn | null;
}

export const asDrawn = (view: View | null | undefined): Drawn => (view ?? {}) as unknown as Drawn;

type Look = () => void;

interface Observer {
  observe: (holder: Drawn, what: { childList: true; subtree: boolean }) => void;
  disconnect: () => void;
}

/** Who looks at the children of a view, so that a box emptied in it can say so. */
const LOOKS = new WeakMap<Drawn, Set<Look>>();

/** Asks whoever watches `holder` to look again: a box straight inside it was emptied or filled. */
export const tell = (holder: Drawn | null | undefined): void => {
  if (holder) LOOKS.get(holder)?.forEach((look) => look());
};

/**
 * Looks after every render, before the screen is painted, and whenever a child
 * of `find()` comes or goes in between. A browser says so itself, before it
 * paints; a device has no such observer in React Native 0.83 and is asked by
 * layout instead ({@link watching}).
 */
export function useWatch(find: () => Drawn | null | undefined, look: Look, inCells: boolean): void {
  React.useLayoutEffect(() => {
    look();
    const holder = find();
    if (!holder) return undefined;
    const looks = LOOKS.get(holder) ?? new Set<Look>();
    LOOKS.set(holder, looks.add(look));
    const { MutationObserver: Watcher } = globalThis as unknown as { MutationObserver?: new (changed: Look) => Observer };
    const observer = Watcher && new Watcher(look);
    observer?.observe(holder, { childList: true, subtree: inCells });
    return () => {
      looks.delete(look);
      observer?.disconnect();
    };
  });
}

const styles = StyleSheet.create({
  untouched: { pointerEvents: 'none' },
  lookout: { position: 'absolute', top: 0, left: 0, right: 0, opacity: 0, pointerEvents: 'none' },
});

const onDevice = (): boolean => Platform.OS !== 'web';

/** A view the box adds that tells it, on a device, when it was moved or resized: a child came or went. */
export const looking = (look: Look): Pick<ViewProps, 'onLayout'> => (onDevice() ? { onLayout: look } : {});

/** The mark after the children. On a device it spans them, out of the flow, so it is resized with them. */
export const watching = (look: Look): Pick<ViewProps, 'onLayout' | 'style'> => ({ ...looking(look), style: onDevice() ? [StyleSheet.absoluteFill, styles.untouched] : HIDDEN });

/**
 * The whole look of an emptied box on a device. `display: none` lays nothing
 * out, so no child that starts to draw could be heard; out of the flow and
 * unseen, the box takes no room and no gap, and grows with its first child.
 */
export const lookout = (): typeof styles.lookout | undefined => (onDevice() ? styles.lookout : undefined);
