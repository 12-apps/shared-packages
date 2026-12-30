import type { ReactNode } from 'react';

import type { TestIdProps } from '../../../platform/test-id';

/**
 * THE MEDIA STAGE BOTH RENDERERS DRAW: the pieces of a display nobody touches (a
 * screen in a shop, a kiosk, a menu board). A black box the host sizes, and three
 * muted things to put in it: a still, a looping video and a provider's player.
 * (A video a person chose to watch is `media/VideoEmbed`.)
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

/** How the picture sits in its box: whole, or filling it with the overflow cropped. */
export type StageFit = 'contain' | 'cover';

/** A picture's own width and height, in any unit: only their ratio is read. */
export interface StageShape {
  width: number;
  height: number;
}

/** Who hosts an embedded video. */
export type StageProvider = 'youtube';

/**
 * Why a source was given up on. A later version may add one, so a host's
 * `switch` keeps a default branch.
 *
 * - `error`: the file is broken or unreachable, or the player failed;
 * - `stall`: no sign of life for `stallSeconds`;
 * - `play-rejected`: the engine refused to start the video (its autoplay policy);
 * - `offline`: the provider could not be reached;
 * - `invalid`: the id is not one the provider can have;
 * - `unavailable`: the video was removed or is private;
 * - `embed-blocked`: its owner does not allow it outside the provider's site.
 */
export type StageFailReason = 'error' | 'stall' | 'play-rejected' | 'offline' | 'invalid' | 'unavailable' | 'embed-blocked';

/** `data-*` attributes the web puts on the element; a device has nowhere to put them. */
export interface StageDataProps {
  [attribute: `data-${string}`]: string | undefined;
}

export interface MediaStageBaseProps extends TestIdProps, StageDataProps {
  children?: ReactNode;
}

interface StageMediaProps extends TestIdProps, StageDataProps {
  fit: StageFit;
  /** What the picture shows, in the host's words. Left out, or empty, it is decorative. */
  alt?: string;
}

export interface StageImageBaseProps extends StageMediaProps {
  /** The image's address. A new one is a new attempt. An empty one fails at once. */
  src: string;
  /** Keep the image loaded and out of sight. Default `false`. */
  hidden?: boolean;
  /**
   * `plain` (the default) draws the image. `backdrop` draws it blurred, darkened
   * and covering, as the ground behind another picture; it is always decorative
   * and `fit` does not change it.
   */
  treatment?: 'plain' | 'backdrop';
  /** Seconds the image may take to load before it is a `stall`. Left out, it may take any time. */
  stallSeconds?: number;
  /** It is drawn. `shape` is the picture's own size, or `null` when the engine does not know it (an SVG with none). */
  onLoad?: (shape: StageShape | null) => void;
  /** At most once per attempt. A failed image is out of sight already. */
  onFail?: (reason: StageFailReason) => void;
}

export interface StageVideoBaseProps extends StageMediaProps {
  /** The video file's address. A new one is a new attempt. */
  src: string;
  /** A still, shown before the first frame and after a failure. */
  poster?: string;
  /** Seconds without playback progress before the video is a `stall`. */
  stallSeconds: number;
  /** At most once per attempt, after the video was stopped and released. */
  onFail?: (reason: StageFailReason) => void;
}

export interface StageEmbedBaseProps extends StageMediaProps {
  provider: StageProvider;
  /** The provider's id of the video. A new one is a new attempt. */
  videoId: string;
  /**
   * The video's own shape. The provider letterboxes a video in a frame of any
   * other shape, inside the frame, where the host cannot reach. Left out, or not a
   * real one, it is 16:9. A new one resizes the frame and restarts nothing.
   */
  shape?: StageShape;
  /** Seconds without progress before the video is a `stall`, or `offline` when the player never answered. */
  stallSeconds: number;
  /** At most once per attempt, after the player was destroyed. */
  onFail?: (reason: StageFailReason) => void;
  /**
   * The player came into sight, or went out of it. It is out of sight whenever it
   * has no clean frame to show, so the host draws a still under it. A failure is
   * told by `onFail` only: no `onShown(false)` comes with it.
   */
  onShown?: (shown: boolean) => void;
}
