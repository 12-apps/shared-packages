/**
 * THE HTML FRAME BOTH RENDERERS DRAW.
 *
 * One whole HTML document (an e-mail as it will be sent, a printed page),
 * shown and nothing more: its scripts never run and its links lead nowhere
 * outside the frame. Its ground is white and it has no border, whatever the
 * theme, because such a document is written for white paper; a document that
 * asks for a dark ground of its own gets it (HtmlFrame.md).
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

/** Design px, as `Box`'s `width` (dp on native), or a percentage of the parent. */
export type HtmlFrameSize = number | `${number}%`;

export interface HtmlFrameBaseProps {
  /** The whole document, `<!doctype html>` to `</html>`. */
  html: string;
  /** What the document is, in the host's words: the frame's accessible name. */
  title: string;
  /** Default `100%`. Never wider than the parent, whatever is asked. */
  width?: HtmlFrameSize;
  /** The document scrolls inside it. A percentage needs a parent with a height of its own. */
  height: HtmlFrameSize;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
