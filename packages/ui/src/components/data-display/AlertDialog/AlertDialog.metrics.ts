/** The numbers both `AlertDialog` renderers draw from, in px and `theme.spacing` units. */

/**
 * Below this width of the space the dialog is given, it lays out for a phone:
 * the icon above the title, the buttons each across the row. 480px covers
 * every phone (320–430) and leaves a tablet's dialog as it was.
 */
export const ALERT_DIALOG_NARROW_BELOW = 480;

/** The paper: its corners, its hairline, and the error tint `destructive` lays over it. */
export const ALERT_DIALOG_PAPER = {
  radiusUnits: 2,
  borderWidth: 1,
  borderAlpha: 0.2,
  destructiveTintAlpha: 0.05,
} as const;

/** At the foot: the room under the buttons' own padding, above the safe area. */
export const ALERT_DIALOG_FOOT = { bottomUnits: 1 } as const;

/** `glass`: a 0.1 wash over a 20px blur. */
export const ALERT_DIALOG_GLASS = { backgroundAlpha: 0.1, blurPx: 20 } as const;

/** `glow`: a halo of the primary hue all round the paper. */
export const ALERT_DIALOG_GLOW = { blurPx: 30, spreadPx: 10, alpha: 0.3 } as const;

/** `pulse`: a ring that grows out of the paper's edge and is gone by `fadeAt` of the cycle. */
export const ALERT_DIALOG_PULSE = { spreadPx: 15, durationMs: 2000, fadeAt: 0.7 } as const;

/** The title row. `closeClearanceUnits` is the end padding that keeps the words off the X. */
export const ALERT_DIALOG_TITLE = {
  fontSizePx: 20,
  fontWeight: 600,
  gapUnits: 1.5,
  closeClearanceUnits: 6,
  endUnits: 3,
  /** The icon's row in the narrow layout, level with the X. */
  iconRowPx: 24,
} as const;

/** The words between the title and the buttons. */
export const ALERT_DIALOG_CONTENT = { topUnits: 1, bottomUnits: 2 } as const;

/** The action row. */
export const ALERT_DIALOG_ACTIONS = {
  topUnits: 2,
  sideUnits: 3,
  bottomUnits: 3,
  columnGapUnits: 2,
  rowGapUnits: 1,
  spinnerPx: 16,
} as const;

/** The X: a 40px square one unit in from the paper's corner. On the web a focused one lies under MUI's ripple, its own ink at 0.3. */
export const ALERT_DIALOG_CLOSE = { sizePx: 40, insetUnits: 1, focusRippleAlpha: 0.3 } as const;

/** The floor a phone's tap needs, under every button of the row (FUT-3269). */
export { TAP_FLOOR_PX as ALERT_DIALOG_BUTTON_HEIGHT } from '../../../platform/tap-reach';

/** MUI's `Dialog` at `maxWidth="sm"`: the widest the paper grows, and the 32px it keeps off every edge. */
export const ALERT_DIALOG_MAX_WIDTH = 600;
export const ALERT_DIALOG_MARGIN = 32;

/** What React Native draws in its own way; see NATIVE-NOTES.md. */
export const ALERT_DIALOG_NATIVE = {
  /** `glass` with no blur behind it: any thinner and the page's words read through. */
  glassAlpha: 0.95,
  /** The pulse ring's opacity as each cycle starts. */
  pulseOpacity: 0.3,
  /** Beside the safe area, and between the paper and the keyboard. */
  edgeGapUnits: 1,
  /** Of a long body, what stays to scroll in when the column scrolls as well. */
  bodyMinHeight: 120,
  /** One line of the body and its padding: as far as it gives way to keep the title and the buttons whole. */
  bodyLineHeight: 48,
  /** iOS draws a spinner in two sizes only: this is its small one. */
  iosSpinnerPx: 20,
  /** The least a `Button` with a label is wide. */
  buttonMinWidth: 64,
  /**
   * What a pair that exactly fills its row has to spare. A device rounds the row
   * to whole pixels, and would wrap a pair for a hundredth of one.
   */
  rowSlack: 0.01,
} as const;
