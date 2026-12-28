import type { ReactNode } from "react";

import type { CardAspectRatio } from "./data-views-types.base";

/** The tile's own props, beside the surface's, on both renderers (no MUI, no react-native). */
export interface BaseCardOwnProps {
  /** Extra body content below the caption (chips, meta). Optional. */
  children?: ReactNode;
  /** Tile proportion. Defaults to "4:3". */
  aspectRatio?: CardAspectRatio;
  /**
   * Size multiplier from the zoom slider (1 = base).
   *
   * The web applies it as `zoom`, so the whole card grows together —
   * padding, typography, the checkbox, the menu and the media alike — in
   * step with its width, which the grid sizes to base × scale. A card at
   * scale 2 renders at ~twice the size, its proportion preserved by
   * `aspectRatio`. Native multiplies the metrics instead (padding, type,
   * offsets, the corner controls). Default 1.
   */
  scale?: number;
  /** Display-image node (e.g. an `<img>` / thumbnail) filling the media region. */
  image?: ReactNode;
  /** Shown centered in the media region when there is no `image` (icon/initial). */
  imageFallback?: ReactNode;
  /** First-class title, rendered in the caption. */
  title?: ReactNode;
  /** Secondary caption line under the title. */
  subtitle?: ReactNode;
  /** The 3-dots menu (or any action node) pinned to the top-right corner. */
  menu?: ReactNode;
  /** Toggle this card's selection. Omit to hide the checkbox (non-selectable). */
  onToggleSelect?: () => void;
  /**
   * This card's id for drag purposes.
   *
   * Draggable ONLY inside a {@link DragContainerProvider} — see
   * `data-views-drag`. On the board that is how a card moves between columns;
   * in a grade it is how the operator reorders. Outside a container this is
   * inert and no grip appears.
   */
  dragId?: string | number;
  checkboxTestId?: string;
}
