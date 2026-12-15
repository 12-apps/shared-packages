/**
 * The panel's defaults, in px on the web (drawn through `rem(theme, …)`) and
 * dp on native.
 */
export const PANEL_METRICS = {
  /** The widest the panel gets. */
  maxWidth: 620,
  /** Below this panel width the frame is narrow. */
  narrowBelow: 480,
} as const;
