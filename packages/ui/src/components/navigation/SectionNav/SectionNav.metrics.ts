/**
 * THE NUMBERS BOTH `SectionNav` BARS DRAW WITH.
 *
 * The web files turn the design px into rem; the native ones use them as they
 * are. The names ending in `Units` are theme spacing units.
 */
export interface SectionNavBarMetrics {
  /** The bar above the safe area, its top hairline included. */
  barHeight: number;
  /** The raised round button's diameter. */
  raisedSize: number;
  /** How far the raised button stands out of the bar's top edge. */
  raisedLift: number;
  raisedIconSize: number;
}

const REGULAR: SectionNavBarMetrics = { barHeight: 60, raisedSize: 52, raisedLift: 18, raisedIconSize: 26 };
/** Icons only, a size down (`SectionNavProps.compact`). */
const COMPACT: SectionNavBarMetrics = { barHeight: 48, raisedSize: 40, raisedLift: 12, raisedIconSize: 22 };

export const sectionNavBarMetrics = (compact: boolean): SectionNavBarMetrics => (compact ? COMPACT : REGULAR);

/** A slot's icon, whatever size the caller gave it. */
export const SLOT_ICON_SIZE = 22;
/** Between a slot's icon and its label, and between the raised button and its caption. */
export const LABEL_GAP_UNITS = 0.25;
export const LABEL_LINE_HEIGHT = 1.3;
/** Each side of the raised button. */
export const RAISED_SIDE_UNITS = 0.5;
export const RAISED_ELEVATION = 6;
export const FOCUS_RING_WIDTH = 2;

/** The pill behind a slot's icon, tinted with the primary colour while the slot is lit. */
export const SLOT_PILL = { sideUnits: 1.75, endUnits: 0.25, radius: 999, litAlpha: 0.14 } as const;

/** How much of the brand the create menu lays on its selected entry, at rest and under a pointer or a press. */
export const ENTRY_WASH = { rest: 0.12, hot: 0.16 } as const;

/** A badge shows the number up to this one, then this one and a plus. */
export const MAX_BADGE_COUNT = 99;
/** The quiet pill: its paper ring, and how far inside the icon's left edge it starts. */
export const QUIET_PILL = { ringWidth: 2, insetLeft: 2 } as const;

/**
 * The second cue of a slot that is not live (FUT-5340). Colour alone cannot carry
 * "dimmed": a theme's disabled ink is darkened to stay readable, and then sits a
 * hair from the live ink. So the label also drops to a regular weight, and the
 * ICON — never the label text, which keeps its contrast — turns fainter.
 */
export const NOT_LIVE_ICON_OPACITY = 0.6;
export const LABEL_WEIGHT = { notLive: 400, live: 600, lit: 700 } as const;

/** A bar slot's label weight: regular when not live, bold when lit, semibold otherwise. */
export function slotLabelWeight({ lit, notLive }: { lit: boolean; notLive: boolean }): number {
  if (notLive) return LABEL_WEIGHT.notLive;
  return lit ? LABEL_WEIGHT.lit : LABEL_WEIGHT.live;
}

/** The widest a digit, or the plus, of a slot's count draws in the platform fonts, in design px: 12px, semibold, tracked. */
export const BADGE_GLYPH_WIDTH = 8.2;
