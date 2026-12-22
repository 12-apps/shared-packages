/**
 * The numbers both renderers of the settings area draw with, in design px
 * unless a name says otherwise.
 */

/** Minimum touch target, in px. Held down to 320px-wide phones, deliberately. */
export const TOUCH_TARGET = 44;

/** The diameter of each drawn mark. */
export const STATUS_MARK_SIZES = { ok: 8, off: 8, new: 9, attention: 10 } as const;
/** The line of the hollow `new` ring. */
export const STATUS_RING_WIDTH = 2;
/** The padlock of a `locked` entry. */
export const STATUS_LOCK_SIZE = 16;

/** The visible word beside an `attention` marker. */
export const STATUS_WORD = { fontSize: 13, weight: 700, separator: '·', separatorGap: 4 } as const;
/** The contrast WCAG asks of 13px text. */
export const STATUS_WORD_MIN_CONTRAST = 4.5;
/** How far each step moves the word's ink towards black or white, and how many steps are tried. */
export const STATUS_WORD_INK_STEP = 0.05;
export const STATUS_WORD_INK_STEPS = 20;
/** How much of `primary.main` the selected row's wash carries over the paper. */
export const SELECTED_ROW_OPACITY = 0.18;

/**
 * The chip's drawn height, against `TOUCH_TARGET`'s 44 for the tappable one.
 *
 * The strip sits between a section's header and its first field on the width
 * with the least room for either, so the pill is sized to its text rather than
 * to the thumb — and the thumb is served by the hit area instead.
 */
export const CHIP_HEIGHT = 34;
/** The pill: gap and padding in spacing units, the rest in px. */
export const CHIP = { gap: 0.75, paddingX: 1.5, radius: 999, fontSize: 13, weight: 500, activeWeight: 700 } as const;
/** How much of its colour a chip's fill and border carry. */
export const CHIP_TONE = { activeFill: 0.12, activeBorder: 0.4, attentionBorder: 0.5 } as const;
/** The strip, in spacing units. */
export const STRIP = { gap: 0.75, paddingStart: 0.25, paddingEnd: 0.75, paddingY: 0.25 } as const;
/** A scroll target that moved less than this, in px, is the same target. */
export const SCROLL_AIM_SLACK = 0.5;
/**
 * How near to its target, in px, a scroll has to rest to have landed on it: it
 * stops on a device pixel, and the target it was given is fractional.
 */
export const SCROLL_LANDED_SLACK = 1;
/**
 * How long, in ms, without a scroll event before a strip counts as settled where
 * nothing says so. Generous: a busy thread can go several frames between two of
 * them, and judging a glide in mid-flight would take it for the visitor's.
 */
export const SCROLL_QUIET_MS = 250;

/** The gaps between the rail and the panel, in spacing units: stacked, ruled off, and beside a card. */
export const SHELL = { gap: 1.5, wideGap: 3, wideCardGap: 4 } as const;
/** The rail's own column, ruled off or drawn as a card, in px. */
export const RAIL = {
  width: 300,
  paddingEnd: 16,
  cardWidth: 200,
  cardRadius: 14,
  cardPaddingX: 12,
  cardPaddingY: 16,
} as const;
/** The `switcher`'s disclosure: spacing units, and its radius in steps of the theme's shape. */
export const TOGGLE = { gap: 1, paddingX: 1.5, paddingY: 1, radius: 1.5, weight: 600 } as const;
/** A rail row: gap, margin and radius as in `TOGGLE`; the card's denser row in px. */
export const ROW = {
  gap: 1.5,
  marginBottom: 0.25,
  radius: 1.5,
  weight: 500,
  activeWeight: 600,
  focusWidth: 2,
  cardMinHeight: 36,
  cardPaddingY: 6,
  /** The width of a letter of a label, in em, where text cannot be measured before it is laid out. */
  letterEm: 0.55,
} as const;
/** How much of `primary.main` the open section's row carries at rest; `SELECTED_ROW_OPACITY` is under a pointer. */
export const ACTIVE_ROW_OPACITY = 0.12;
/** A group's header and list, in spacing units; the tracking in em. */
export const GROUP = { paddingX: 1, marginBottom: 2, listGap: 0.5, columnGap: 1, weight: 600, trackingEm: 0.06 } as const;
/** The compact header over an open section: spacing units, and px for its type. */
export const SECTION_HEADER = {
  gap: 1.5,
  padding: 1.5,
  marginBottom: 1,
  radius: 1,
  backRadius: 2,
  title: { fontSize: 16, weight: 600, lineHeight: 1.3 },
  description: { fontSize: 13, lineHeight: 1.35 },
} as const;
/** The plain way back: spacing units, and px for its type. */
export const BACK_LINK = { gap: 0.5, paddingEnd: 1, fontSize: 14 } as const;
