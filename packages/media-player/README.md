# @12-apps/media-player

A muted, looping, self-healing media slot for a screen nobody touches: a signage
display, a kiosk, a menu board. It shows an image or an uploaded video for as long
as the **host** says (the host owns the slide timer), and tells the host once if a
source cannot be shown, so the host can fall back.

## Entry points

| import | what it holds |
|---|---|
| `@12-apps/media-player` | `guardVideo`, the framework-free failure guard, and the types. No React, no DOM access at import. |
| `@12-apps/media-player/react` | `MediaSlot`, the component, and its prop types. `react` is an optional peer. |

## Use

```tsx
import { MediaSlot } from '@12-apps/media-player/react';

// The parent gives the slot its size; the slot fills it.
<div style={{ width: '100%', height: '100%' }}>
  <MediaSlot
    kind="video"
    src={slide.videoUrl}
    poster={slide.posterUrl}
    fit="contain-on-blur"
    stallSeconds={8}
    onFail={(reason) => skipSlide(slide.id, reason)}
  />
</div>
```

The slot plays until it is unmounted. Unmounting stops the video and releases the
element (`src` cleared). The host's timer ends a slide; a video shorter than its
slide starts again from the beginning.

### Props

| prop | |
|---|---|
| `kind` | `'video'` or `'image'`. A union, so a later kind adds a member. |
| `src` | the media URL. A new value is a new source with its own verdict. |
| `poster` | a still of the media. Shown before the first frame and after a failure, and the source of a video's blurred copy. An image shows it while it loads (after a 200 ms grace, so a fast load shows none) and after a failure. **A host should always pass a poster**: without one a slow or failed slide is plain black. |
| `fit` | `'contain-on-blur'` or `'cover'`. |
| `stallSeconds` | required, for both kinds: seconds without playback progress (a video) or without the image loading (an image) before the slide is a stall. No default: the right number depends on the host's network. |
| `onFail` | `(reason: 'error' \| 'stall' \| 'play-rejected') => void`. |
| `alt` | what the picture shows, in the host's words; empty is decorative. The package carries no copy. |
| `dataTestId` | default `media-slot`. |

## Fit

- `contain-on-blur`: the whole picture, never cropped, centred over a blurred,
  darkened copy of itself that fills the slot.
- `cover`: the picture fills the slot; the overflow is cropped.

### How the blurred copy is made, and why

For an **image** the copy is the same image (the browser decodes it once). For a
**video** the copy is made from the **poster**, never from a second `<video>`:
a second decoding video doubles the decoder, the memory and the bandwidth on a TV
box, and the blur hides nothing a poster does not give (a blurred still of the
same media has the same colours). So a video wants a `poster`; without one it has a
plain dark ground behind it.

The copy is also drawn at a quarter of the slot's size and scaled up (a sixteenth
of the pixels to blur), then darkened with `brightness`. Plain `filter: blur()`,
no `backdrop-filter`.

## Failure

`onFail(reason)` is called **at most once per attempt**, with the reason that came
first. An attempt is a mount, or a change of `src` or `kind`; nothing else (a new
`onFail`, `stallSeconds`, `fit`, `poster`) starts one or restarts the video:

| reason | when |
|---|---|
| `error` | an empty `src`, the element's `error` event (a broken or unreachable `src`; an `error` event with `video.error` null is a failed poster on Chromium 90, never a source failure), a `play()` rejected with `NotSupportedError` (the same fact, and the engine may deliver either first), or an image's load error |
| `stall` | a video: no `timeupdate` progress for `stallSeconds`; an image: not loaded within `stallSeconds`. Counted from the moment the source is attached (a stream that never starts stalls too). A loop wrap (`seeked`) counts as progress, so a one-frame clip or one shorter than the `timeupdate` cadence is not a stall. Time while the page is hidden is not counted |
| `play-rejected` | `play()` rejected for any reason but an `AbortError` or `NotSupportedError` (autoplay policy, for example) |

Then the slot has already stopped and released the video, shows the **poster**, or
nothing when there is none, and **never retries**: the host decides what comes next.

- Server rendering: an image, poster or blurred copy that failed before the page hydrated (its `error` event is gone) is recognised when the slot mounts: the image reports `error` at once, the others are removed. An image that is complete with a natural width of 0 counts as failed in that case (a 0x0 SVG does; an SVG without a size draws normally, measured on Chromium 90 and 158).
- A failed poster is never a source failure. It is dropped on its own (a broken `<img>` is removed) and the video plays on.
- An image that has not loaded within `stallSeconds` is a `stall`, once, with the same range and hidden-page rules as a video.
- Nothing broken is ever visible: a failed `<img>` (the image, its poster or the blurred copy) is hidden or removed, never the broken-image icon, the alt text or a grey frame. With no poster a failed slot is black.
- A source change leaves nothing of the old slide: the media, the poster and the blur are new nodes. In between, a video shows black (or its new poster), an image shows nothing until the grace, then its poster.
- Two signals together: the first wins; the guard is done and drops the rest.
- A new `src` (or `kind`) after a failure is a new attempt: it plays, and has its
  own verdict. So is returning to a source that failed earlier (a, b, a). The same
  `src` re-rendered after its own failure is the same attempt: it stays failed.
- A verdict of an old attempt is dropped; it never reaches the new slide's `onFail`.
- Hidden page: Chrome pauses a background video, so the stall timer is off while
  `document.visibilityState` is `hidden`. When the page is visible again the
  guard calls `play()` if the video is paused and counts a full window afresh.
- `stallSeconds` range: a finite number of 1 or more. A smaller positive number
  counts as 1 (a clip's `timeupdate` comes every 250 ms or so); above about 24
  days (2147483 s) it counts as 2147483. `0`, a negative, `NaN` or `Infinity` turns
  the stall signal off (`error` and `play-rejected` still report).
- The union of reasons grows (a later version may add one, such as an offline
  reason): a host's `switch` needs a default branch.
- Unmount while `play()` is pending: the release rejects it with an `AbortError`,
  which is not a failure, and the release itself never calls `onFail`.
- `StrictMode`'s double mount releases the first guard silently and starts a second.

## Old engines

Built for the TV box's Chrome 90: it sizes from the slot's own box (percentages
only), uses no container queries, no `cq*` units, no `aspect-ratio` and no
`inset`, and ships compiled for that target.

## Not in this package

The YouTube mode is a later kind on the same slot. It is not here.
