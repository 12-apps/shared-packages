/**
 * The overflow's shapes, with no React, no MUI and no measurement — the file
 * every overflow module imports its types from, so none of them imports
 * another for a type (ADR 0459: `data-views-overflow` used to own
 * `OverflowField` while importing the costs and fields modules that read it).
 */
import type { FilterFieldConfig, QuickFilterConfig, RangeFieldConfig } from "./data-views-types";

/** A filter control on the bar: a multi-select pill, a min/max range or a quick chip. */
export interface OverflowField<T extends Record<string, unknown>> {
  id: string;
  label: string;
  /** Which control it is — the caller renders the right one. */
  group: "pill" | "range" | "quick";
  pill?: FilterFieldConfig<T>;
  range?: RangeFieldConfig<T>;
  quick?: QuickFilterConfig;
  /** Declared `inMore`: never on the bar, always behind "Mais". */
  pinned?: boolean;
}

/**
 * Does the bar hold a pill bound to the scopes? Then every control of it keeps
 * its face while its own menu is open: a pick must not widen one of them and
 * push its neighbours out of a row that is not measured until the close.
 */
export const hasBoundPill = <T extends Record<string, unknown>>(...fields: OverflowField<T>[]): boolean =>
  fields.some((field) => field.pill?.bindsScopes);

/**
 * What the caller renders inline, what goes behind "Mais", and which rungs of
 * the degradation ladder are taken — the arrangement, with no measured view.
 * Each renderer adds the ref (web) or layout handler (native) it measures with.
 */
export interface OverflowLayout<T extends Record<string, unknown>> {
  inline: OverflowField<T>[];
  overflow: OverflowField<T>[];
  /**
   * Step 2 — Exibir/Exportar drop their text labels and become icons.
   * Cheap: both keep their icon, their tooltip and their position.
   */
  compactControls: boolean;
  /**
   * Step 5, and the LAST resort — the "N de N" counter is dropped.
   *
   * Only once every control has already collapsed and the row STILL does not
   * fit, which on a six-filter table is below about 400px. The counter goes
   * last because it is the only thing left that reports rather than does: an
   * operator can act without knowing the total, but not without the search.
   */
  counterHidden: boolean;
  /**
   * Step 4 — the search collapses to a magnifier that expands on click.
   * The most expensive step, so it is taken last: the search is the one
   * control on the bar that cannot be guessed from an icon's position.
   */
  searchCollapsed: boolean;
  /**
   * Whether the search would collapse with the box neither opened nor
   * focused: what closing it leaves on this bar. While the box is open the
   * ladder prices it as a box, so `searchCollapsed` can read false on a bar
   * where the closed box is the magnifier; and a box widened past its rung
   * rests as a box once closed. Absent on a split built by hand, where
   * `searchCollapsed` never moves with the open state and answers it.
   */
  searchCollapsedAtRest?: boolean;
  /**
   * The controls after the box as this split draws them, the key a renderer
   * files their drawn width under (`DrawnFurniture.controls`). Absent on a
   * split built by hand.
   */
  controlsKey?: string;
  /**
   * Step 6, below even the counter — "Limpar" leaves the bar.
   *
   * The one control here with a second home: the overflow panel's footer
   * carries "Limpar todos os filtros". So it goes before the search icon or
   * "Mais", neither of which has anywhere else to be.
   */
  clearAllHidden: boolean;
  /**
   * Expanding the magnifier must take the whole cluster, filters and all.
   *
   * Only on the rungs where what is left over would be too narrow to read —
   * on a large phone the box simply shrinks and the filters stay, which is why
   * this is its own answer rather than `searchCollapsed` reused.
   */
  searchTakeover: boolean;
}
