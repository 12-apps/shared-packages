import type * as React from 'react';
import { useCallback, useRef, useState } from 'react';

import { useAbandonWhen, useDragWindow, useTrailingClick } from './drag-session';
import { cellUnder } from './schedule-grid-dom';
import { copyDrag, createDrag, dragOver, finishDrag, moveDrag, type DragHandlers, type GridDrag } from './schedule-grid-drag';

/** A drag that is not a mouse's: whoever follows the finger says where it is. The web never drags by touch. */
export interface HeldDrag {
  begin: (drag: GridDrag) => void;
  over: (under: { rowId: string; day: number }) => void;
  /** It is still held, and never left its cell. */
  isInPlace: () => boolean;
  /** Returns the drag when it never left its cell: nothing is reported of it, and it may be a press. */
  drop: () => GridDrag | null;
  abort: () => void;
}

export interface GridDragApi {
  drag: GridDrag | null;
  /** Pointer down on an empty cell. */
  startCreate: (event: React.PointerEvent, rowId: string, day: number) => void;
  /** Pointer down on a block's edge grip. */
  startCopy: (event: React.PointerEvent, blockId: string, rowId: string, day: number, preview: string) => void;
  /** Pointer down on a block's middle. */
  startMove: (event: React.PointerEvent, blockId: string, rowId: string, day: number) => void;
  /** True once, for the click a finished drag leaves behind — the caller ignores that click. */
  takeClick: () => boolean;
  held: HeldDrag;
}

/** A drag starts only for the primary button of a mouse or a pen: touch scrolls, and taps are clicks. */
function startsDrag(event: React.PointerEvent): boolean {
  return event.pointerType !== 'touch' && (event.button ?? 0) === 0;
}

/**
 * Click-and-drag on the week grid (FUT-3825): create across empty cells of one
 * row, copy a block along its row by an edge grip, move a block by its middle.
 *
 * Window listeners while a drag runs, so the pointer may leave the grid and
 * come back, and a release anywhere commits; the cell under the pointer comes
 * from the event's own target (a mouse is never captured, so it is the
 * element under the pointer). Escape, the window losing focus, or a move with
 * no button down abandons the drag: nothing is reported. So does a block, a
 * row or a group a live host took away: it stays abandoned if it returns.
 */
export function useGridDrag(rootRef: React.RefObject<unknown>, handlers: DragHandlers): GridDragApi {
  const [drag, setDrag] = useState<GridDrag | null>(null);
  const live = useRef<GridDrag | null>(null);
  // The window is listened to for a mouse or a pen only: a device has no window.
  const [byPointer, setByPointer] = useState(false);
  const latest = useRef(handlers);
  latest.current = handlers;
  const click = useTrailingClick();

  const set = useCallback((next: GridDrag | null) => {
    live.current = next;
    setDrag(next);
  }, []);

  const over = (under: { rowId: string; day: number }): void => {
    if (live.current) set(dragOver(live.current, under));
  };
  const drop = (): boolean => {
    const current = live.current;
    set(null);
    if (!current) return false;
    // Not allowed any more, it reports to nobody; the click it leaves is still not a click.
    const { cell, can, stands } = latest.current;
    return finishDrag(current, can[current.mode] && stands(current) ? latest.current : { cell, can, stands });
  };

  useDragWindow(byPointer && drag !== null, {
    move: (event) => {
      const under = cellUnder(event.target, rootRef.current);
      if (under) over(under);
    },
    up: () => {
      if (drop()) click.arm(true);
    },
    // Abandoned: nothing reported, the ghost and the highlight gone. With the
    // button still down, the click its release leaves is not a click either.
    abort: (reason) => {
      set(null);
      if (reason === 'escape' || reason === 'blur') click.arm(false);
    },
  });

  const isGone = drag !== null && !handlers.stands(drag);
  useAbandonWhen(isGone, () => {
    set(null);
    if (byPointer) click.arm(false);
  });

  const begin = (event: React.PointerEvent, next: GridDrag): void => {
    if (!startsDrag(event)) return;
    click.reset();
    setByPointer(true);
    set(next);
  };
  const startCreate = (event: React.PointerEvent, rowId: string, day: number): void =>
    begin(event, createDrag(rowId, day));
  const startCopy = (event: React.PointerEvent, blockId: string, rowId: string, day: number, preview: string): void => {
    event.stopPropagation();
    begin(event, copyDrag(blockId, rowId, day, preview));
  };
  const startMove = (event: React.PointerEvent, blockId: string, rowId: string, day: number): void =>
    begin(event, moveDrag(blockId, rowId, day));

  const held: HeldDrag = {
    begin: (next) => {
      setByPointer(false);
      set(next);
    },
    over,
    isInPlace: () => live.current?.moved === false,
    drop: () => {
      const pressed = live.current;
      return drop() ? null : pressed;
    },
    abort: () => set(null),
  };

  const allowed = drag && !isGone && handlers.can[drag.mode] ? drag : null;
  return { drag: allowed, startCreate, startCopy, startMove, takeClick: click.take, held };
}
