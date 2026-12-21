import { alpha } from '../../../tokens/color';
import { ABSOLUTE_INK } from '../../../tokens/ink.core';
import type { UiShadow } from '../../../tokens/shadow';

/**
 * THE NUMBERS BOTH `Accordion` RENDERERS DRAW WITH.
 *
 * The web (`Accordion.tsx`, `Accordion.styles.ts`) turns the lengths into
 * `rem` through the theme's type scale and the units into `theme.spacing()`;
 * native reads the same table as dp. The second half restates what the web
 * gets from MUI without naming it, because a device has no MUI to inherit it
 * from.
 */

/** The 1px line every border here is. */
export const ACCORDION_HAIRLINE = 1;

/** The panel's and the icon's change of state. */
export const ACCORDION_TRANSITION = { ms: 300, bezier: [0.4, 0, 0.2, 1] } as const;

/** Alphas over `background.paper` and `primary.main`; `blurPx` is the web's alone. */
export const ACCORDION_GLASS = {
  background: { rest: 0.08, hover: 0.12, expanded: 0.15 },
  border: { rest: 0.15, hover: 0.25, expanded: 0.3 },
  blurPx: 24,
  radiusUnits: 1.5,
  liftPx: 1,
  shadow: { offsetY: 8, blurRadius: 32, alpha: 0.12 },
} as const;

export const ACCORDION_BORDERED = {
  radiusUnits: 1,
  gapUnits: 1,
  ring: { spread: 1, alpha: 0.1 },
} as const;

/** `elevation` is MUI's `theme.shadows` index; {@link ACCORDION_ELEVATION} holds the same shadows for native. */
export const ACCORDION_SEPARATED = {
  radiusUnits: 1.5,
  gapUnits: 2,
  elevation: { rest: 2, hover: 4, expanded: 6 },
  liftPx: { hover: 2, expanded: 1 },
} as const;

/** The wash over `action.hover`, on the `default` panel and on every summary. */
export const ACCORDION_HOVER_ALPHA = 0.04;

export const ACCORDION_SUMMARY = {
  minHeight: 56,
  focusRing: { width: 2, offset: -2 },
  iconTurnDeg: 180,
} as const;

export const ACCORDION_DETAILS = {
  paddingTopUnits: 1,
  paddingBottomUnits: 2,
  reveal: { ms: 400, risePx: 8 },
} as const;

export const ACCORDION_ACTIONS = {
  paddingYUnits: 1,
  paddingXUnits: 2,
  backgroundAlpha: 0.5,
  blurPx: 8,
  liftPx: 1,
} as const;

/** The line over the details and over the actions, an alpha of `divider`. */
export const ACCORDION_RULE_ALPHA = 0.08;

/* ── What the web inherits from MUI ───────────────────────────────────────── */

/** `AccordionSummary`, `AccordionDetails` and `AccordionActions`, in MUI's own px. */
export const ACCORDION_MUI = {
  paddingX: 16,
  expandedMinHeight: 64,
  contentMarginY: { rest: 12, expanded: 20 },
  disabledOpacity: 0.38,
  actionsGap: 8,
} as const;

/** The three shadows MUI stacks for one elevation: `[offsetY, blur, spread]` each. */
type Layer = readonly [offsetY: number, blurRadius: number, spreadDistance: number];

const LAYER_ALPHAS = [0.2, 0.14, 0.12] as const;

const elevation = (...layers: readonly [Layer, Layer, Layer]): UiShadow[] =>
  layers.map(([offsetY, blurRadius, spreadDistance], index) => ({
    offsetX: 0,
    offsetY,
    blurRadius,
    spreadDistance,
    color: alpha(ABSOLUTE_INK.black, LAYER_ALPHAS[index] ?? 0),
  }));

/** MUI's `theme.shadows` at the elevations an accordion shows; `1` is `Paper`'s own. */
export const ACCORDION_ELEVATION = {
  1: elevation([2, 1, -1], [1, 1, 0], [1, 3, 0]),
  2: elevation([3, 1, -2], [2, 2, 0], [1, 5, 0]),
  4: elevation([2, 4, -1], [4, 5, 0], [1, 10, 0]),
  6: elevation([3, 5, -1], [6, 10, 0], [1, 18, 0]),
} as const;
