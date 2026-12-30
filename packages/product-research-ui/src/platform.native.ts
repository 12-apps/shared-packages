/** The device's side of `platform.ts`: same names. */

/**
 * The chip is the tooltip's own child: a chip takes the touch over itself, so
 * in a wrapper it would keep the tap from the tooltip. It is read with the
 * caveat as its hint: words beside it would say it twice.
 */
export const CAVEAT_WRAPPED: boolean = false;

/**
 * A device gives every column the same floor, 96 on a small phone, which cuts
 * a chip and the long word of a title: these have room for the longest one,
 * and the caveats' for theirs at a larger text size.
 */
export const COLUMN_ROOM: Record<'caveat' | 'chip' | 'title', { minWidth?: number }> = {
  caveat: { minWidth: 240 },
  chip: { minWidth: 120 },
  title: { minWidth: 160 },
};

/** A long press on the button that is off opens the bubble by itself. */
export const OFF_HINT_OPEN: false | undefined = undefined;

/** A banner takes no press on a device: the host gives the retry word instead. */
export const bannerPress: (reload: () => void) => { onClick?: () => void } = () => ({});

/** No elements on a device: a heading is read out as one through its role, and the rest is plain text. */
export const drawnAs = (element: 'p' | 'span' | 'h2' | 'h3'): { role?: 'heading'; 'aria-level'?: number } =>
  element === 'h2' || element === 'h3' ? { role: 'heading', 'aria-level': Number(element[1]) } : {};
