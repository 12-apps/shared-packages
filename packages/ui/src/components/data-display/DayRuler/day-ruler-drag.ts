import { DAY_RULER_METRICS as M } from './DayRuler.metrics';
import { createdSpan, hourAt, moved, resized } from './day-ruler-model';
import type { DayRulerBlock, RulerHour } from './DayRuler.types';

export type RulerDragMode = 'create' | 'move' | 'start' | 'end';

/** The gesture in progress: the block as it would land if released now. */
export interface RulerDrag {
  mode: RulerDragMode;
  rowId: string;
  /** Absent for a create. */
  blockId?: string;
  start: RulerHour;
  end: RulerHour;
  moved: boolean;
}

export interface RulerDragOrigin {
  /** The track's box, read once when the drag starts (px from the viewport's left, and across). */
  boxStart: number;
  boxSize: number;
  /** The hour pressed. */
  anchor: RulerHour;
  /** The block's own hours before the drag (a create has none). */
  start: RulerHour;
  end: RulerHour;
}

export interface DragScale {
  from: RulerHour;
  to: RulerHour;
  snap: number;
  createHours: number;
}

export interface RulerHandlers {
  onCreate?: (rowId: string, start: RulerHour, end: RulerHour) => void;
  onMove?: (blockId: string, start: RulerHour, end: RulerHour) => void;
  onResize?: (blockId: string, start: RulerHour, end: RulerHour) => void;
}

/** The track a drag happens over: its left edge and its width, in px from the viewport's left. */
export interface TrackBox {
  left: number;
  width: number;
}

/** What is taken hold of: a stretch of a row's track, or a block by its middle or an end. */
export interface RulerGrab {
  mode: RulerDragMode;
  rowId: string;
  /** Absent for a create. */
  block?: Pick<DayRulerBlock, 'id' | 'start' | 'end'>;
}

export interface LiveDrag {
  drag: RulerDrag;
  origin: RulerDragOrigin;
}

/** A drag taken hold of at `x`. */
export function beginDrag({ mode, rowId, block }: RulerGrab, x: number, box: TrackBox, scale: DragScale): LiveDrag {
  const anchor = hourAt(x, box.left, box.width, scale.from, scale.to, scale.snap);
  const start = block ? block.start : anchor;
  const end = block ? block.end : anchor;
  return {
    drag: { mode, rowId, blockId: block?.id, start, end, moved: false },
    origin: { boxStart: box.left, boxSize: box.width, anchor, start, end },
  };
}

/** The block where the pointer is now, from where the drag began. */
export function dragTo(drag: RulerDrag, origin: RulerDragOrigin, x: number, scale: DragScale): RulerDrag {
  const h = hourAt(x, origin.boxStart, origin.boxSize, scale.from, scale.to, scale.snap);
  let span: [RulerHour, RulerHour];
  if (drag.mode === 'create') span = [Math.min(origin.anchor, h), Math.max(origin.anchor, h)];
  else if (drag.mode === 'move') span = moved(origin.start, origin.end, h - origin.anchor, scale.from, scale.to);
  else span = resized(origin.start, origin.end, drag.mode, h, M.minHours, scale.from, scale.to);
  const changed = span[0] !== drag.start || span[1] !== drag.end;
  return changed ? { ...drag, start: span[0], end: span[1], moved: true } : drag;
}

/** Report the finished gesture. Returns whether the trailing click must be ignored. */
export function finishDrag(drag: RulerDrag, origin: RulerDragOrigin, scale: DragScale, handlers: RulerHandlers): boolean {
  if (drag.mode === 'create') {
    const [start, end] = createdSpan(drag.start, drag.end, M.minHours, scale.createHours, scale.to);
    handlers.onCreate?.(drag.rowId, start, end);
    return true;
  }
  const changed = drag.start !== origin.start || drag.end !== origin.end;
  if (drag.blockId && changed) {
    if (drag.mode === 'move') handlers.onMove?.(drag.blockId, drag.start, drag.end);
    else handlers.onResize?.(drag.blockId, drag.start, drag.end);
  }
  // A handle pressed in place is not the block's click; a block moved and
  // brought back is not one either.
  return drag.mode !== 'move' || drag.moved;
}
