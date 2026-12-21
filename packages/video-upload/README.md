# @12-apps/video-upload

Video uploads for any host: the format allowlist read from the bytes, the
limits the host states, the object-key grammar, the processing lifecycle, the
refusal taxonomy with its pt-BR and en-US copy, and the zod wire schemas.

This is the core (V1). The server half (`./server`: the upload route and the
status read) and the conversion worker come in later releases, built on the
same `createVideoUploadCore` object.

To wire it into a host, read [ADOPTING.md](./ADOPTING.md).

## Entry points

| subpath | what it holds |
|---|---|
| `@12-apps/video-upload` | everything below; isomorphic, no I/O |
| `@12-apps/video-upload/manifest` | `videoUploadManifest`, the wiring manifest (`{ name, contract: 1 }`) |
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
| `schemas` | `videoKey`, `state`, `uploadAccepted`, `statusRead`, bound to the prefix |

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

The stored video is always `video.mp4`: the server converts every upload.
`mintVideoKeys`, `parseVideoKey`, `parseVideoKeyInScope`, `posterKeyOf`,
`isLegalVideoScope` and `isLegalVideoKeyPrefix` are the free-standing forms.

## Lifecycle

| status | carries |
|---|---|
| `processing` | nothing more |
| `ready` | `durationSeconds`, `width`, `height` |
| `failed` | `reason`: `too_long`, `conversion_failed` or `source_unreachable` |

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
| `source_unreachable` | 502 | the source could not be fetched |

`VIDEO_UPLOAD_MESSAGES['pt-BR' | 'en-US'](context)` returns the copy for every
problem, with the host's limits in it (`context`: `maxBytes`, `maxSeconds`,
`maxPerScope`). `VideoUploadProblemError` carries a problem, its status and a
message; `isVideoUploadProblem` narrows to it.
