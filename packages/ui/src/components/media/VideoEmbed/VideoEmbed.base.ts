/**
 * THE VIDEO EMBED BOTH RENDERERS DRAW.
 *
 * A provider's own player in a 16:9 box, with sound, controls and captions,
 * for a video a person chose to watch. (A muted, looping screen nobody touches
 * is `@12-apps/media-player`'s job.)
 *
 * This file imports no MUI and no react-native: it is in both declaration
 * outputs.
 */

/** Who hosts the video. */
export type VideoProvider = 'youtube';

/**
 * Why the video did not play:
 *
 * - `offline`: the device has no connection, or the player stayed silent for 20 s;
 * - `invalid`: the id is not one the provider can have;
 * - `unavailable`: the player says the video was removed or is private;
 * - `embed-blocked`: the player may not show it here. Its owner forbids other
 *   sites, or the video does not exist: YouTube answers both the same way;
 * - `error`: the player failed for any other reason.
 */
export type VideoFailReason = 'offline' | 'invalid' | 'unavailable' | 'embed-blocked' | 'error';

export interface VideoEmbedBaseProps {
  provider: VideoProvider;
  /** The provider's id of the video. A new id, `autoPlay` or `captionLanguage` reloads the player: a new attempt. */
  videoId: string;
  /** What the video is, in the host's words: the player's accessible name. */
  title: string;
  /**
   * Start playing as it mounts, for a player mounted by a press: on the web the
   * player then also takes the keyboard focus the pressed control leaves behind.
   * Default `false`.
   */
  autoPlay?: boolean;
  /** Show captions in this language (`en`, `pt`) when the video has them. Left unset, the viewer's own setting. */
  captionLanguage?: string;
  /**
   * The video cannot play: at most once per attempt. The component draws no
   * message, so the host replaces it with its own; mounting it again retries.
   */
  onError?: (reason: VideoFailReason) => void;
  /** The player answered: at most once per attempt, never after `onError`. */
  onReady?: () => void;
  testID?: string;
  dataTestId?: string;
  'data-testid'?: string;
}
