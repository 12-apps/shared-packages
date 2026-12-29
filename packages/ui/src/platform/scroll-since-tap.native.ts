import type { ViewProps } from 'react-native';

/**
 * WHETHER THE READER HAS SCROLLED SINCE THEIR LAST TAP.
 *
 * One record for the app, as the web keeps one for the document. A device has
 * no app-wide listener for touches: they bubble through the views, so the
 * library's roots and scrollers hear them. A drag begins with a touch, so it
 * first clears the record and then sets it.
 */
let scrolled = false;

export const scrolledSinceTap = (): boolean => scrolled;

/** A tap or a key press. Bubbles through several of the library's views: noting it twice is the same. */
export const noteTap = (): void => {
  scrolled = false;
};

/** The reader's own drag of a scroller, never a scroll the code asked for. */
export const noteDrag = (): void => {
  scrolled = true;
};

/** For a view around what is tapped. A text field's `onKeyPress` bubbles, which `ViewProps` leaves out. */
export const hearsTaps = { onTouchStart: noteTap, onKeyPress: noteTap } as Pick<ViewProps, 'onTouchStart'>;
