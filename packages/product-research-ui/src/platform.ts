/**
 * What only a browser has, behind one name each: the screens import
 * `./platform`, and Metro resolves `platform.native.ts` beside it. Values and
 * handlers only, never a drawing.
 */

/**
 * A chip that carries an explanation sits in a wrapper that is a Tab stop, so
 * its tooltip opens with no mouse, and that holds the caveat as words in the
 * page, read with the chip while the tooltip is closed.
 */
export const CAVEAT_WRAPPED: boolean = true;

type ColumnRoom = Record<
  'caveat' | 'chip' | 'title' | 'availability' | 'relevance',
  { minWidth?: number }
>;

/** A browser shares the table's width out by content: no column asks for any. */
export const COLUMN_ROOM: ColumnRoom = {
  caveat: {},
  chip: {},
  title: {},
  availability: {},
  relevance: {},
};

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
