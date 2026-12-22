/**
 * The numbers both renderers of the settings marker, its word and the section
 * chips draw with, in design px unless a name says otherwise.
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
