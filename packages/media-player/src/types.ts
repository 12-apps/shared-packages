/**
 * Why a source was given up on. Three today; the union may grow (a later version
 * can add one, such as an offline reason), so a host's `switch` needs a default
 * branch. The host maps each
 * to its own fallback (skip the slide, show the next one, log it):
 *
 * - `error`: the element reported a media error (a broken or unreachable
 *   `src`, an undecodable stream, a `play()` rejected with `NotSupportedError`),
 *   or an image failed to load.
 * - `stall`: no sign of life for the host's N seconds, counted from the moment
 *   the source was attached: no `timeupdate` progress for a video (a stream that
 *   never starts stalls too), no load for an image.
 * - `play-rejected`: `play()` was refused (autoplay policy). An `AbortError` is never this: it is what an interrupted `play()`
 *   (a release, a new source) rejects with, and that is not a failure.
 */
export type MediaFailReason = 'error' | 'stall' | 'play-rejected';

/**
 * How the media sits in the slot.
 *
 * - `contain-on-blur`: the whole picture, never cropped, centred over a
 *   blurred, darkened copy of itself that fills the slot.
 * - `cover`: the picture fills the slot and the overflow is cropped.
 */
export type MediaFit = 'contain-on-blur' | 'cover';

/**
 * The kinds of media a slot draws. A union on purpose: a later kind (a hosted
 * player, for example) joins it, and `MediaSlotProps` is a discriminated union on
 * this field, so a host's `switch` on it stays exhaustive.
 */
export type MediaKind = 'image' | 'video';
