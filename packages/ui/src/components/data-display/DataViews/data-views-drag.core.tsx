import { createContext, useContext, type ReactNode } from "react";

/**
 * DRAGGING, OWNED BY THE CONTAINER AND NOT BY THE CARD.
 *
 * A card cannot know whether it is draggable. The same `BaseListCard` renders
 * inside a reorderable queue, a read-only report and a board column that moves
 * items between columns — and only the thing holding them knows which. So the
 * container publishes a drag context and every card inside it becomes
 * draggable; a card with no container above it renders exactly as before, with
 * no handle and no listeners.
 *
 * This is a SEAM, not a drag implementation. It carries whatever props the
 * host's library hands out — dnd-kit's `attributes`/`listeners`, react-dnd's
 * connector output, or plain HTML5 `draggable` + `onDragStart` — because
 * picking one of those for every consumer of `@12-apps/ui` is a decision this
 * package has no business making. There is no drag dependency here, and adding
 * one would force it on every app that installs the library.
 *
 * This file is the part both builds share (the context, the provider, the
 * hook, the marker's and grip's sizes). The web build draws the marker and the
 * grip in `data-views-drag.tsx`, the native build in `data-views-drag.native.tsx`.
 */

/** The props a container hands to one item. Deliberately untyped-ish: each DnD library has its own shape. */
export type DragItemProps = Record<string, unknown>;

export interface DragContainerValue {
  /**
   * Props for the item's ROOT — the element that moves. dnd-kit wants its
   * `setNodeRef` and transform style here; HTML5 wants `draggable` and
   * `onDragStart`.
   */
  itemProps: (id: string | number) => DragItemProps;
  /**
   * Props for the HANDLE alone, when the container wants drags to start only
   * from the grip.
   *
   * Whole-card dragging breaks the two things a card must still do: selecting
   * text in it, and hitting the checkbox without the row sliding away. When a
   * container returns handle props, the card puts them on the grip and leaves
   * the rest of itself alone.
   */
  handleProps?: (id: string | number) => DragItemProps;
  /** The id currently being dragged, so its card can dim itself. */
  activeId?: string | number | null;
  /**
   * WHERE THE DRAGGED ITEM WOULD LAND — the one thing a drag cannot be honest
   * without.
   *
   * A list that dims the row you picked up and shows nothing else asks you to
   * guess the outcome and find out by dropping. The marker turns that into a
   * statement: THIS gap is where it goes.
   *
   * Published by the container, not computed by the card, for the same reason
   * everything else here is: only the thing holding the items knows the
   * geometry — which one you are over, which edge of it, and whether that
   * position is legal. A card knows none of that about its neighbours.
   *
   * `null` while nothing is being dragged, or while the pointer is over no
   * valid target.
   */
  dropIndicator?: { id: string | number; edge: "before" | "after" } | null;
}

const DragContainerContext = createContext<DragContainerValue | null>(null);

/**
 * Marks everything inside as draggable. Cards read this; nothing else does.
 */
export function DragContainerProvider({
  value,
  children,
}: {
  value: DragContainerValue;
  children: ReactNode;
}): React.JSX.Element {
  return <DragContainerContext.Provider value={value}>{children}</DragContainerContext.Provider>;
}

/**
 * What one card needs to know about dragging.
 *
 * Returns the inert answer when there is no container OR no `dragId` — a card
 * that forgot its id must not render a handle that does nothing, which is worse
 * than no handle at all.
 */
export function useDragItem(dragId: string | number | undefined): {
  draggable: boolean;
  itemProps: DragItemProps;
  handleProps: DragItemProps | undefined;
  dragging: boolean;
  /** Which of this card's edges the marker sits on, or null for neither. */
  dropEdge: "before" | "after" | null;
} {
  const container = useContext(DragContainerContext);
  if (!container || dragId === undefined) {
    return { draggable: false, itemProps: {}, handleProps: undefined, dragging: false, dropEdge: null };
  }
  const indicator = container.dropIndicator;
  return {
    draggable: true,
    itemProps: container.itemProps(dragId),
    handleProps: container.handleProps?.(dragId),
    dragging: container.activeId === dragId,
    dropEdge: indicator != null && indicator.id === dragId ? indicator.edge : null,
  };
}

/**
 * The marker's and the grip's sizes, in design px (a web `rem` is this / 16,
 * a native style takes it as is), so both builds draw the same thing.
 */
export const DRAG_METRICS = {
  /** The drop marker's thickness. */
  markerThickness: 3,
  /** How far the marker sits past the card's edge, to centre it on the gap. */
  markerOffset: 2,
  /** Over the card's content and its neighbours' edges. */
  markerLayer: 2,
  /** One dot of the six-dot grip. */
  dot: 3,
  /** The gap between the grip's dots. */
  dotGap: 2,
} as const;
