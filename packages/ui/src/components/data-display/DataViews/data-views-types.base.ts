import type { DropdownMenuItem } from "../../navigation/DropdownMenu/DropdownMenu.base";

/**
 * The DataViews types a card or a row renderer needs, with no web import
 * (FUT-7929): CardKit (FUT-7823) and the native renderers import them from
 * here; `data-views-types.ts` re-exports them, so the web API is unchanged.
 */

/**
 * A single, reusable row action. ONE definition drives BOTH the per-row "⋮"
 * kebab menu and the bulk-actions menu (tabwoah model): `onSelect` receives the
 * affected rows — `[row]` from a kebab, the whole selection from the bulk menu.
 * Single-item-only actions (e.g. "Editar") set `bulk: false` so they never
 * appear in the bulk menu.
 */
export interface RowAction<T extends Record<string, unknown>> {
  /** Stable id (also the `data-testid` suffix). */
  id: string;
  /** Menu label. In the kebab, `rowLabel` overrides it per row when provided. */
  label: string;
  /** Menu-item colour (e.g. `"error"` for destructive). */
  color?: DropdownMenuItem["color"];
  /**
   * Runs on the affected rows: `[row]` from the kebab, all selected from bulk.
   * May be async — the bulk menu awaits it and only clears the selection once it
   * settles (keeping the selection on failure so the user can retry).
   */
  onSelect: (rows: T[]) => void | Promise<void>;
  /** Include in the bulk menu (2+ selected). Defaults to `true`. */
  bulk?: boolean;
  /** Include in the per-row kebab. Defaults to `true`. */
  row?: boolean;
  /** Per-row kebab label (e.g. `row.active ? "Inativar" : "Ativar"`). */
  rowLabel?: (row: T) => string;
  /**
   * Per-row applicability (e.g. state-machine guards). `false` hides the
   * kebab item for that row; in bulk the action runs only on the passing
   * rows and is dropped when none pass. Defaults to applicable.
   */
  isVisible?: (row: T) => boolean;
}

/** Selection state handed to a card renderer so it can drive its own checkbox. */
export interface DataViewCardSelection {
  selected: boolean;
  /** Absent when the grid is `selectable={false}`: pass it on as-is, and no checkbox is drawn. */
  onToggleSelect?: () => void;
  /**
   * Card SIZE multiplier from the toolbar zoom slider. The grid sizes the card's
   * width to `base × scale`; a card passes this to {@link BaseCard} `scale` so its
   * padding + typography grow by the same factor — the whole card scales together
   * (scale 2 → ~2× size). The proportion (aspect ratio) stays constant.
   */
  scale: number;
}

/**
 * The fixed proportions a {@link BaseCard} tile can take. The tile keeps this
 * ratio and grows in BOTH width and height as the zoom slider widens its grid
 * track, so a grid of cards stays visually uniform.
 */
export type CardAspectRatio = "1:1" | "4:3" | "16:9" | "9:16" | "3:4" | "3:1";

/** Numeric width/height factor for each {@link CardAspectRatio} (CSS `aspect-ratio`). */
export const CARD_ASPECT_RATIOS: Record<CardAspectRatio, number> = {
  "1:1": 1,
  "4:3": 4 / 3,
  "16:9": 16 / 9,
  "9:16": 9 / 16,
  "3:4": 3 / 4,
  /**
   * The BANNER tile: too short for media, sized for two lines of text.
   *
   * Every other ratio here is picture-shaped, because they were added for cards
   * built around a thumbnail. A card whose subject is a NAME and a NUMBER — a
   * cart, an order, anything triaged rather than browsed — spends most of a 4:3
   * tile on an icon that repeats down the whole grid and says nothing.
   */
  "3:1": 3,
};
