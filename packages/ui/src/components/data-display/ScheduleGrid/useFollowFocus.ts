import type * as React from 'react';
import { useEffect, useRef } from 'react';

import { focusables, plusOf } from './schedule-grid-dom';
import type { WebKeyEvent } from '../../../platform/web-keys';

/**
 * After a keyboard move the host re-renders the block in its new cell (a new
 * element): focus follows it there. After a create on an empty day's "+" (Enter,
 * Space or a click) the "+" gives way to the host's new block: focus moves to
 * it, so the arrows go on from there — after a click without scrolling. A host
 * that refused keeps focus where it was; the next key or pointer press forgets
 * the wait.
 */
type FollowTarget = { kind: 'move'; id: string; day: number } | { kind: 'create'; row: string; day: number; pointer: boolean };

/** A block of the grid, and where it is. */
interface Placed {
  id: string | undefined;
  row: string | undefined;
  day: number;
}

function isAwaited(follow: FollowTarget, { id, row, day }: Placed): boolean {
  if (day !== follow.day || id === undefined) return false;
  return follow.kind === 'move' ? id === follow.id : row === follow.row;
}

export function useFollowFocus(rootRef: React.RefObject<unknown>) {
  const pending = useRef<FollowTarget | null>(null);
  useEffect(() => {
    const follow = pending.current;
    if (!follow || !rootRef.current) return;
    const block = focusables(rootRef.current).find(({ dataset }) =>
      isAwaited(follow, { id: dataset.sgBlock, row: dataset.sgRow, day: Number(dataset.sgDay) }),
    );
    if (!block) return;
    // After a click the cell stays where the pointer left it: no scroll at all (FUT-3825 R1).
    block.focus(follow.kind === 'create' && follow.pointer ? { preventScroll: true } : undefined);
    pending.current = null;
  });
  return {
    follow: (id: string, day: number): void => {
      pending.current = { kind: 'move', id, day };
    },
    /** A key that presses an empty day's "+" (its click creates there). */
    followCreate: (event: WebKeyEvent): void => {
      const plus = plusOf(event.target);
      if ((event.key !== 'Enter' && event.key !== ' ') || !plus) return;
      pending.current = { kind: 'create', ...plus, pointer: false };
    },
    /** A pointer click on an empty day's "+" (a key's click, `detail` 0, is the key's). */
    followClickCreate: (event: { target: unknown; detail: number }): void => {
      const plus = plusOf(event.target);
      if (event.detail === 0 || !plus) return;
      pending.current = { kind: 'create', ...plus, pointer: true };
    },
    /** A finger's press on an empty day's "+" that the browser made no click of. */
    followTapCreate: (row: string, day: number): void => {
      pending.current = { kind: 'create', row, day, pointer: true };
    },
    forget: (): void => {
      pending.current = null;
    },
  };
}
