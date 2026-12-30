/** The device's side of `platform.ts`: same names. */

/** The tooltip's own wrapper is the stop, and the chip inside it is none. */
export const CAVEAT_STOP: { tabIndex?: 0 } = {};

/** The tooltip's trigger is read with the caveat as its hint: words beside it would say it twice. */
export const HINT_AS_TEXT: boolean = false;

/** A long press on the button that is off opens the bubble by itself. */
export const OFF_HINT_OPEN: false | undefined = undefined;

/** A banner takes no press on a device: the host gives the retry word instead. */
export const bannerPress: (reload: () => void) => { onClick?: () => void } = () => ({});

/** No elements on a device: a heading is read out as one through its role, and the rest is plain text. */
export const drawnAs = (element: 'p' | 'span' | 'h2' | 'h3'): { role?: 'heading'; 'aria-level'?: number } =>
  element === 'h2' || element === 'h3' ? { role: 'heading', 'aria-level': Number(element[1]) } : {};
