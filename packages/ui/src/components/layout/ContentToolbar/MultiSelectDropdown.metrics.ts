/** The numbers `MultiSelectDropdown` is drawn with, read by both renderers. In px. */
export const MULTI_SELECT = {
  /** A list longer than this is searchable unless the caller says otherwise. */
  autoSearchAbove: 8,
  menuMinWidth: 180,
  menuMaxHeight: 360,
  inline: { fontSize: 14, fontWeight: 600, chevron: 14 },
  stacked: { labelFontSize: 12, labelFontWeight: 500, fontSize: 14, fontWeight: 400, chevron: 18 },
  pill: { fontSize: 13, fontWeight: 600, chevron: 16, clear: 14 },
  /** MUI's `body1`, which the web's menu rows inherit. */
  row: { fontSize: 16 },
  search: { icon: 16 },
  noResults: { fontSize: 13 },
  heading: { fontSize: 12, fontWeight: 600 },
  clear: { fontSize: 12, fontWeight: 400 },
} as const;
