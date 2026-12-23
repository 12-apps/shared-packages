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

import type { BoxPx } from '../../layout/Box/box-px';

/**
 * Design px, as `Box`'s `width` (dp on native), a percentage of the parent, or
 * `'px(390)'`: that very px at any text size, for a screen the document is tried at.
 */
export type HtmlFrameSize = number | `${number}%` | BoxPx;

export interface HtmlFrameBaseProps {
  /** The whole document, `<!doctype html>` to `</html>`. */
  html: string;
  /** What the document is, in the host's words: the frame's accessible name. */
  title: string;
  /** Default `100%`. */
  width?: HtmlFrameSize;
  /**
   * The widest it is drawn, none by default. `100%` keeps a fixed `width` inside
   * a narrower parent; give it only where the parent has a width of its own
   * (HtmlFrame.md).
   */
  maxWidth?: HtmlFrameSize;
  /** The document scrolls inside it. A percentage needs a parent with a height of its own. */
  height: HtmlFrameSize;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
