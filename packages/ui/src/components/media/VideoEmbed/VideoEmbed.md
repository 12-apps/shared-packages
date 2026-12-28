# VideoEmbed

A provider's own player in a 16:9 box as wide as its parent, on the web and on
a device, for a video a person chose to watch: sound, controls and captions are
the player's. It has no words and draws no failure message; those are the host's.

For a muted, looping display nobody touches, use `@12-apps/media-player`.

```tsx
import { VideoEmbed } from '@12-apps/ui/media/VideoEmbed';

{failed ? (
  <VideoFailure onRetry={retry} />
) : playing ? (
  <VideoEmbed provider="youtube" videoId={id} title={title} autoPlay captionLanguage="en" onError={() => setFailed(true)} />
) : (
  <Cover onPress={() => setPlaying(true)} />
)}
```

Nothing is asked of the provider until the component mounts. Mount it on the
viewer's press and the provider sees no visit from someone who never played.

## Props

| prop | type | default | |
|---|---|---|---|
| `provider` | `'youtube'` | | Who hosts the video. |
| `videoId` | `string` | | The provider's id. |
| `title` | `string` | | The player's accessible name. |
| `autoPlay` | `boolean` | `false` | Start playing on mount. On the web the player also takes the keyboard focus. |
| `captionLanguage` | `string` | | Show captions in this language when the video has them. |
| `onError` | `(reason: VideoFailReason) => void` | | The video cannot play; at most once per attempt. |
| `onReady` | `() => void` | | The player answered; at most once per attempt, never after `onError`. |
| `dataTestId` | `string` | `video-embed` | |

One attempt is one loaded address: a new `videoId`, `autoPlay` or
`captionLanguage` reloads the player and starts another. A new `title` or
callback does not.

## Why a video did not play

| reason | when |
|---|---|
| `offline` | No connection when it mounts (web), or no word from the player for 20 s. |
| `invalid` | Not an 11-character id, or the player's error 2. |
| `unavailable` | Error 100: removed or private. |
| `embed-blocked` | Errors 101 and 150: the owner does not allow embedding, or the video does not exist (YouTube sends 150 for both, so do not word it as the owner's refusal). |
| `error` | Any other error of the player. |

## What the host must allow

The only address used is `https://www.youtube-nocookie.com/embed/<id>`; a page
with a Content-Security-Policy lists that origin in `frame-src`. Messages are
heard only from that origin and from the component's own frame.

The page must send a referrer to the player (`strict-origin-when-cross-origin`
is set on the frame): YouTube refuses a player with none.
