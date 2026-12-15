import React from 'react';

/**
 * THE DASHBOARD'S SLOT ORDER, FOR BOTH RENDERERS.
 *
 * Ordered slot keys. The root reorders composed children into this sequence so
 * authoring order in JSX never matters — a `<Dashboard.Filters>` placed above
 * a `<Dashboard.Header>` still renders below it.
 */
const SLOT_ORDER = ['breadcrumb', 'header', 'filters', 'body'] as const;
/** A slot a component can occupy in the canonical Dashboard order. */
export type DashboardSlot = (typeof SLOT_ORDER)[number];

/** Marker attached to each sub-component so the root can rank it by slot. */
export type SlottedComponent = { dashboardSlot?: DashboardSlot };

/**
 * Tag a component with the Dashboard slot it occupies so the root ranks it in
 * canonical order. The root inspects only its DIRECT children's `type`, so a
 * page that wraps a `<Dashboard.Header>` (or any part) in its own component MUST
 * mark that wrapper — otherwise it counts as an unrecognised child and sinks
 * below the body. Returns the component for convenient inline use.
 *
 * @example
 * ```tsx
 * function ProductsHeader(props) {
 *   return <Dashboard.Header title="Products">{/* … *\/}</Dashboard.Header>;
 * }
 * markDashboardSlot(ProductsHeader, 'header');
 * ```
 */
export function markDashboardSlot<T>(component: T, slot: DashboardSlot): T {
  (component as SlottedComponent).dashboardSlot = slot;
  return component;
}

function slotRank(node: React.ReactNode): number {
  if (React.isValidElement(node)) {
    const slot = (node.type as SlottedComponent).dashboardSlot;
    if (slot) {
      const rank = SLOT_ORDER.indexOf(slot);
      if (rank >= 0) {
        return rank;
      }
    }
  }
  // Unknown / arbitrary children keep their relative position after the
  // recognised slots.
  return SLOT_ORDER.length;
}

/**
 * Stable sort recognised slots into canonical order, preserving the original
 * order of anything unrecognised.
 */
export function orderDashboardChildren(children: React.ReactNode): React.ReactNode[] {
  return React.Children.toArray(children)
    .map((node, index) => ({ node, index, rank: slotRank(node) }))
    .sort((a, b) => (a.rank === b.rank ? a.index - b.index : a.rank - b.rank))
    .map((entry) => entry.node);
}
