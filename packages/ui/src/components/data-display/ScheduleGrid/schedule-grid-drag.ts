import { canDrop, copyTargets, createTargets, daysBetween, isOpen } from './schedule-grid-model';
import type { ScheduleGridCell, ScheduleGridProps } from './ScheduleGrid.types';

/** What the grid lets a cell do, resolved once per render. */
export interface CellAbilities {
  create: boolean;
  copy: boolean;
  move: boolean;
}

export function abilitiesOf(props: ScheduleGridProps): CellAbilities {
  const open = !props.readOnly && !props.loading;
  return { create: open && Boolean(props.onCreate), copy: open && Boolean(props.onCopy), move: open && Boolean(props.onMove) };
}

/** The cell a drag was taken in. */
const originOf = (drag: GridDrag): readonly [rowId: string, day: number] =>
  drag.mode === 'move' ? [drag.fromRow, drag.fromDay] : [drag.rowId, drag.anchor];

/**
 * Whether what a drag holds is still where it was taken, and the cell it is over still there: its block may be gone, or its
 * row, its group or its day, and an error is drawn in place of them all. New hours in the same block change nothing. The
 * host is asked for a cell only once the week has it.
 */
export function standsOn({ columns, groups, cell, error }: ScheduleGridProps, drag: GridDrag): boolean {
  const hasCell = (rowId: string, day: number): boolean =>
    day < columns.length && groups.some(({ rows }) => rows.some(({ id }) => id === rowId));
  const origin = originOf(drag);
  if (error || !hasCell(drag.rowId, drag.day) || !hasCell(...origin)) return false;
  return drag.mode === 'create' || cell(...origin).blocks.some(({ id }) => id === drag.blockId);
}

/** The gesture in progress, and where the pointer is now. */
export type GridDrag =
  | { mode: 'create'; rowId: string; anchor: number; day: number; moved: boolean }
  | { mode: 'copy'; rowId: string; blockId: string; preview: string; anchor: number; day: number; moved: boolean }
  | { mode: 'move'; blockId: string; fromRow: string; fromDay: number; rowId: string; day: number; moved: boolean };

export interface DragHandlers {
  /** What the grid allows now: it may turn read-only or start to load under a drag. */
  can: CellAbilities;
  /** Whether what a drag holds is still on the grid: a live host may take it away. */
  stands: (drag: GridDrag) => boolean;
  cell: (rowId: string, day: number) => ScheduleGridCell;
  onCreate?: (rowId: string, days: number[]) => void;
  onCopy?: (blockId: string, days: number[]) => void;
  onMove?: (blockId: string, toRowId: string, toDay: number) => void;
}

export const createDrag = (rowId: string, day: number): GridDrag => ({ mode: 'create', rowId, anchor: day, day, moved: false });

export const copyDrag = (blockId: string, rowId: string, day: number, preview: string): GridDrag =>
  ({ mode: 'copy', rowId, blockId, preview, anchor: day, day, moved: false });

export const moveDrag = (blockId: string, rowId: string, day: number): GridDrag =>
  ({ mode: 'move', blockId, fromRow: rowId, fromDay: day, rowId, day, moved: false });

/** The drag with the pointer over (`under.rowId`, `under.day`): only a move leaves its row. The same drag when nothing changed. */
export function dragOver(drag: GridDrag, under: { rowId: string; day: number }): GridDrag {
  const rowId = drag.mode === 'move' ? under.rowId : drag.rowId;
  if (under.day === drag.day && rowId === drag.rowId) return drag;
  return { ...drag, rowId, day: under.day, moved: true };
}

/** A create drag: every crossed day that is open. */
function finishCreate(drag: Extract<GridDrag, { mode: 'create' }>, handlers: DragHandlers): void {
  const days = createTargets((day) => handlers.cell(drag.rowId, day), drag.anchor, drag.day);
  if (days.length > 0) handlers.onCreate?.(drag.rowId, days);
}

/** A grip drag: the crossed days but the block's own. */
function finishCopy(drag: Extract<GridDrag, { mode: 'copy' }>, handlers: DragHandlers): void {
  const days = copyTargets((day) => handlers.cell(drag.rowId, day), drag.anchor, drag.day);
  if (days.length > 0) handlers.onCopy?.(drag.blockId, days);
}

/** A middle drag: dropped on an open cell that is not its own. */
function finishMove(drag: Extract<GridDrag, { mode: 'move' }>, handlers: DragHandlers): void {
  const same = drag.rowId === drag.fromRow && drag.day === drag.fromDay;
  if (canDrop(handlers.cell(drag.rowId, drag.day), same)) handlers.onMove?.(drag.blockId, drag.rowId, drag.day);
}

/**
 * Report the finished gesture to the host. Returns whether the trailing click must be ignored: a press in place is the
 * "+"'s own click, or the block's, but a grip's is neither. A drag that is not allowed any more, or whose cells are gone,
 * reports to nobody and asks nothing of the week; the click it leaves is still not a click.
 */
export function finishDrag(drag: GridDrag, handlers: DragHandlers): boolean {
  if (drag.mode !== 'copy' && !drag.moved) return false;
  if (!handlers.can[drag.mode] || !handlers.stands(drag)) return true;
  if (drag.mode === 'create') finishCreate(drag, handlers);
  else if (drag.mode === 'copy') finishCopy(drag, handlers);
  else finishMove(drag, handlers);
  return true;
}

/** One cell of the grid as a drag sees it. */
export interface DragPlace {
  drag: GridDrag | null;
  rowId: string;
  day: number;
  cell: ScheduleGridCell;
}

/** The ghost text this cell shows during a create or copy, or `null` when the gesture does not land here. */
export function ghostOf({ drag, rowId, day, cell }: DragPlace, createPreview?: (rowId: string) => string): string | null {
  if (!drag || drag.mode === 'move' || drag.rowId !== rowId || !isOpen(cell)) return null;
  if (!daysBetween(drag.anchor, drag.day).includes(day)) return null;
  if (drag.mode === 'copy') return day === drag.anchor ? null : drag.preview;
  return createPreview?.(rowId) ?? '';
}

/** A block being moved is over this cell now. */
export const isOver = ({ drag, rowId, day }: DragPlace): boolean =>
  drag?.mode === 'move' && drag.moved && drag.rowId === rowId && drag.day === day;

/** The keys a block answers to, for `aria-keyshortcuts`. */
export function shortcutsOf(movable: boolean, copyable: boolean): string | undefined {
  const keys = [movable ? 'Alt+ArrowLeft Alt+ArrowRight' : '', copyable ? 'Shift+ArrowLeft Shift+ArrowRight' : ''];
  return keys.filter(Boolean).join(' ') || undefined;
}
