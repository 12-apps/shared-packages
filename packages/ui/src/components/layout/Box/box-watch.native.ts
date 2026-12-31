import * as React from 'react';
import { Platform, StyleSheet, type View, type ViewProps, type ViewStyle } from 'react-native';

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

type Direction = NonNullable<ViewStyle['flexDirection']>;
/** The side of a view that faces what comes after it. */
const TOWARDS = { column: 'marginBottom', 'column-reverse': 'marginTop', row: 'marginEnd', 'row-reverse': 'marginStart' } as const;

/** Takes back the gap between a view and what comes after it. */
export const closeUp = (direction: Direction, gap: number): ViewStyle => ({ [TOWARDS[direction]]: -gap });

/** How the box places what it holds. */
export interface Flow {
  direction: Direction;
  gap: number;
  grid: boolean;
  /** Whether a view with no size takes no room there: not where the free space is dealt out between the views, nor in a grid. */
  free: boolean;
}

export const flowOf = (layout: ViewStyle, direction: Direction = 'column', grid = false): Flow => {
  const { gap = 0, rowGap = gap, columnGap = gap, justifyContent = '' } = layout as { gap?: number; rowGap?: number; columnGap?: number; justifyContent?: string };
  return { direction, gap: direction.startsWith('row') ? columnGap : rowGap, grid, free: !grid && !justifyContent.startsWith('space') };
};

const onDevice = (): boolean => Platform.OS !== 'web';

/**
 * One answer to the many layout events of a frame: a child that comes or goes
 * moves every rule after it, and each says so. The first event looks at once,
 * at the tree as it is by then; whatever else is heard before the next frame is
 * one more look, on that frame.
 */
export function useOncePerFrame(look: Look): Look {
  const wait = React.useRef({ frame: 0, heard: false }).current;
  React.useLayoutEffect(
    () => () => {
      cancelAnimationFrame(wait.frame);
      Object.assign(wait, { frame: 0, heard: false });
    },
    [],
  );
  return () => {
    if (wait.frame !== 0) {
      wait.heard = true;
      return;
    }
    look();
    wait.frame = requestAnimationFrame(() => {
      const { heard } = wait;
      Object.assign(wait, { frame: 0, heard: false });
      if (heard) look();
    });
  };
}

/** A view the box adds that tells it, on a device, when it was moved or resized: a child came or went. */
export const looking = (look: Look): Pick<ViewProps, 'onLayout'> => (onDevice() ? { onLayout: look } : {});

/**
 * A view of the box's own that draws nothing. A device still lays it out, with
 * no size and no gap, so that it is moved when a child before it comes or goes.
 */
export const still = ({ direction, gap, free }: Flow): ViewStyle => (onDevice() && free ? { width: 0, height: 0, ...closeUp(direction, gap) } : HIDDEN);

/** The mark after the children. Where it cannot stand among them, on a device it spans the box and is resized with it. */
export const watching = (look: Look, flow: Flow): Pick<ViewProps, 'onLayout' | 'style'> => ({
  ...looking(look),
  style: onDevice() && !flow.free ? [StyleSheet.absoluteFill, styles.untouched] : still(flow),
});

/**
 * The whole look of an emptied box on a device. `display: none` lays nothing
 * out, so no child that starts to draw could be heard; out of the flow and
 * unseen, the box takes no room and no gap, and grows with its first child.
 */
export const lookout = (): typeof styles.lookout | undefined => (onDevice() ? styles.lookout : undefined);
