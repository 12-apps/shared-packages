/**
 * What only a browser has, behind one name each: the screens import
 * `./platform`, and Metro resolves `platform.native.ts` beside it. Values and
 * handlers only, never a drawing.
 */

/** A chip that carries an explanation is a Tab stop, so its tooltip opens with no mouse. */
export const CAVEAT_STOP: { tabIndex?: 0 } = { tabIndex: 0 };

/** The caveat is also words in the page, read with the chip while its tooltip is closed. */
export const HINT_AS_TEXT: boolean = true;

/**
 * A button that is off hears no pointer, so a bubble could never open over it:
 * the browser shows the button's own `title` instead.
 */
export const OFF_HINT_OPEN: false | undefined = false;

/** A click anywhere on the banner of a research that failed to load reads it again. */
export const bannerPress = (reload: () => void): { onClick?: () => void } => ({ onClick: reload });

type TextElement = 'p' | 'span' | 'h2' | 'h3';

/** The element a text is drawn as. A device has none: there a heading says so by its role. */
export const drawnAs = (element: TextElement): { as: TextElement } => ({ as: element });
