import type { AccordionVariant } from './Accordion.base';
import { hoverOver, type PartPaint } from '../../../tokens/page-around';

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

/** `elevation` is MUI's `theme.shadows` index; native reads the same steps of `ELEVATION_SHADOWS`. */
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

/** How opaque a glass panel is: one share while it is open, and either of two while it is closed, at rest or under a pointer. */
const GLASS_PAPER: { readonly open: readonly number[]; readonly closed: readonly number[] } = {
  open: [ACCORDION_GLASS.background.expanded],
  closed: [ACCORDION_GLASS.background.rest, ACCORDION_GLASS.background.hover],
};

/** How opaque the strip of actions is, as `OnPage` takes it. */
export const ACTIONS_PAPER: readonly number[] = [ACCORDION_ACTIONS.backgroundAlpha];

/**
 * What a panel paints under its words, as `OnPage` takes it; `grey` is the theme's ground of a disabled one. The `default`
 * panel is the page's paper at rest and {@link hoveredPanel} under a pointer, so it says neither. Glass is glass while it is open,
 * disabled or not, and only an open panel shows its content.
 */
export const accordionPaint = (variant: AccordionVariant, disabled: boolean, expanded: boolean, grey: string): PartPaint => {
  if (variant === 'glass') return { veil: true, paper: expanded ? GLASS_PAPER.open : GLASS_PAPER.closed };
  return disabled ? { layers: [[grey]] } : { veil: variant === 'default' };
};

/** The `default` panel under a pointer. A disabled one has no paper, only its grey. */
export const hoveredPanel = (theme: Parameters<typeof hoverOver>[0], disabled: boolean): string => hoverOver(theme, ACCORDION_HOVER_ALPHA, !disabled);
