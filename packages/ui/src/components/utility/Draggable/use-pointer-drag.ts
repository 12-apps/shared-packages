import * as React from 'react';

import type { DraggableDrop, DraggableSize } from './Draggable.base';
import { boxOf, DRAGGABLE_SLOP, dropAt, sizeOf, type PressedBox } from './Draggable.metrics';

interface Press {
  pointerId: number;
  x: number;
  y: number;
  box: PressedBox;
  moved: boolean;
  /** How far the last move had taken it: a quick flick ends before that move is rendered. */
  travel: { dx: number; dy: number };
  /** Stops listening to the finger. */
  letGo: () => void;
}

type PointerHandler = (event: React.PointerEvent<HTMLElement>) => void;

interface PointerDrag {
  /** Where the drag has the box now; `null` at rest. */
  drop: DraggableDrop | null;
  handlers: {
    onPointerDownCapture: PointerHandler;
    onPointerDown: PointerHandler;
    onPointerMove: PointerHandler;
    onPointerUp: PointerHandler;
    onPointerCancel: PointerHandler;
    onClickCapture: React.MouseEventHandler<HTMLElement>;
    onDragStart: React.DragEventHandler<HTMLElement>;
  };
}

/** The viewport a drag moves in: the dynamic one, which a phone browser's own bars make shorter. */
const viewport = (): DraggableSize => sizeOf(window.innerWidth, window.innerHeight);

/** Every later event of this pointer comes to `target`, wherever the pointer is. */
function capture(target: EventTarget, pointerId: number): void {
  try {
    (target as Element).setPointerCapture(pointerId);
  } catch {
    // No such pointer, or an engine without capture: the drag still follows it over the box.
  }
}

/**
 * Keeps a dragging finger's moves from the browser. Chromium reads a quick one
 * as a fling, whatever `touch-action` says, and then drops the next tap
 * anywhere on the page. React's own `onTouchMove` is passive and cannot.
 *
 * It listens on the element that was PRESSED: every move of a finger goes to
 * the element it landed on, even one that has left the page by then, which
 * neither the box nor the window would hear. A finger beside the box is never
 * listened to. A press still short of a drag and a second finger are left to
 * the browser: a tap and a pinch are its own.
 */
function holdTouch(target: EventTarget, press: Pick<Press, 'moved'>): () => void {
  const keep = (event: Event): void => {
    if (press.moved && (event as TouchEvent).touches.length === 1) event.preventDefault();
  };
  target.addEventListener('touchmove', keep, { passive: false });
  return () => target.removeEventListener('touchmove', keep);
}

/** Let go somewhere that told us nothing: a mouse that moves here with no button down is not pressing. */
const wasLetGo = (event: React.PointerEvent): boolean => event.pointerType === 'mouse' && event.buttons === 0;

/** Past the slop yet? On the first move that is, the box itself takes the pointer. */
function isDrag(event: React.PointerEvent<HTMLElement>, press: Press): boolean {
  const dx = event.clientX - press.x;
  const dy = event.clientY - press.y;
  press.travel = { dx, dy };
  if (press.moved) return true;
  if (Math.hypot(dx, dy) < DRAGGABLE_SLOP) return false;
  press.moved = true;
  capture(event.currentTarget, event.pointerId);
  return true;
}

/** How long after its release a drag's own click may be dated. */
const DRAG_CLICK_MS = 300;

/**
 * The click a drag ends with, heard by nothing inside the box. Most finger
 * drags send none, so what is not that click must always get through:
 *
 * - the next press, heard on its way down, before a child can keep it;
 * - a key's or a script's click, which counts no presses (`detail` 0);
 * - any click of a later moment, with no press the box heard: a screen
 *   reader's, or a label's outside.
 *
 * The moment is the browser's own stamp of the input, not when it was heard.
 * Chromium stamps the click of a short finger drag as the release itself, and
 * a busy page may hear it long after: a timer would lose that race.
 */
function useDragClick() {
  const releasedAt = React.useRef<number | null>(null);
  return React.useMemo(
    () => ({
      disarm: (): void => {
        releasedAt.current = null;
      },
      arm: (release: React.PointerEvent): void => {
        releasedAt.current = release.timeStamp;
      },
      onClickCapture: (event: React.MouseEvent<HTMLElement>): void => {
        const released = releasedAt.current;
        if (released === null || event.detail === 0) return;
        releasedAt.current = null;
        if (event.timeStamp - released > DRAG_CLICK_MS) return;
        event.stopPropagation();
        event.preventDefault();
      },
    }),
    [],
  );
}

/**
 * One pointer's drag of the element the handlers are on.
 *
 * The press captures the pointer on the element that was PRESSED, not on the
 * box. A quick flick leaves a small box before one move over it was seen, and
 * without a capture its moves go to the page. Captured on the pressed element
 * they still bubble here, and the click of a press that stays a tap is still
 * that element's own. Past the slop the box takes the capture over, so the
 * pressed element may even leave the page.
 */
export function usePointerDrag(
  onDrop: ((drop: DraggableDrop) => void) | undefined,
  margin: number,
): PointerDrag {
  const press = React.useRef<Press | null>(null);
  const [drop, setDrop] = React.useState<DraggableDrop | null>(null);
  const click = useDragClick();

  const release = React.useCallback((): void => {
    press.current?.letGo();
    press.current = null;
  }, []);
  const reset = React.useCallback((): void => {
    release();
    setDrop(null);
  }, [release]);
  React.useEffect(() => release, [release]);
  // No longer draggable under a pointer that is still down: back to rest.
  const enabled = onDrop !== undefined;
  React.useLayoutEffect(() => {
    if (!enabled) reset();
  }, [enabled, reset]);

  const heldBy = (event: React.PointerEvent): Press | null =>
    press.current?.pointerId === event.pointerId ? press.current : null;

  return {
    drop,
    handlers: {
      onPointerDownCapture: click.disarm,
      onPointerDown: (event) => {
        if (event.isPrimary === false || event.button !== 0) return;
        release();
        const held: Press = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          box: boxOf(event.currentTarget.getBoundingClientRect()),
          moved: false,
          travel: { dx: 0, dy: 0 },
          letGo: () => undefined,
        };
        held.letGo = holdTouch(event.target, held);
        press.current = held;
        capture(event.target, event.pointerId);
      },
      onPointerMove: (event) => {
        const held = heldBy(event);
        if (!held) return;
        if (wasLetGo(event)) reset();
        else if (isDrag(event, held)) setDrop(dropAt(held.box, held.travel, margin, viewport()));
      },
      onPointerUp: (event) => {
        const held = heldBy(event);
        if (!held) return;
        reset();
        if (!held.moved) return;
        click.arm(event);
        onDrop?.(dropAt(held.box, held.travel, margin, viewport()));
      },
      onPointerCancel: (event) => {
        if (heldBy(event)) reset();
      },
      onClickCapture: click.onClickCapture,
      // A link or an image inside is the browser's own to drag, which would cancel the pointer.
      onDragStart: (event) => {
        if (press.current) event.preventDefault();
      },
    },
  };
}
