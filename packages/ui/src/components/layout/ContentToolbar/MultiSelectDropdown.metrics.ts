import { TAP_FLOOR_PX } from '../../../platform/tap-reach';

/** The numbers `MultiSelectDropdown` is drawn with, read by both renderers. In px. */
export const MULTI_SELECT = {
  /** A list longer than this is searchable unless the caller says otherwise. */
  autoSearchAbove: 8,
  menuMinWidth: 180,
  menuMaxHeight: 360,
  /** `valueMinWidth` is what the value keeps beside a long label (native). */
  inline: { fontSize: 14, fontWeight: 600, chevron: 14, valueMinWidth: 80 },
  stacked: { labelFontSize: 12, labelFontWeight: 500, fontSize: 14, fontWeight: 400, chevron: 18 },
  /** `clearTarget` is the width of the native clear button, a touch target. */
  pill: { fontSize: 13, fontWeight: 600, chevron: 16, clear: 14, clearTarget: TAP_FLOOR_PX },
  /** MUI's `body1`, which the web's menu rows inherit. */
  row: { fontSize: 16 },
  search: { icon: 16 },
  noResults: { fontSize: 13 },
  heading: { fontSize: 12, fontWeight: 600 },
  clear: { fontSize: 12, fontWeight: 400 },
} as const;
