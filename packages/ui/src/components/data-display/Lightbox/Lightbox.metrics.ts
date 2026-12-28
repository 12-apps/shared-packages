/**
 * The viewer's numbers, in design px: the web draws them through the type
 * scale and React Native as dp, so the two cannot drift apart.
 */
import type { LightboxBaseProps } from './Lightbox.base';

export const LIGHTBOX_DEFAULTS = {
  isOpen: false,
  items: [],
  startIndex: 0,
  showControls: true,
  showCaptions: true,
  loop: false,
  autoplay: false,
  thumbnails: false,
  zoomable: true,
} satisfies Partial<LightboxBaseProps>;

export const ZOOM = { min: 0.5, max: 5, step: 1.2 } as const;

export const DEFAULT_AUTOPLAY_INTERVAL_MS = 4000;

/** How far a finger must travel to count as a swipe. */
export const SWIPE_DISTANCE = 50;

/** How opaque each dark ground is over the photo. */
export const SCRIM_ALPHA = { backdrop: 0.9, control: 0.5, strong: 0.7 } as const;

/** The light laid over a dark ground: a disabled arrow's glyph, a video's thumbnail. */
export const SHEEN_ALPHA = { disabled: 0.3, videoThumbnail: 0.1 } as const;

/** From the screen's edge to the controls, the caption and the filmstrip. */
export const EDGE = 16;

/** The counter: under the close button. */
export const COUNTER = { top: 70, fontSize: 14, paddingY: 4, paddingX: 8 } as const;

/** The caption's distance from the bottom when the filmstrip is under it. */
export const CAPTION_OVER_STRIP = 120;

/** One filmstrip frame. */
export const THUMBNAIL = { width: 60, height: 40, border: 2, glyph: 16 } as const;

/** One zoom step's movement, in ms. */
export const ZOOM_MS = 200;

/** The icon buttons, MUI's `IconButton` around a 24 glyph, and the gap between two. */
export const CONTROL = { size: 40, gap: 8 } as const;

/** The photo at 1x fits in this share of the screen. */
export const PHOTO_BOX = { width: '90%', height: '80%' } as const;

/** The caption's and the filmstrip's room, and their corners. */
export const PANEL = { captionPadding: 16, captionMaxWidth: '80%', stripPadding: 8, stripGap: 8, stripMaxWidth: '90%', radius: 8, thumbnailRadius: 4 } as const;
