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
| `poster` | a still of the media. Shown before the first frame and after a failure, and the source of a video's blurred copy. |
| `fit` | `'contain-on-blur'` or `'cover'`. |
| `stallSeconds` | video only, required: seconds without playback progress before the video is a stall. No default: the right number depends on the host's network. |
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

`onFail(reason)` is called **at most once per source**, with the reason that came
first:

| reason | when |
|---|---|
| `error` | the element's `error` event (a broken or unreachable `src`), or an image's load error |
| `stall` | no `timeupdate` progress for `stallSeconds`, counted from the moment the source is attached (a stream that never starts stalls too) |
| `play-rejected` | `play()` rejected for any reason but an `AbortError` |

Then the slot has already stopped and released the video, shows the **poster**, or
nothing when there is none, and **never retries**: the host decides what comes next.

- Two signals together: the first wins; the guard is done and drops the rest.
- A new `src` after a failure is a new source: it plays, and has its own verdict.
  The same `src` again after another source's verdict is a new attempt.
- Unmount while `play()` is pending: the release rejects it with an `AbortError`,
  which is not a failure, and the release itself never calls `onFail`.
- `StrictMode`'s double mount releases the first guard silently and starts a second.

## Old engines

Built for the TV box's Chrome 90: it sizes from the slot's own box (percentages
only), uses no container queries, no `cq*` units, no `aspect-ratio` and no
`inset`, and ships compiled for that target.

## Not in this package

The YouTube mode is a later kind on the same slot. It is not here.
