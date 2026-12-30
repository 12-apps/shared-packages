# Adopting @12-apps/media-player

A **leaf library**, not a plugin: no manifest, no routes, no tables, no env.
Adopting it is an import and a sized parent.

| Surface | Export | What the host does |
|---|---|---|
| **Slot** | `@12-apps/media-player/react` | renders `<MediaSlot kind src poster fit stallSeconds onFail />` inside a parent that has a size. Needs `@12-apps/ui` at the version this package's peer range names or newer, with `./media/MediaStage` in it (and `react-native-webview` on a device) |
| **YouTube** | `@12-apps/media-player/react`, `@12-apps/media-player/youtube-url` | `<MediaSlot kind="youtube" videoId … />`, with the id from `parseYouTubeUrl(url)`; the host's CSP allows the script, frame and image hosts listed in the README |
| **Guard** | `@12-apps/media-player` | `guardVideo(element, src, { stallMs, onFail })` for a host that draws its own `<video>` |
| **Prisma / manifest** | none | deliberate: nothing to mount or migrate; an argued exemption in `.wiring-conformance.json` |

## Host rules

1. **You own the clock.** The slot never ends a slide. Unmount it when the slide's
   time is up; that stops the video and releases the element.
2. **Handle `onFail`.** It is the only signal that a slide is empty or stuck:
   skip the slide, log the reason, show the next. It fires once per attempt (a mount, or a change of `src`, `videoId` or `kind`).
3. **Give the slot a size.** It fills its parent; a parent with no height shows
   nothing. Never size it with viewport or container units on an old TV box.
4. **Always pass a poster.** It is a video's blur source, an image's loading picture and both's failure picture.
   YouTube is the exception: with no poster the slot draws the video's own thumbnail and learns
   the video's shape from it, so a vertical video has no black bars. With yours the frame is 16:9.
5. **Pick `stallSeconds` for your network.** There is no default.
6. **Say what the picture is.** `alt` is yours and in your language; empty is decorative.
7. **Serve a format the box decodes.** A source the engine cannot decode is an `error`.
8. **YouTube needs a connection and a CSP that allows it.** A device with no route to YouTube
   gets `offline`; a video that cannot be embedded gets `embed-blocked`, `unavailable` or `invalid`.
   Monetised videos can show ads and YouTube branding, and the slot shows its poster for the
   first few seconds of each start. Have a fallback for every reason (`switch` with a default).
