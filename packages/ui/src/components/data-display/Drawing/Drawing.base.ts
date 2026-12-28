/**
 * AN SVG DOCUMENT DRAWN FROM ITS TEXT, BY BOTH RENDERERS.
 *
 * The web puts the text in an `<img>` as a data URI, so nothing in it reaches
 * the page's DOM and no script in it runs; a device draws it with
 * `react-native-svg`. This file imports neither MUI nor react-native: it is in
 * both declaration outputs.
 */
export interface DrawingBaseProps {
  /** The SVG document's text, from `<svg` to `</svg>`. A prolog before it is ignored. */
  svg: string;
  /** The box width in px. The document's `viewBox` scales to it. */
  width: number;
  /** The box height in px. */
  height: number;
  /**
   * What the drawing shows, read by a screen reader. Left out (or empty), the
   * drawing is decorative and hidden from assistive technology.
   */
  label?: string;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}

export const DRAWING_TEST_ID = 'drawing';
