/** The numbers both `RichTextEditor` renderers draw with, in px or as alphas. */

/** The text area's least height when the caller gives none. */
export const RICH_TEXT_HEIGHT_PX = 300;

/** A quote's background: the primary at this alpha. */
export const QUOTE_BACKGROUND_ALPHA = 0.05;

/** A code block's background: the text colour at this alpha. */
export const CODE_BACKGROUND_ALPHA = 0.08;

/** The focused frame's ring: its width and the primary's alpha. */
export const RICH_TEXT_FOCUS_RING = { width: 2, alpha: 0.2 } as const;

/** A switched-on format's background, MUI's `action.selectedOpacity` over the primary. */
export const ACTIVE_FORMAT_ALPHA = 0.08;

/** The toolbar's least height, MUI's dense `Toolbar` at 48. */
export const RICH_TEXT_TOOLBAR_HEIGHT = 48;

/** A toolbar button, MUI's `IconButton size="small"`: a 20 glyph in a 5 padding. */
export const RICH_TEXT_ACTION = { glyph: 20, padding: 5 } as const;
