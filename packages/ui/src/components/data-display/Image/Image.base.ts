/**
 * THE IMAGE BOTH RENDERERS DRAW.
 *
 * A screen that shows a picture imports this entry instead of writing `<img>`,
 * so the same screen runs on the web (`<img>`) and on a device
 * (`react-native`'s `Image`). The props are neutral: no style, no class.
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

/** How the picture fills its box, as CSS `object-fit` names it. */
export type ImageFit = 'cover' | 'contain' | 'fill' | 'none';

/** The corner radius: a theme step, a circle, or none. */
export type ImageRadius = 'none' | 'sm' | 'md' | 'lg' | 'full';

/** When the picture is fetched. */
export type ImageLoading = 'lazy' | 'eager';

export interface ImageBaseProps {
  /** The picture's URL. */
  src: string;
  /**
   * What the picture shows, read by a screen reader. An empty string marks it
   * decorative: it is hidden from assistive technology.
   */
  alt: string;
  /** The box width in px. Left unset, the picture's own width (web) or its parent's (native). */
  width?: number;
  /** The box height in px. */
  height?: number;
  /** Width over height, used when only one side is set. */
  aspectRatio?: number;
  /**
   * The widest the picture is drawn, in px, when no `width` is set: a picture
   * wider than this is scaled down, keeping its shape; a narrower one keeps
   * its own size and is never enlarged.
   */
  maxWidth?: number;
  /** The tallest the picture is drawn, in px, when no `height` is set, as `maxWidth`. */
  maxHeight?: number;
  /** How the picture fills the box. Default `cover`. */
  fit?: ImageFit;
  /** The corner radius. Default `none`. */
  radius?: ImageRadius;
  /**
   * When the picture is fetched. `lazy` (default) waits until it is near the
   * screen and decodes it off the main thread; `eager` fetches it at once, for
   * a picture whose address is short-lived (a file just picked). A device
   * always loads when the component mounts.
   */
  loading?: ImageLoading;
  /**
   * The picture sits in a line of text, on its baseline, as a word does,
   * instead of taking a line of its own. A device has no inline layout: it is
   * drawn as a box either way.
   */
  inline?: boolean;
  /** Called once the picture has loaded. */
  onLoad?: () => void;
  /** Called when the picture failed to load. */
  onError?: () => void;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
