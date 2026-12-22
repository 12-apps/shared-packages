/**
 * Why a source was given up on. The union may grow (a later version can add
 * one), so a host's `switch` needs a default branch. The host maps each to its
 * own fallback (skip the slide, show the next one, log it):
 *
 * - `error`: the element reported a media error (a broken or unreachable
 *   `src`, an undecodable stream, a `play()` rejected with `NotSupportedError`),
 *   or an image failed to load.
 * - `stall`: no sign of life for the host's N seconds, counted from the moment
 *   the source was attached: no `timeupdate` progress for a video (a stream that
 *   never starts stalls too), no load for an image.
 * - `play-rejected`: `play()` was refused (autoplay policy). An `AbortError` is never this: it is what an interrupted `play()`
 *   (a release, a new source) rejects with, and that is not a failure.
 *
 * The YouTube kind adds four, and also uses `error` and `stall`:
 *
 * - `offline`: YouTube could not be reached: the IFrame API script did not load,
 *   or the player never became ready, within the stall budget.
 * - `invalid`: the id is not a video id (player error 2, or an id that is not 11
 *   characters).
 * - `unavailable`: the video was removed or is private (player error 100).
 * - `embed-blocked`: the owner does not allow it to be embedded (player errors
 *   101 and 150).
 * - `error`, for YouTube: the player's HTML5 error (5), or any code not listed.
 * - `stall`, for YouTube: the playhead has not moved for the budget.
 */
export type MediaFailReason =
  | 'error'
  | 'stall'
  | 'play-rejected'
  | 'offline'
  | 'invalid'
  | 'unavailable'
  | 'embed-blocked';

/**
 * How the media sits in the slot.
 *
 * - `contain-on-blur`: the whole picture, never cropped, centred over a
 *   blurred, darkened copy of itself that fills the slot.
 * - `cover`: the picture fills the slot and the overflow is cropped.
 */
export type MediaFit = 'contain-on-blur' | 'cover';

/**
 * The kinds of media a slot draws. A union on purpose: a later kind joins it, and `MediaSlotProps` is a discriminated union on
 * this field, so a host's `switch` on it stays exhaustive.
 */
export type MediaKind = 'image' | 'video' | 'youtube';
