# MediaStage

The pieces of a display nobody touches: a screen in a shop, a kiosk, a menu
board. `MediaStage` is a black box that fills its parent and crops what is in
it. Three muted things go inside, each with a verdict of its own:

| piece | what it draws |
|---|---|
| `StageImage` | a still, or the blurred, darkened ground behind one (`treatment="backdrop"`) |
| `StageVideo` | a video file, looping, with no controls |
| `StageEmbed` | a provider's player (YouTube), looping, with none of the provider's own drawing in sight |

For a video a person chose to watch, use `VideoEmbed`. For a whole slide (fit,
poster, blurred ground, one failure signal), use `@12-apps/media-player`, which
is built from these.

```tsx
import { MediaStage, StageImage, StageVideo } from '@12-apps/ui/media/MediaStage';

<MediaStage>
  <StageImage src={still} fit="contain" treatment="backdrop" />
  <StageVideo src={clip} poster={still} fit="contain" stallSeconds={10} onFail={skip} />
</MediaStage>
```

Give the stage's parent a size. Children are drawn in order, the last on top.

## Props

Every piece takes `dataTestId`. On the web, `data-*` attributes go onto the
element.

| prop | pieces | |
|---|---|---|
| `fit` | all three | `'contain'` shows the whole picture; `'cover'` fills the stage and crops. |
| `alt` | all three | What the picture shows, in the host's words. Left out, it is decorative. |
| `src` | image, video | The address. Empty is an `error` at once. |
| `provider`, `videoId` | embed | `'youtube'` and its 11-character id. |
| `shape` | embed | `{ width, height }`: the video's own shape, in any unit. The frame takes it. Left out, or not a real one (past 10 to 1 counts as that), it is 16:9. A new one resizes the frame and restarts nothing. |
| `stallSeconds` | all three | Seconds with no sign of life before a `stall`. Optional for an image: left out, it may take any time. A finite number of 1 or more; a smaller one counts as 1, and `0` turns it off. Time while nobody can see the screen is not counted. |
| `onFail` | all three | `(reason) => void`, at most once per attempt, after the media was released. |
| `poster` | video | A still for before the first frame and after a failure. |
| `hidden` | image | Keep it loaded and out of sight. |
| `treatment` | image | `'plain'` or `'backdrop'`. |
| `onLoad` | image | `(shape) => void`: it is drawn, and this is its own size, or `null` when the engine does not know it. |
| `onShown` | embed | `(shown) => void`: the player came into sight or went out of it. Draw a still under it. |

One attempt is one `src` or `videoId`. A new one starts another; no other prop
restarts anything.

## Why it failed

| reason | when |
|---|---|
| `error` | A broken or unreachable source, or any other error of the player. |
| `stall` | No sign of life for `stallSeconds`. |
| `play-rejected` | The engine refused to start the video (its autoplay policy). |
| `offline` | Embed only: the player did not load, or never answered. |
| `invalid` | Embed only: not an id the provider can have. |
| `unavailable` | Embed only: removed or private. |
| `embed-blocked` | Embed only: its owner does not allow it, or it does not exist. |

A failed piece is out of sight already (a video keeps its poster). It never
retries.

## The player is out of sight for a few seconds

YouTube draws its title bar and buttons for 3 to 4 s after every start, with
controls off too, and a black frame at each loop. `StageEmbed` stays out of
sight for 4.5 s of moving picture after a start, during the last second of a pass,
and while its picture stands still for more than 1.5 s (a short hiccup leaves it),
and says so through `onShown`. A failure is told by `onFail` only: a player that fails while it
shows goes out of sight with no `onShown(false)`.

## The player's frame has the video's shape

YouTube draws black bars around a video whose shape is not the frame's, inside
the frame, where no style reaches. So give `StageEmbed` the video's `shape`: a
vertical video then has a vertical frame, and what is behind it meets its edges.

## One decoder

A blurred ground behind a video is a `StageImage` of its poster, never a second
video: a second one doubles the decoder, the memory and the bandwidth of a small
box. The backdrop is drawn at a quarter of the stage's size and scaled up.

## What the host must allow

`StageEmbed` loads `https://www.youtube.com/iframe_api` (`script-src`) and frames
`https://www.youtube-nocookie.com` (`frame-src`). The web pieces use no container
query, no `aspect-ratio` and no `inset`, so they draw on Chrome 90.
