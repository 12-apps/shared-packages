# Adopting @12-apps/video-upload

What a host does to use the core. The server route and the conversion worker
arrive in later releases; this page grows with them.

## 1. Install

```sh
pnpm add @12-apps/video-upload
```

`zod` comes with it. `@12-apps/wiring` is an optional peer, needed only to read
the manifest.

## 2. State the limits

The package has no default for any limit: the host owns them, and the type
refuses a config that leaves one out.

| limit | meaning | example |
|---|---|---|
| `maxBytes` | the largest upload accepted, in bytes | `50 * 1024 * 1024` |
| `maxSeconds` | the longest video accepted, in whole seconds (60.04 s passes `60`) | `60` |
| `outputMaxHeight` | the height the conversion scales down to, in pixels | `1080` |
| `maxPerScope` | the most videos one scope (tenant) may hold | `10` |

Keep them in one module of the host, built once:

```ts
import { createVideoUploadCore } from '@12-apps/video-upload';

export const videoUploads = createVideoUploadCore({
  keyPrefix: 'videos',
  limits: { maxBytes: 50 * 1024 * 1024, maxSeconds: 60, outputMaxHeight: 1080, maxPerScope: 10 },
});
```

A limit that is not a positive integer, or a prefix the key grammar refuses,
throws `VideoUploadConfigError` at start-up, not at the first upload.

## 3. The key grammar

```
<prefix>/<scope>/<uuid>/video.mp4
<prefix>/<scope>/<uuid>/poster.webp
```

- `scope` is the host's tenant id (letters, digits, `_` and `-`, up to 64).
  Mint keys with `videoUploads.mintKeys(tenantId)`; never build them by hand.
- Store the `videoKey` on the host's own row. The poster key is derived with
  `videoUploads.posterKeyOf(videoKey)`, so it needs no column.
- Before acting on a key that came from a request, call
  `videoUploads.parseKey(key, tenantId)`: it returns `null` for another
  tenant's key, which is how one tenant is kept from pointing at another's
  video.

## 4. The lifecycle

An upload is answered at once with `{ data: { videoKey, status: 'processing' } }`.
The conversion then moves it to `ready` (with `durationSeconds`, `width`,
`height`) or to `failed` with a reason (`too_long`, `conversion_failed`,
`source_unreachable`). The host keeps the state beside the key and serves it
in the shape `videoUploads.schemas.statusRead` reads.

Show a video only when it is `ready`. A `failed` one shows the copy for its
reason (below) and lets the person send another.

## 5. Refusals and copy

Before storing anything, check the upload:

```ts
const check = videoUploads.checkUpload({ head: firstBytes, byteLength: file.size });
if (!check.ok) {
  // check.problem: 'not_a_video' | 'too_large'
}
const full = videoUploads.checkCount(videosTheTenantHas); // 'too_many_videos' | null
```

Read at least `VIDEO_SNIFF_BYTES` leading bytes for `head`. The format is
decided by the bytes; the declared type and the file name are never trusted.

The copy for each problem comes from the locale pack, with the host's limits
filled in:

```ts
import { VIDEO_UPLOAD_MESSAGES } from '@12-apps/video-upload';

const copy = VIDEO_UPLOAD_MESSAGES['pt-BR'](videoUploads.limits);
copy.too_large; // names the limit in megabytes
```

`VIDEO_UPLOAD_PROBLEM_STATUS` gives the HTTP status for each problem.

## 6. Wiring

`@12-apps/video-upload/manifest` exports `videoUploadManifest`. V1 declares no
route, table, job or setting; the `./server` release adds its routes to the
manifest.
