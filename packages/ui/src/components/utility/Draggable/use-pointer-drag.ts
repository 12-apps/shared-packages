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
}

type PointerHandler = (event: React.PointerEvent<HTMLElement>) => void;

interface PointerDrag {
  /** Where the drag has the box now; `null` at rest. */
  drop: DraggableDrop | null;
  handlers: {
    onPointerDown: PointerHandler;
    onPointerMove: PointerHandler;
    onPointerUp: PointerHandler;
    onPointerCancel: PointerHandler;
    onClickCapture: React.MouseEventHandler<HTMLElement>;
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

/** The click a drag ends with, heard by nothing inside the box. */
function useDragClick() {
  const armed = React.useRef(false);
  return React.useMemo(
    () => ({
      disarm: (): void => {
        armed.current = false;
      },
      /**
       * A mouse's click comes in the same task as its release; a finger's drag
       * sends none, so the flag is gone before a key can press anything.
       */
      arm: (): void => {
        armed.current = true;
        setTimeout(() => {
          armed.current = false;
        }, 0);
      },
      onClickCapture: (event: React.MouseEvent<HTMLElement>): void => {
        if (!armed.current) return;
        armed.current = false;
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

  const reset = React.useCallback((): void => {
    press.current = null;
    setDrop(null);
  }, []);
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
      onPointerDown: (event) => {
        if (event.isPrimary === false || event.button !== 0) return;
        click.disarm();
        press.current = {
          pointerId: event.pointerId,
          x: event.clientX,
          y: event.clientY,
          box: boxOf(event.currentTarget.getBoundingClientRect()),
          moved: false,
          travel: { dx: 0, dy: 0 },
        };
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
        click.arm();
        onDrop?.(dropAt(held.box, held.travel, margin, viewport()));
      },
      onPointerCancel: (event) => {
        if (heldBy(event)) reset();
      },
      onClickCapture: click.onClickCapture,
    },
  };
}
