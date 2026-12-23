import * as React from 'react';
import { Platform, type GestureResponderEvent, type View } from 'react-native';

import type { DragHandlers, GridDrag } from './schedule-grid-drag';
import { useGridDrag, type GridDragApi } from './useGridDrag';
import type { DayTracks, RowPlaces } from './useRowPlaces.native';
import { useLongPressDrag, type LongPressDrag } from '../../../platform/long-press-drag.native';

const IS_WEB = Platform.OS === 'web';

type MouseEvent = Parameters<GridDragApi['startMove']>[0];

export interface GridGestures {
  drag: GridDrag | null;
  /** The props of what a mouse or a pen drags, for `drag`. */
  byMouse: (drag: GridDrag) => object;
  /** The props of what a finger drags, for `drag`. */
  byFinger: (drag: GridDrag) => object;
  /** A finger's drag; `held` while something is under it. */
  touch: LongPressDrag<GridDrag>;
  /** Whether a finger can drag at all here. */
  touchOn: boolean;
  /** True once, for the click a mouse's drag leaves behind. */
  takeClick: () => boolean;
}

interface GridGesturesOptions {
  root: React.RefObject<View | null>;
  /** The days that show, for a finger. */
  frame: React.RefObject<View | null>;
  handlers: DragHandlers;
  /** A finger held it, drifted inside its cell and lifted: a tap, but the platform sends no press after a drag. */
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

/**
 * The grid's one drag, from a mouse (the web's own, at once) or from a finger
 * (after a long press, where the host turned it on).
 */
export function useGridGestures({ root, frame, handlers, onTap, touchOn, places, tracks }: GridGesturesOptions): GridGestures {
  const api = useGridDrag(root, handlers);
  const touch = useLongPressDrag<GridDrag>({
    enabled: touchOn,
    surface: root,
    onHold: api.held.begin,
    onMove: (point) => {
      const under = places.at(point, frame.current, tracks);
      if (under) api.held.over(under);
    },
    onDrop: () => {
      const tapped = api.held.drop();
      if (tapped) onTap(tapped);
    },
    onCancel: api.held.abort,
  });
  return {
    drag: api.drag,
    byMouse: (drag) => mouseDown((event) => startByMouse(api, event, drag)),
    byFinger: (drag) => (touchOn ? { onTouchStart: (event: GestureResponderEvent) => touch.land(event, drag) } : {}),
    touch,
    touchOn,
    takeClick: api.takeClick,
  };
}
