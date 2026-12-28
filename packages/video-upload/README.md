# @12-apps/video-upload

Video uploads for any host: the format allowlist read from the bytes, the
limits the host states, the object-key grammar, the processing lifecycle, the
refusal taxonomy with its pt-BR and en-US copy, and the zod wire schemas.

The server half (`./server`) adds the upload, source-URL and status routes, the
body of the conversion job and the reclaim. The conversion itself is a port
(`transcoder`), and so are the rows, the queue and the object store.
`createFfmpegTranscoder` is that port over the host's own ffmpeg. The React half
(`./react`) sends the file, follows the conversion and draws the video tile.

To wire it into a host, read [ADOPTING.md](./ADOPTING.md).

## Entry points

| subpath | what it holds |
|---|---|
| `@12-apps/video-upload` | the core: isomorphic, no I/O |
| `@12-apps/video-upload/server` | `createApiVideoUpload(config)`, the ports it takes, and `createFfmpegTranscoder(config)` |
| `@12-apps/video-upload/react` | `createWebVideoUpload({ apiBase, core, ... })`: the bound `useVideoUpload()`, `VideoUploadTile` and `VideoUploadActions` (`@12-apps/ui` is a dependency of the package and `react` and `react-dom` are its optional peers; no server entry imports any of them) |
| `@12-apps/video-upload/hono` | `videoUploadRouter(config)`, the routes as a Hono router (`hono` is an optional peer) |
| `@12-apps/video-upload/server/testing` | `createFakeTranscoder`, `FAKE_CONVERSION` and `createMemoryVideoRecords`, for a host's tests |
| `@12-apps/video-upload/manifest` | `videoUploadManifest`, the wiring manifest |
| `@12-apps/video-upload/manifest/server` | `videoUploadServerManifest`, the routes for a wired host |
| `@12-apps/video-upload/package.json` | the package metadata |

## `createVideoUploadCore(config)`

```ts
import { createVideoUploadCore } from '@12-apps/video-upload';

const videos = createVideoUploadCore({
  keyPrefix: 'videos',
  limits: { maxBytes: 50 * 1024 * 1024, maxSeconds: 60, outputMaxHeight: 1080, maxPerScope: 10 },
});
```

Every limit is required: leaving one out is a type error, and a value that is
not a positive integer throws `VideoUploadConfigError`. So does a `keyPrefix`
the key grammar refuses.

| member | what it does |
|---|---|
| `limits` | the frozen limits, for a tool schema or a picker to advertise |
| `keyPrefix` | the prefix the keys are minted under |
| `checkUpload({ head, byteLength })` | `{ ok: true, video }`, or `{ ok: false, problem }` with `too_large` or `not_a_video`; reads `head` (at least `VIDEO_SNIFF_BYTES` bytes), never the declared type or the file name |
| `checkDuration(seconds)` | `'too_long'` when the whole seconds pass `maxSeconds` (or for a non-finite reading), else `null`; 60.04 s passes a 60 s limit, as the encoder's padding past it still reads 1:00 |
| `checkCount(videosInScope)` | `'too_many_videos'` once the scope holds `maxPerScope`, else `null` |
| `mintKeys(scope)` | `{ videoKey, posterKey }` for a fresh UUID |
| `parseKey(key, scope)` | the parsed key, or `null` for a malformed key or another scope's |
| `posterKeyOf(videoKey)` | the poster key beside a video key, or `null` |
| `stagingKeyOf(videoKey)` | where the original waits for its conversion, or `null` |
| `schemas` | `videoKey`, `state`, `uploadAccepted`, `uploadFromUrl`, `statusRead`, bound to the prefix |

## Routes

Relative to the host's mount (`VIDEO_UPLOAD_PATHS`). Every one needs a caller:
none answers 401.

| route | takes | answers |
|---|---|---|
| `POST /uploads/video` | the raw bytes | `{ data: { videoKey, status: 'processing' } }` |
| `POST /uploads/video/from-url` | `{ sourceUrl }`, JSON | the same |
| `GET /uploads/video/:key/status` | the key URL-encoded, as one segment (`videoStatusPath(videoKey)`) | `{ data: { videoKey, ...state } }` |

- A refusal answers `{ error: <sentence>, problem: <code> }` with the status in
  the table below. The other answers carry a code only: 403 `forbidden` (the
  actor may not upload), 400 `invalid_body`, 404 `not_found` (a key that is
  malformed, unknown or another scope's, all alike).
- The body is counted as it streams, and reading stops when it passes
  `maxBytes`. The format is read from the bytes. Nothing is stored before both
  checks and the scope's quota pass.
- The source URL must be a complete `https` address with no user or password.
  The fetch refuses every private, loopback and special-use address, IPv4 or
  IPv6, at the socket's own DNS lookup, on the first address and on each of at
  most 5 redirects. The whole download has `sourceTimeoutMs`.
- An uploaded file is held whole in memory, up to `maxBytes`.

## `createApiVideoUpload(config)`

Every field is required; ADOPTING.md shows each.

| field | what it is |
|---|---|
| `driver` | a `@12-apps/storage` driver with `download` (both shipped ones) |
| `limits`, `keyPrefix` | as in the core |
| `records` | the host's rows, `VideoRecords` |
| `enqueue(job)` | queue the conversion; answers `{ enqueued }` |
| `transcoder` | the conversion, `VideoTranscoder` |
| `fetch(guarded)` | wrap the package's guarded fetch, to record the call |
| `sourceTimeoutMs` | how long a source URL has to deliver the whole file |
| `references` | `@12-apps/storage` probes: what may still need a video |
| `messages` | the sentences: a locale pack, or a function of `locale` |
| `onSettled(videoKey, result)` | told once per video, when it turns `ready` or `failed` |
| `logger.error(message, { videoKey?, scope?, error })` | every unexpected failure |

It returns `core`, `routes`, `processVideo(videoKey)` and `reclaim`.
`videoUploadRouter` takes the same config plus `resolveActor`,
`unauthenticatedMessage` and an optional `resolveLocale`, and adds `router`.

## `createFfmpegTranscoder(config)`

The `transcoder` that ships, over the host's own ffmpeg. The package installs no
binary: the build needs `libx264` and `libwebp`, and decoders for what people
send (HEVC, H.264, VP8, VP9).

| field | what it is |
|---|---|
| `ffmpegPath`, `ffprobePath` | the two binaries, as paths or as names on the `PATH` |
| `timeoutMs` | how long one video may take, all steps together, before it is killed |

A field that cannot be used throws `VideoUploadConfigError`, and so does a host that
cannot limit the memory of a process (below).

What comes out:

| | |
|---|---|
| video | H.264 High, `yuv420p`, in an MP4 that starts playing before it has all arrived (`+faststart`); at most 60 frames and 6 Mbit a second |
| size | fits a 16:9 box `outputMaxHeight` high: for `1080`, at most 1080 high **and** 1920 wide. The shape is kept and a smaller video is never enlarged. A landscape 4K clip becomes 1920x1080, an upright phone clip 608x1080 |
| rotation | applied to the pixels, so no player has to honour a flag |
| sound | none. These videos play on a TV that is always muted, so sound would only add bytes |
| metadata | none: title, chapters and the place a phone records are dropped |
| poster | WebP, the frame at 1 s, or the first one of a shorter video; the same size as the video |

- **Length.** A file that states a length over `maxSeconds` is refused as
  `too_long` before anything is converted. One that states none (a browser's
  recording), or states less than it holds, is converted for at most two seconds
  past the limit and the result is measured, so nothing longer gets through.
- **An upload is not trusted.** ffmpeg opens it only as the container its bytes
  showed, and may read local files only through that container: a streaming
  manifest or a playlist is a `conversion_failed`, and nothing it names is opened. A
  shell sets the memory limit and becomes ffmpeg; paths and arguments reach it as data,
  never as shell text.
- **Nothing is left behind.** The work happens in a folder of its own under the
  system's temporary directory, removed on success, refusal, failure and timeout. A
  timeout kills ffmpeg and anything it started. Only a worker that is itself killed
  leaves its folder, and possibly a running ffmpeg.
- **Failures** answer `conversion_failed`; `detail` carries the end of what ffmpeg
  printed (4 KB at most), for the log.
- **What it takes.** Pictures in H.264, HEVC, VP8, VP9 or AV1, up to 9,000,000
  pixels: 4K in 4:2:0, as phones record, upright or not. On ffmpeg 8 an upright 4K clip
  in 4:4:4 10-bit is refused. An 8K clip, ProRes, Motion JPEG, the older MPEG-4 Part 2
  or a file of more than 16 streams is a `conversion_failed`, and `detail` says why. So
  is an MP4 whose header states a picture of 0x0, which no recorder we know of writes.
  Sound, a cover picture and a phone's data tracks can be in any format: they are not
  read. Of several pictures, only the first is converted, and only its format counts.
- **Memory.** A file of a few MB can take gigabytes, and no option of ffmpeg bounds
  its total. So ffprobe and ffmpeg each run under a limit the kernel holds: **1500 MiB**
  of address space (`ulimit -v`), which their real memory cannot pass. One conversion
  runs them one after the other, never together, so give the worker **1.5 GiB for each
  conversion it runs at once**. Add its own needs: Node holds the original and the
  result, and the working files count too where the temporary directory is in memory.

  A process that ran out of memory is a `conversion_failed` when ffmpeg says so, also
  when it wrote part of the video and ended well. It does not always say so: on 8.0.1 a
  file built for it, which changes size half-way, can still pass with part of the video.
  The most real memory ffmpeg took, on 6.1.1 and 8.0.1:

  | clip | peak |
  |---|---|
  | 1080p, 60 frames a second | 0.4 GB |
  | 4K H.264, 8-bit, 60 frames a second | 0.45 GB |
  | 4K HEVC, 10-bit, 60 frames a second | 0.6 GB |
  | the heaviest 4K file we made that still converts | 1.0 GB |

  4K clips from the table need up to 1070 MiB of address space, on a simulated 128
  cores as on 4: the threads are fixed, two to decode and four to encode.
- **Linux only.** Windows has no such limit and macOS does not hold a process to it.
  There, or where `/bin/sh` is missing or refuses `ulimit -v`, `createFfmpegTranscoder`
  throws `VideoUploadConfigError` at once: it neither runs without the limit nor fails
  each video later. To develop on such a machine, use `createFakeTranscoder` from
  `/server/testing`, or run the worker in a Linux container.
- **ffmpeg 4.4 or later**, the first with `-fpsmax`. Run with 6.1.1 and 8.0.1; the
  options were looked up in the source of 4.4 and 5.1, which were not run. An older one
  fails every conversion.
- **Not handled.** HDR is not tone-mapped, so an HDR clip can look washed out. A
  file cut short may convert to the part that is there.

## Formats

`sniffVideo(bytes)` returns `{ container, contentType, brand }` or `null`.

| container | how it is recognised | content type |
|---|---|---|
| `mp4` | ISO-BMFF `ftyp` box with a video brand: `isom`, `iso2`-`iso6`, `mp41`, `mp42`, `mp71`, `avc1`, `hvc1`, `hev1`, `M4V `, `M4VH`, `M4VP` | `video/mp4` |
| `mov` | `ftyp` with the major brand `qt  ` (HEVC or H.264) | `video/quicktime` |
| `webm` | EBML header with DocType `webm` | `video/webm` |
| `matroska` | EBML header with DocType `matroska` (or none) | `video/x-matroska` |

An `ftyp` file whose major brand is audio-only (`M4A `, `M4B `, `M4P `,
`F4A `, `F4B `) is refused; `M4A ` among the compatible brands of a `.m4v` is
not. An `ftyp` file that carries an image brand (HEIF, HEIC, AVIF, `mif1`, `msf1`,
`miaf`) is refused even when it also lists `isom`. So is anything else: a PNG,
a ZIP, or a PNG renamed `.mp4` and sent as `video/mp4`.

`VIDEO_CONTENT_TYPES` maps each container to its type;
`ACCEPTED_VIDEO_CONTENT_TYPES` lists them for an `accept` attribute.

## Keys

```
<prefix>/<scope>/<uuid>/video.mp4
<prefix>/<scope>/<uuid>/poster.webp
```

- `prefix`: one or more `/`-separated segments of `[A-Za-z0-9][A-Za-z0-9_-]*`.
- `scope`: the tenant, `[A-Za-z0-9][A-Za-z0-9_-]{0,63}`.
- `uuid`: a lowercase UUID.

While a video converts, its original sits beside them at
`<prefix>/<scope>/<uuid>/original`. The parsers refuse that key. A driver that
serves objects publicly serves this one too, to whoever can derive it, until
the conversion ends.

The stored video is always `video.mp4`: the server converts every upload.
`mintVideoKeys`, `parseVideoKey`, `parseVideoKeyInScope`, `posterKeyOf`,
`stagingKeyOf` and `isLegalVideoKeyPrefix` are the free-standing forms. A scope is
judged by `isLegalScope` of `@12-apps/storage`.

## Lifecycle

| status | carries |
|---|---|
| `processing` | nothing more |
| `ready` | `durationSeconds`, `width`, `height` |
| `failed` | `reason`: `too_long`, `conversion_failed` or `source_unreachable`, and for a `conversion_failed` an optional `cause`: `resolution_too_high` or `format_unsupported` |

1. The upload creates the row (`processing`), stores the original and queues one
   job. If storing or queueing fails, the row turns `failed`, the original is
   deleted and the caller gets `source_unreachable`.
2. `processVideo(videoKey)` reads the original back, runs the transcoder, stores
   `video.mp4` and `poster.webp`, settles the row, deletes the original and calls
   `onSettled`. On any failure it keeps no object and settles as `failed`.
3. A job delivered twice settles once. One that finds the video `ready` does
   nothing; one that finds it `failed` or without a row deletes its objects, and
   rejects if one would not go.
4. `reclaim.deleteIfOrphaned(scope, videoKey)` deletes a video no probe claims:
   it retires the row (`failed`, so a running job can no longer settle it and
   deletes what it stored), then deletes the objects, then the row. `onSettled` is
   not called. If an object would not go, the row stays for the next sweep. `reclaim.sweep(before)` goes over every video
   created before `before`: one still `processing` is failed, an unclaimed one is
   deleted, and a claimed one loses only what an interrupted job left behind.

`videoStateSchema` reads a state. `uploadAcceptedSchema(prefix)` reads the
upload answer `{ data: { videoKey, status } }`; `videoStatusReadSchema(prefix)`
reads `{ data: { videoKey, ...state } }`. Both are strict and refuse a poster
key or another prefix's key as `videoKey`.

## Refusals

| problem | HTTP status | when |
|---|---|---|
| `not_a_video` | 415 | the bytes are not an accepted container |
| `too_large` | 413 | over `maxBytes` |
| `too_long` | 422 | over `maxSeconds` |
| `too_many_videos` | 409 | the scope already holds `maxPerScope` |
| `conversion_failed` | 422 | the converter could not read or encode it |
| `source_unreachable` | 502 | the uploaded file could not be stored, queued or read back |
| `source_not_https` | 422 | the source URL is not a complete `https` address, or carries a user or password |
| `source_not_public` | 422 | the source URL is, or resolves to, a private address |
| `source_redirect_refused` | 422 | it redirects to an address refused for either reason |
| `source_timeout` | 504 | it did not deliver the file within `sourceTimeoutMs` |
| `source_unavailable` | 502 | no such host, a broken connection, an error status, or too many redirects |

`VIDEO_UPLOAD_MESSAGES['pt-BR' | 'en-US'](context)` returns the copy for every
problem, with the host's limits in it (`context`: `maxBytes`, `maxSeconds`,
`maxPerScope`). A `cause` has its own, more exact sentence (`VIDEO_FAILURE_CAUSE_MESSAGES`). A host that does not store `cause` loses only that sentence: the person is told the generic one. A `cause` this `./react` does not know reads as the generic sentence too. A server whose state schema is strict about `cause` (the host's own `videoStateSchema`, when it is not this package's) would reject the body before this client reads it: keep the server and this client on the same version.

`VideoUploadProblemError` carries a problem, its status and a
message; `isVideoUploadProblem` narrows to it.

## `./react`

```tsx
import { createVideoUploadCore } from '@12-apps/video-upload';
import { createWebVideoUpload } from '@12-apps/video-upload/react';

// The SAME core the server is built with: limits, allowlist and key prefix are imported, never copied.
const core = createVideoUploadCore({ limits, keyPrefix: 'videos' });
export const { useVideoUpload, VideoUploadTile, VideoUploadActions } = createWebVideoUpload({
  apiBase: '/api',
  query: { tenant: 'my-store' }, // appended to the upload and the status read, URL-encoded; absent: nothing is appended
  core,
  mediaUrl: (key) => `/media/${key}`, // where the poster is served; absent: a neutral ground
});
```

`useVideoUpload({ subject, initialAsset, onChange })` takes `subject`, the id of what holds the video (a product, an ad; required, a string), and the video the host holds when the component that calls the hook mounts (`initialAsset`: `{ videoKey, status?, durationSeconds?, reason?, cause? }` or `null`) and tells
the host, through `onChange`, each time the asset is accepted, settles, fails or is removed (`null`). It gives
`phase` (`empty`, `sending`, `converting`, `ready`, `failed`, `offline`), `progress`, `failure` (the sentence and whether a retry can help),
`pick(file)`, `retry()`, `abort()`, `remove()`, `dismissFailure()`, `reset(asset)`, `openPicker()`, `posterUrl` and `landRef` (the tile's own; the focus lands there after a pick, a retry, a close, a cancel or a remove, and never later than the action).

What it does, and what it leaves out on purpose:

- **Checks first.** The size is checked before the file is read, then the leading bytes against the core's allowlist: a refused file sends no request. The
  declared type and the file name are never trusted (an empty or wrong type is fine).
- **Sends with progress** through `XMLHttpRequest`, one request, the bytes raw. A second file picked while one is sending replaces it.
- **Follows the conversion** by asking the status route with back-off (1 s, then x1.5, up to 10 s) until `ready` or `failed`. A hidden tab waits and asks at once when it is shown; `online` asks at once;
  a 401 stops with the session sentence; the poll stops after 15 minutes of VISIBLE time, and a tab that comes back always asks once before. Then the tile stays "converting" (nothing failed) and the person reads below it that the conversion is taking longer than usual (never that the server could not be reached); **Try again** and **Close** both follow it again, and the 15 minutes count anew; the package sends no notification and promises none.
  A request that gets no answer says nothing while it is a few (the tile stays "converting"); a long run of them says the video is on the server and keeps converting, with **Remove video** still there, and the polling goes on with back-off. **Close** on that sentence holds: it comes back only after an answer arrived in between and answers were lost again, or after **Try again**.
  A 404 is its own state: the sentence says the video no longer exists on the server, with no retry, and **Close** clears it for the host (`onChange(null)`).
- **The hook owns its video, like an uncontrolled input.** `initialAsset` is read twice only: when the component that calls `useVideoUpload` mounts (not when the tile does) and whenever `subject` changes. A re-render, a refetch, or the host passing back what `onChange` gave it, changes nothing; so a changed `initialAsset` alone does nothing. Another `subject` is a clean start: the send in flight is aborted, the file, the failure and every answer on its way are forgotten, the tile shows the new `initialAsset` (even `null`), and a converting one is followed from the start, even when it is the same video. The subject and `onChange` are committed together, so an answer of one subject never reaches the next one's `onChange`. When the host itself changes the video under the same subject (it discards its edits, reloads the record), it calls `reset(asset)` (or `reset(null)`): everything running is stopped and forgotten, the asset is shown and followed if it is converting, and `onChange` is not called. `abort()` acts only while a send runs.
- **A product with no id yet.** Pass one stable draft id for the open form (`subject: 'new'`, or a uuid made when the form opens), not a value that changes while the person works. After the save, pass the new id together with the converting video as `initialAsset`: the follow goes on, and the host hears `onChange` as before. Changing `subject` while `phase` is `sending` cancels that send, so the host keeps the draft id, or keeps its save disabled, until the send is over. A form cleared or opened again under the same draft id calls `reset(null)` (or uses a new draft id per opened form), and a record that loads after the mount is handed over with `reset(asset)`, or mount the component that calls `useVideoUpload` once the record has loaded.
- **A screen that reopens** on an asset still `processing` follows it again.
- **Unmount** aborts the send and the polling and leaks nothing; the server goes on converting. It is StrictMode safe.
- **`remove()` during a conversion is allowed.** A late status answer never brings the video back; the server's file is the reclaim's job
  (`reclaim.deleteIfOrphaned` / `sweep`).
- **No object URLs and no browser-read duration.** The duration shown is the server's (`ready`'s `durationSeconds`); the browser's reading is only a hint and refuses nothing.
- **Every refusal has its own sentence**, in `pt-BR` and `en-US` (`locale`), and the host may override any (`messages`).

`VideoUploadTile` is 96 by 72 in every state, so a row of photo tiles never jumps. Its words (`add`, `addHint`, `sending`, `converting`, `ready`, `failed`, `offline`) are all the host's `labels`:
the package has no product word. Nothing but its marks sits on the picture: the "TV only" label, the play mark and the length (both labels on an opaque ground of their own, so any poster reads under them). There is no button on it. Pressing the empty tile opens the file picker, or calls `onAdd` when the host opens a menu first (then it calls `upload.openPicker()` from the menu's item).
It is built only from `@12-apps/ui` components.

`VideoUploadActions` is everything that can be done to the video, as labelled buttons of at least 44 px: **Remove video** (ready or converting), **Cancel upload** (sending; it keeps a video that was there before),
and, when it failed, the sentence of the refusal with **Try again** (only when trying again can help) and **Close**. **Close** over a message about a video still converting closes only the message and goes on following it; over a failed or deleted video the host holds it clears that video for the host too (`onChange(null)`); over a send that failed it returns to what was there before. **Cancel upload** over a replacement returns to the video that was there, a converting one included. The message is a live region (`role="alert"`), the tile's state a polite one, and both progress bars are named. Place it **below** the row, since the sentence does not fit a 96 px tile.
Its four button words are the package's (`pt-BR` and `en-US`, by `locale`); pass `labels={{ remove: '...' }}` to replace any. After a pick, a retry, a close, a cancel or a remove the focus moves to the tile, so a keyboard is not left on a button that is gone.
