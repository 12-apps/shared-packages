import * as React from 'react';
import { Platform, type GestureResponderEvent, type Insets, type View } from 'react-native';

import type { DragHandlers, GridDrag } from './schedule-grid-drag';
import { isOpen } from './schedule-grid-model';
import { useGridDrag, type GridDragApi } from './useGridDrag';
import { isOn, type DayTracks, type RowPlaces } from './useRowPlaces.native';
import { useLongPressDrag, type LongPressDrag, type TouchPoint } from '../../../platform/long-press-drag.native';

const IS_WEB = Platform.OS === 'web';

type MouseEvent = Parameters<GridDragApi['startMove']>[0];

/** What a finger holds: the drag it may become, and the view it landed on. */
interface Held {
  drag: GridDrag;
  view: View;
  /** None for a "+", which is the whole of its cell. */
  reach: Required<Insets> | undefined;
}

export interface GridGestures {
  drag: GridDrag | null;
  /** The props of what a mouse or a pen drags, for `drag`. */
  byMouse: (drag: GridDrag) => object;
  /** The props of what a finger drags, for `drag`; `reach` is how far past its box a block's press goes. */
  byFinger: (drag: GridDrag, reach?: Required<Insets>) => object;
  /** A finger's drag; `held` while something is under it. */
  touch: LongPressDrag<Held>;
  /** Whether a finger can drag at all here. */
  touchOn: boolean;
  /** For the click a mouse's drag leaves behind, once, and for a press that comes with a held finger's lift. */
  takeClick: () => boolean;
}

interface GridGesturesOptions {
  root: React.RefObject<View | null>;
  /** The days that show, for a finger. */
  frame: React.RefObject<View | null>;
  handlers: DragHandlers;
  /** A finger held it and lifted on it: a tap, but no press comes of a held finger's lift. */
  onTap: (drag: GridDrag) => void;
  touchOn: boolean;
  places: RowPlaces;
  tracks: DayTracks;
}

/** `onPointerDown` for a mouse or a pen in a browser: a device has neither, and its fingers are not theirs. */
export const mouseDown = (handler: (event: MouseEvent) => void): object => (IS_WEB ? { onPointerDown: handler } : {});

function startByMouse(api: GridDragApi, event: MouseEvent, drag: GridDrag): void {
  if (drag.mode === 'create') api.startCreate(event, drag.rowId, drag.anchor);
  else if (drag.mode === 'copy') api.startCopy(event, drag.blockId, drag.rowId, drag.anchor, drag.preview);
  else api.startMove(event, drag.blockId, drag.fromRow, drag.fromDay);
}

/** Whether what was pressed is still there to press, read when the finger lifts: the week may change under it. */
function isStillThere(drag: GridDrag, { cell, can }: DragHandlers): boolean {
  if (drag.mode === 'create') return can.create && isOpen(cell(drag.rowId, drag.day));
  return drag.mode === 'move' && cell(drag.rowId, drag.day).blocks.some(({ id }) => id === drag.blockId);
}

/**
 * The grid's one drag, from a mouse (the web's own, at once) or from a finger
 * (after a long press, where the host turned it on).
 */
export function useGridGestures({ root, frame, handlers, onTap, touchOn, places, tracks }: GridGesturesOptions): GridGestures {
  const api = useGridDrag(root, handlers);
  const cellAt = (point: TouchPoint) => places.at(point, frame.current, tracks);
  const touch = useLongPressDrag<Held>({
    enabled: touchOn,
    surface: root,
    onHold: ({ drag }) => api.held.begin(drag),
    onMove: (point) => {
      const under = cellAt(point);
      if (under) api.held.over(under);
    },
    // A tap is a lift ON what was held: in its cell, on the block itself, and with it still there.
    onDrop: (point, { view, reach }) => {
      const pressed = api.held.drop();
      const under = pressed && cellAt(point);
      if (!under || under.rowId !== pressed.rowId || under.day !== pressed.day) return;
      if ((reach && !isOn(view, reach, point)) || !isStillThere(pressed, handlers)) return;
      onTap(pressed);
    },
    onCancel: api.held.abort,
  });
  // The week closed under a drag, or lost it: it ends here even if that comes back. What never left its cell may still be a tap.
  React.useLayoutEffect(() => {
    if (touch.held && !api.drag && !api.held.isInPlace()) touch.cancel();
  });
  return {
    drag: api.drag,
    byMouse: (drag) => mouseDown((event) => startByMouse(api, event, drag)),
    byFinger: (drag, reach) => {
      if (!touchOn) return {};
      return { onTouchStart: (event: GestureResponderEvent) => touch.land(event, { drag, view: event.currentTarget as View, reach }) };
    },
    touch,
    touchOn,
    takeClick: () => touch.takesPress() || api.takeClick(),
  };
}
