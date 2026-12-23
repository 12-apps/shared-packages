import type * as React from 'react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { useDragWindow, useTrailingClick } from '../ScheduleGrid/drag-session';
import {
  beginDrag,
  dragTo,
  finishDrag,
  type DragScale,
  type LiveDrag,
  type RulerDrag,
  type RulerGrab,
  type RulerHandlers,
  type TrackBox,
} from './day-ruler-drag';
import type { DayRulerBlock } from './DayRuler.types';

export type { RulerDrag } from './day-ruler-drag';

/** A drag that is not a mouse's: whoever follows the finger says where it is. The web never drags by touch. */
export interface HeldRulerDrag {
  begin: (grab: RulerGrab, x: number, box: TrackBox) => void;
  over: (x: number) => void;
  drop: () => void;
  abort: () => void;
}

export interface RulerDragApi {
  drag: RulerDrag | null;
  /** Pointer down on a row's empty track. */
  startCreate: (event: React.PointerEvent<Element>, rowId: string) => void;
  /** Pointer down on a block's middle (`move`) or on one of its end handles. */
  startBlock: (event: React.PointerEvent<Element>, rowId: string, block: DayRulerBlock, mode: 'move' | 'start' | 'end') => void;
  /** True once, for the click a finished drag leaves behind. */
  takeClick: () => boolean;
  held: HeldRulerDrag;
}

/** A drag starts only for the primary button of a mouse or a pen: touch scrolls, and taps are clicks. */
function startsDrag(event: React.PointerEvent): boolean {
  return event.pointerType !== 'touch' && (event.button ?? 0) === 0;
}

/** What the drag asks of a DOM element, for the type program that has no DOM. */
interface TrackNode {
  closest?: (selector: string) => { getBoundingClientRect: () => TrackBox } | null;
}

/** Whether there is a window to listen to: a browser's. A device has none. */
const HAS_WINDOW = typeof (globalThis as { addEventListener?: unknown }).addEventListener === 'function';

/** What reports a drag of this mode. */
const reporterOf = ({ mode }: RulerDrag, handlers: RulerHandlers): unknown =>
  mode === 'create' ? handlers.onCreate : mode === 'move' ? handlers.onMove : handlers.onResize;

function useAbandonWhen(refused: boolean, abandon: () => void): void {
  const latest = useRef(abandon);
  latest.current = abandon;
  useEffect(() => {
    if (refused) latest.current();
  }, [refused]);
}

/** The box of the track an element is on — a block's or a handle's included. */
function trackBoxOf(target: unknown): TrackBox | null {
  const node = target as TrackNode | null;
  return node?.closest?.('[data-dr-track]')?.getBoundingClientRect() ?? null;
}

/**
 * Click-and-drag on the day ruler (FUT-3825): create on an empty track (a
 * click alone is `createHours`), slide a block by its middle, change its start
 * or end by its handles — every hour snapped to `snapMinutes` and kept on the
 * ruler. Window listeners while a drag runs (a release anywhere commits); the
 * hour comes from the pointer's x over the track's box as it was when the drag
 * started. Escape, the window losing focus, or a move with no button down
 * abandons the drag and puts the block back. So does a handler that is gone
 * while the drag runs (read-only, loading): it stays abandoned if it returns.
 */
export function useRulerDrag(scale: DragScale, handlers: RulerHandlers): RulerDragApi {
  const [drag, setDrag] = useState<RulerDrag | null>(null);
  const live = useRef<LiveDrag | null>(null);
  // The window's pointer is a mouse's or a pen's drag only; its Escape abandons a held one too.
  const [byPointer, setByPointer] = useState(false);
  const click = useTrailingClick();
  const latest = useRef({ scale, handlers });
  latest.current = { scale, handlers };

  const set = useCallback((value: LiveDrag | null) => {
    live.current = value;
    setDrag(value?.drag ?? null);
  }, []);

  const over = (x: number): void => {
    const current = live.current;
    if (!current) return;
    const updated = dragTo(current.drag, current.origin, x, latest.current.scale);
    if (updated !== current.drag) set({ drag: updated, origin: current.origin });
  };
  const drop = (): boolean => {
    const current = live.current;
    set(null);
    return current !== null && finishDrag(current.drag, current.origin, latest.current.scale, latest.current.handlers);
  };

  useDragWindow(HAS_WINDOW && drag !== null, {
    // `clientX` by hand: the native type program has no DOM.
    move: (event) => {
      if (byPointer) over((event as unknown as { clientX: number }).clientX);
    },
    up: () => {
      if (byPointer && drop()) click.arm(true);
    },
    // Abandoned: nothing reported, the block back at its own hours, the
    // preview gone. With the button still down, its release is not a click.
    abort: (reason) => {
      if (!byPointer && reason !== 'escape') return;
      set(null);
      if (byPointer && (reason === 'escape' || reason === 'blur')) click.arm(false);
    },
  });

  useAbandonWhen(drag !== null && !reporterOf(drag, handlers), () => {
    set(null);
    if (byPointer) click.arm(false);
  });

  const begin = (event: React.PointerEvent<Element>, grab: RulerGrab): void => {
    const box = trackBoxOf(event.currentTarget);
    if (!box) return;
    click.reset();
    setByPointer(true);
    set(beginDrag(grab, event.clientX, box, latest.current.scale));
  };

  const startCreate = (event: React.PointerEvent<Element>, rowId: string): void => {
    if (!startsDrag(event) || event.target !== event.currentTarget) return;
    event.preventDefault();
    begin(event, { mode: 'create', rowId });
  };
  const startBlock: RulerDragApi['startBlock'] = (event, rowId, block, mode) => {
    event.stopPropagation();
    if (!startsDrag(event)) return;
    begin(event, { mode, rowId, block });
  };

  const held: HeldRulerDrag = {
    begin: (grab, x, box) => {
      setByPointer(false);
      set(beginDrag(grab, x, box, latest.current.scale));
    },
    over,
    drop: () => void drop(),
    abort: () => set(null),
  };

  return { drag, startCreate, startBlock, takeClick: click.take, held };
}
