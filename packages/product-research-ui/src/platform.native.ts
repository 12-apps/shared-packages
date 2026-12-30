/** The device's side of `platform.ts`: same names. */

/**
 * The chip is the tooltip's own child: a chip takes the touch over itself, so
 * in a wrapper it would keep the tap from the tooltip. It is read with the
 * caveat as its hint: words beside it would say it twice.
 */
export const CAVEAT_WRAPPED: boolean = false;

/**
 * A device gives every column the same floor, 96 on a small phone, and clips
 * what is wider. The floor does not grow with the reader's text, so each one is
 * sized for the text at twice its size, on the pt-BR words: `caveat` for the
 * longest caveat chip, which is one line, `chip` for a source's name, the rest
 * for the longest word of the header or of a usual cell, which wraps.
 */
export const COLUMN_ROOM: Record<
  'caveat' | 'chip' | 'title' | 'availability' | 'relevance',
  { minWidth?: number }
> = {
  caveat: { minWidth: 344 },
  chip: { minWidth: 160 },
  title: { minWidth: 200 },
  availability: { minWidth: 240 },
  relevance: { minWidth: 180 },
};

/** A long press on the button that is off opens the bubble by itself. */
export const OFF_HINT_OPEN: false | undefined = undefined;

/** A banner takes no press on a device: the host gives the retry word instead. */
export const bannerPress: (reload: () => void) => { onClick?: () => void } = () => ({});

/** No elements on a device: a heading is read out as one through its role, and the rest is plain text. */
export const drawnAs = (element: 'p' | 'span' | 'h2' | 'h3'): { role?: 'heading'; 'aria-level'?: number } =>
  element === 'h2' || element === 'h3' ? { role: 'heading', 'aria-level': Number(element[1]) } : {};
