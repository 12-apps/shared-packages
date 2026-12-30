# @12-apps/media-player

A muted, looping, self-healing media slot for a screen nobody touches: a signage
display, a kiosk, a menu board. It shows an image, an uploaded video or a YouTube
video for as long as the **host** says (the host owns the slide timer), and tells
the host once if a source cannot be shown, so the host can fall back.

## Entry points

| import | what it holds |
|---|---|
| `@12-apps/media-player` | `guardVideo`, the framework-free failure guard, `parseYouTubeUrl`, and the types. No React, no DOM access at import. |
| `@12-apps/media-player/youtube-url` | `parseYouTubeUrl` alone. Nothing it loads names `document`, `window` or `navigator`, so a module that also runs outside a browser (a native app, a server) can import it. |
| `@12-apps/media-player/react` | `MediaSlot`, the component, and its prop types, for the web and React Native. It draws only with `@12-apps/ui/media/MediaStage`: `react` and `@12-apps/ui` are optional peers, and a React Native host adds `react-native-webview`. `@12-apps/ui` is at the version this package's peer range names or newer (the release writes the number); one without `./media/MediaStage` is too old. |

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
| `kind` | `'video'`, `'image'` or `'youtube'`. The props are a union on `kind`. |
| `src` | `video` and `image` only: the media URL. A new value is a new source with its own verdict. |
| `videoId` | `youtube` only: the 11-character video id (see `parseYouTubeUrl`). A new value is a new source. |
| `poster` | a still of the media. A `youtube` slot defaults to the video's own thumbnail (`i.ytimg.com`), in the video's shape when YouTube has one and 16:9 when not; `poster=""` shows none. Shown before the first frame and after a failure, and the source of a video's blurred copy. An image shows it while it loads (after a 200 ms grace, so a fast load shows none) and after a failure. **A host should always pass a poster**: without one a slow or failed slide is plain black. |
| `fit` | `'contain-on-blur'` or `'cover'`. |
| `stallSeconds` | required, for every kind: seconds without playback progress (a video or a YouTube video) or without the image loading (an image) before the slide is a stall. No default: the right number depends on the host's network. |
| `onFail` | `(reason: MediaFailReason) => void`; the reasons are in the table below. |
| `onShown` | `youtube` only: `(shown: boolean) => void`. The video is on screen with clean frames, or (at the end of each pass, or when its picture stands still for more than 1.5 s) no longer is and the poster shows. A new `videoId` or an unmount says nothing. An attempt starts not shown and does not say so; a failure is told by `onFail` only. |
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
first. An attempt is a mount, or a change of `src`, `videoId` or `kind`; nothing else (a new
`onFail`, `stallSeconds`, `fit`, `poster`) starts one or restarts the video:

| reason | when |
|---|---|
| `error` | an empty `src`, the element's `error` event (a broken or unreachable `src`; an `error` event with `video.error` null is a failed poster on Chromium 90, never a source failure), a `play()` rejected with `NotSupportedError` (the same fact, and the engine may deliver either first), or an image's load error |
| `stall` | a video: no `timeupdate` progress for `stallSeconds`; an image: not loaded within `stallSeconds`. Counted from the moment the source is attached (a stream that never starts stalls too). A loop wrap (`seeked`) counts as progress, so a one-frame clip or one shorter than the `timeupdate` cadence is not a stall. Time while the page is hidden is not counted |
| `play-rejected` | `play()` rejected for any reason but an `AbortError` or `NotSupportedError` (autoplay policy, for example) |
| `offline` | `youtube` only: the IFrame API script did not load, or the player did not become ready, within `stallSeconds`. The device has no route to YouTube |
| `invalid` | `youtube` only: error 2 (a malformed id), or an id that is not 11 characters of `A-Z a-z 0-9 _ -` |
| `unavailable` | `youtube` only: error 100 (the video was removed or is private) |
| `embed-blocked` | `youtube` only: errors 101 and 150 (the owner does not allow embedding) |

A `youtube` slot's `stall` is a ready player whose playhead did not move for
`stallSeconds`, and any other `onError` code (5, an HTML5 player error) is `error`.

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
- The union of reasons grows: a host's `switch` needs a default branch.
- Unmount while `play()` is pending: the release rejects it with an `AbortError`,
  which is not a failure, and the release itself never calls `onFail`.
- `StrictMode`'s double mount releases the first guard silently and starts a second.

## Old engines

Built for the TV box's Chrome 90: it sizes from the slot's own box (percentages
only), uses no container queries, no `cq*` units, no `aspect-ratio` and no
`inset`, and ships compiled for that target.

## YouTube

```tsx
import { parseYouTubeUrl } from '@12-apps/media-player/youtube-url';

const videoId = parseYouTubeUrl(pastedUrl); // the id, or null
{videoId !== null && <MediaSlot kind="youtube" videoId={videoId} fit="cover" stallSeconds={10} onFail={fallBack} />}
```

The slot uses the YouTube IFrame Player API on the privacy-enhanced host. The
player is muted, has no controls, no keyboard, no fullscreen button, no
annotations, no captions (the captions module is unloaded at every start, because the player loads it back on each pass), no related videos
from other channels, plays inline on a phone, takes no clicks and no focus, and
loops through a one-video playlist so the end screen never shows (if the player
does send an ended state, the slot also seeks to 0 and plays again). Same `contain-on-blur` and `cover` fits as
the other kinds, with the poster as the blurred fill.

- **The poster stays until the picture is clean, after every start and every pass.**
  YouTube draws its own title bar, channel, "more videos" and a pause button for
  3 to 4 s after every start and every restart, even with `controls: 0` (measured
  on real videos). The poster covers the player for 4.5 s after each of them, so
  the viewer never sees them. Those 4.5 s are of moving picture: a player that buffers
  does not use them up. A picture that stands still for 1.5 s, buffering or not, gives its place to the
  poster until 4.5 s after it moves again; a shorter hiccup leaves the player where it is. The real player loops with no `ended` state (it sends
  unstarted, buffering, the playhead back to 0, then playing), and its wrap shows a
  black frame with a spinner first: so the poster goes up in the last second of each
  pass, before the wrap, and the video comes back 4.5 s after the restart. A YouTube
  slot therefore shows its poster for the first 5 or so seconds and for about 5.5 s
  of every pass (measured on a 19 s video: the picture is visible about 14 s of
  every 20 s): pass a good poster, or accept the thumbnail.
  `onShown` tells the host each change, so a host that wants a slide to open on a moving
  picture mounts the slot out of sight beforehand (transparent, not `visibility: hidden`,
  which the player's own overrides) and brings it into sight, in the same place in the
  page, once it says `true`. A slot that is mounted again, or moved in the page, starts over. A video that is not
  longer than about 5.5 s would never be shown (the poster is always up, no failure
  is reported): for a short loop, use an uploaded file with `kind="video"`, which has
  no title bar. A video longer than the slide is cut by the host's rotation before
  it reaches a restart, so it shows one clean stretch and no wrap.
- **A live stream has no pass.** Its reported duration is real but does not end it, and
  its playhead goes past it. The poster that goes up before a wrap therefore comes down
  again when no wrap follows within 5 s (or at once, when the playhead is clearly past the
  duration), and the video is shown 4.5 s later: once for a fixed duration, about 10 s of poster at
  most, never for good. A duration that moves with the playhead can repeat this, each time
  no longer than that.
- **The frame has the video's shape.** YouTube draws black bars around a video whose
  shape is not the frame's, inside the frame. With no `poster` of the host's, the slot draws
  the 16:9 thumbnail and asks for the video's thumbnail in its own shape. When that one loads it
  takes the thumbnail's place and gives the frame its shape, so a vertical video
  stands whole over its blurred copy with no black beside it. It may come late: only its absence
  (a load that fails, or the grey 120x90 picture YouTube sends in its place; YouTube does not document that
  address) or the first clean frame ends the wait, and then the 16:9 thumbnail and frame stay. With a poster of the
  host's, or `poster=""`, the frame is 16:9. The shape is the thumbnail's: a 4:3 video that
  YouTube draws a 16:9 thumbnail for keeps its black sides. The frame is sized from the slot's measured box (no
  `aspect-ratio` on Chrome 90): `contain` fits it whole, `cover` fills the slot
  and crops. Learning the shape resizes the frame and never restarts the player; once the video is on screen its frame stays as it is.
- **A host's own `window.YT` and `onYouTubeIframeAPIReady` are kept.** The script is
  loaded once for every slot; if the host already loaded the API (or has its own
  script tag) no second one is added, and the host's ready callback is chained and
  restored. A load that fails, or dies half way (the second file YouTube's script adds never arrives), is cleaned up: its tags, a dead tag of the host's included, and the
  loader's `YT.loading` mark are removed, so the next attempt asks YouTube again with no page reload. A `window.YT` that is ready, or a load of the host's that is still under way, is left alone while it runs. A load that has not settled after 60 s is taken as dead and cleaned up, a host's slow tag included.
- Error 2, 5, 100, 101 and 150 each fire `onFail` once; the script not loading is
  `offline`; no progress is `stall`. A source change, an unmount or a failure
  destroys the player (no iframe, no sound, no player polling is left; a shared API request still loading ends within 60 s), and a late event
  of an old player is dropped.

### What the host must allow, and the trade-offs

The package calls these URLs, and a host with a Content-Security-Policy must allow them:

| URL | what | CSP directive |
|---|---|---|
| `https://www.youtube.com/iframe_api` | the IFrame Player API script (it then loads a player script from `https://www.youtube.com/s/player/…`) | `script-src https://www.youtube.com` |
| `https://www.youtube-nocookie.com/embed/<id>` | the player's frame | `frame-src https://www.youtube-nocookie.com` |
| `https://i.ytimg.com/vi/<id>/mqdefault.jpg` and `…/oar2.jpg`, both for each attempt | the default poster and blurred fill, and the video's shape (not used when the host passes a poster) | `img-src https://i.ytimg.com` |

- **YouTube needs a connection.** There is no offline mode and no cache: a device
  with no route to YouTube gets `offline` at once when the script is refused or errors, and after `stallSeconds` when the frame is refused or nothing answers (the guard has no signal for a refused frame).
- **A stalled network shows YouTube's own screen.** When the network stalls mid-play, YouTube's title, "More videos", logo and spinner can show over the frozen picture until it plays again or the stall window ends. The package does not hide the frame while the player buffers.
- **Ads and branding.** The package cannot turn them off. A monetised video can
  show ads, and YouTube branding (a logo, the watermark) may appear in the frame.
  Prefer videos the host owns, and know that a looping ad is YouTube's choice.
- A video whose owner disallows embedding fails as `embed-blocked`. A device or a
  CSP that blocks the scripts or the frame ends as `offline` (the player never
  becomes ready), so a `frame-src` or `script-src` mistake looks like that.
- **Privacy.** The player's frame is on the privacy-enhanced host, but the API script
  comes from `www.youtube.com`, whose answer sets cookies (`YSC`,
  `VISITOR_INFO1_LIVE`) on `.youtube.com`. A host with a consent rule must cover that
  request.

### `parseYouTubeUrl(input)`

Exported by `@12-apps/media-player/youtube-url` and by the main entry: the same function.

Returns the video id or `null`. Accepts `https` URLs on `youtube.com`,
`www.youtube.com`, `m.youtube.com` (`/watch?v=<id>`, `/shorts/<id>`, `/embed/<id>`,
`/live/<id>`) and `youtu.be/<id>`. Refuses a non-YouTube host, `http`, a URL with
credentials or a port, a playlist-only URL, an id that is not 11 characters of
`A-Z a-z 0-9 _ -`, `/embed/videoseries` and `/embed/live_stream` (a playlist and a
channel's live, 11 characters each but no video), and anything that is not a string.
