# Adopting @12-apps/video-upload

What a host does to take video uploads: state the limits (1-3), mount the routes
and run the job (4-8), and show the copy (9).

## 1. Install

```sh
pnpm add @12-apps/video-upload
```

`zod`, `@12-apps/storage` and `@12-apps/shared-helpers` come with it. `hono` is an
optional peer, needed for `./hono`; `@12-apps/wiring` is another, needed only to
read the manifests.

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

## 4. Mount the routes

```ts
import { videoUploadRouter } from '@12-apps/video-upload/hono';
import { VIDEO_UPLOAD_MESSAGES } from '@12-apps/video-upload';

export const videos = videoUploadRouter({
  limits, keyPrefix: 'videos',
  driver,                       // createS3Driver(…) or createLocalDiskDriver(…)
  records,                      // section 5
  enqueue, transcoder,          // section 6
  onSettled,                    // section 7
  references,                   // section 8
  fetch: (guarded) => guarded,
  sourceTimeoutMs: 60_000,
  messages: VIDEO_UPLOAD_MESSAGES['pt-BR'],
  logger: { error: (message, context) => reportError(context.error, { message, ...context }) },
  resolveActor: (c) => actorOf(c), // { scope: tenantId, mayUpload } or null
  unauthenticatedMessage: 'Entre para enviar vídeos.',
});
app.route('/api', videos.router);
```

- **`driver`**: a host that wraps its driver must forward `download` too. The
  conversion reads the original back through it.
- **`mayUpload`**: roles, plan and read-only sessions, already decided. Any actor
  of the scope may read a status.
- **`fetch`**: receives the package's own fetch and returns the one to use. Put
  the host's outbound-call recorder here: call `guarded` and return its response,
  or throw its error, unchanged. Never replace it with the global `fetch`: the
  refusal of private addresses lives in `guarded`.
- **`messages`** gets the limits and the request's `locale` (from
  `resolveLocale`), so a host with two languages chooses the pack per request.
- **`logger.error`** gets every unexpected failure with the video's key. Send it
  to the host's error tracker; the package logs nowhere else. When a route also
  throws (the `records` failed), the host's own error handler answers the 500.
- Both POSTs hold the file in memory up to `maxBytes`, and `from-url` stays open
  up to `sourceTimeoutMs`: allow both in the proxy in front.

## 5. The records port

One row per video, in a table of the host's: `videoKey` (unique), `scope`,
`contentType`, `byteLength`, the state (`status`, `durationSeconds`, `width`,
`height`, `reason`) and the creation time.

| method | must do |
|---|---|
| `create(record, { maxPerScope })` | insert a `processing` row, or answer `scope_full` and insert nothing. Count and insert **under one lock per scope**, in one transaction |
| `get(videoKey)` | the row, or `null` |
| `update(videoKey, state)` | settle a row **only while it is `processing`**, in one statement, and answer whether it did |
| `countActive(scope)` | rows in `processing` or `ready`; a `failed` one does not count |
| `listStale(before)` | every row created before `before`, whatever its state |
| `retire(videoKey)` | turn the row `failed` (`conversion_failed`) **whatever its state**: it is about to be deleted. One already `failed`, or gone, is success |
| `remove(videoKey)` | delete the row; one already gone is success |

The three with bold text close races the package cannot close from outside: two
uploads that arrive together with one place left, a job delivered twice, and a
video deleted while its job runs. With Postgres:

```sql
-- create: serialises the uploads of one scope, until the transaction ends
SELECT pg_advisory_xact_lock(hashtext('video_uploads:' || $scope));
-- then SELECT count(*) … and INSERT

-- update: the affected-row count is the answer
UPDATE video_uploads SET status = $2, reason = $3 … WHERE video_key = $1 AND status = 'processing';

-- retire: a job still converting it can no longer settle it
UPDATE video_uploads SET status = 'failed', reason = 'conversion_failed' … WHERE video_key = $1 AND status <> 'failed';
```

`createMemoryVideoRecords()` in `./server/testing` is the same contract in
memory, for the host's tests.

## 6. The job port and the transcoder

```ts
const enqueue = async ({ videoKey }) => {
  const { enqueued } = await queue.enqueue('video.process', { videoKey }, { dedupeKey: videoKey });
  return { enqueued };
};

// in the worker
queue.handle('video.process', ({ videoKey }) => videos.processVideo(videoKey));
```

- The conversion never runs in the request. `enqueued: false` and a throw both
  refuse the upload and remove its file.
- `processVideo` settles its own failures, a storage read that failed included: the
  video ends `failed`, and no retry converts it again.
- It rejects in two cases, and **the queue must retry a rejected job**: `records`
  failed, or the objects of a video that is failed or already reclaimed would not
  go. In the second the row may be gone, so the sweep cannot find them.
- The transcoder gets `{ original, contentType, limits }` and answers the MP4, the
  WebP poster and the converted file's numbers, or `{ ok: false, reason, detail }`.
  `detail` goes to the logger, never to a person. A throw is a
  `conversion_failed`.

The one that ships runs the host's own ffmpeg:

```ts
import { createFfmpegTranscoder } from '@12-apps/video-upload/server';

const transcoder = createFfmpegTranscoder({
  ffmpegPath: 'ffmpeg',
  ffprobePath: 'ffprobe',
  timeoutMs: 5 * 60_000,
});
```

- Install ffmpeg in the image of the **worker** (`apt-get install ffmpeg`, or
  `apk add ffmpeg`). It must be 4.4 or later, and list `libx264` and `libwebp` in
  `ffmpeg -encoders`.
- The queue must give a job longer than `timeoutMs`, or it delivers the job again
  while the first is still converting.
- The worker must run on Linux with a `/bin/sh`. Elsewhere `createFfmpegTranscoder`
  throws `VideoUploadConfigError`, because it cannot limit the memory of ffmpeg.
- Run few conversions at once: one keeps about four cores busy. Allow 1.5 GiB of memory
  for each, on top of the worker's own needs: ffprobe and ffmpeg run one at a time, each
  held to 1500 MiB (README.md). Leave its temporary directory room for the original plus
  the result.
- README.md states what comes out, and why it has no sound.

## 7. `onSettled`

Called with `(videoKey, result)` once a video turns `ready` or `failed`, by the
job or by the sweep. `result` is the state the row now holds. Use it to push an
event to an open screen or to write a denormalised status. If it throws, the
error is logged and the video stays settled. It is not called for an upload the
route itself refused, nor for a video being deleted.

## 8. References and the sweep

A stored video is deleted only when nothing needs it, and only the host knows
that. State each reason as a probe:

```ts
references: [
  { name: 'products', referenced: (scope, key) => productUsesVideo(scope, key) },
],
```

- After a write that replaced or removed a video **has committed**, call
  `videos.reclaim.deleteIfOrphaned(tenantId, oldKey)`.
- Once a day, from a job the host already runs, call
  `videos.reclaim.sweep(new Date(Date.now() - 24 * 60 * 60 * 1000))`. It fails a
  video whose job was lost, and deletes one that was uploaded and never saved.

Both log their failures and never throw. A row that attaches a key between the
last probe and the delete loses its video; that case is logged.

## 9. Refusals and copy

The routes answer each refusal worded. A host that checks a file before sending it
uses the same core:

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

## 10. The lifecycle

An upload is answered at once with `{ data: { videoKey, status: 'processing' } }`.
The conversion then moves it to `ready` (with `durationSeconds`, `width`,
`height`) or to `failed` with a reason (`too_long`, `conversion_failed`,
`source_unreachable`). The status route
answers it in the shape `videoUploads.schemas.statusRead` reads; ask for it at
`videoStatusPath(videoKey)`.

Show a video only when it is `ready`. A `failed` one shows the copy for its
reason (section 9) and lets the person send another.

## 11. Wiring

`@12-apps/video-upload/manifest` exports `videoUploadManifest`, which inventories
the routes and files their failures under `video-upload`.
`@12-apps/video-upload/manifest/server` exports `videoUploadServerManifest`; a
wired host binds its `http.create` to the config of section 4, without the three
Hono fields. The package declares no table, job or setting.

## 12. The web half

```tsx
const { useVideoUpload, VideoUploadTile, VideoUploadActions } = createWebVideoUpload({
  apiBase: '/api', core: videoUploads, mediaUrl: (key) => assetUrl(key),
});
```

- Pass the `core` of section 2: the browser then checks with the server's limits, allowlist and key prefix (`core.posterKeyOf` carries your prefix, so `mediaUrl` is all it needs).
- When your routes scope a request by a query parameter, pass it as `query` (`{ tenant: 'my-store' }`): it goes on the upload and on every status read, each value URL-encoded. It is a scope hint, not a permission: the routes still authorize the request.
- Pass `subject`, the id of what holds the video (the product, the ad). It is required: another subject is a clean start, and nothing of one product reaches the next.
- Save what `onChange` gives you and pass it back as `initialAsset` when the component that calls `useVideoUpload` mounts: a conversion still running is followed again. The hook reads `initialAsset` only then and when `subject` changes; a changed `initialAsset` alone does nothing.
- Persist `cause` with the failed row (section 5). A host that does not store it loses only the more exact sentence.
- Every word on the tile is yours (`labels`): the package writes the refusal and failure sentences and the four button words (remove, cancel, retry, close), in `pt-BR` and `en-US`.
- Place `VideoUploadActions` **below** the row of tiles: remove, cancel, and the failure with its retry. The tile is 96 by 72, nothing but its marks sits on the picture, and the sentence does not fit it.
- A screen that opens a menu from the tile passes `onAdd` and calls `upload.openPicker()` from the menu's item, inside the press.
- One screen that edits several products: pass `subject: product.id`. Another subject aborts the send in flight, forgets the file and the failure, and shows the new `initialAsset` (or none), following it when it is converting.
- A product with no id yet (a create form): pass one stable draft id for the open form (`subject: 'new'`, or an id made when the form opens). After the save, pass the new id with the converting video as `initialAsset`; the follow goes on. Changing `subject` while `phase` is `sending` cancels the send, so keep the draft id, or keep the save disabled, until the send is over. A form cleared or opened again under the same draft id calls `reset(null)` (or uses a new draft id per opened form); a record that loads after the mount is handed over with `reset(asset)`, or mount the component that calls `useVideoUpload` once the record has loaded.
- When your screen changes the video itself under the same subject (a "discard changes" that puts the saved video back, a reload of the record), call `upload.reset(asset)`, or `upload.reset(null)` for none. It stops what is running, shows that asset and follows it when it is converting. It does not call `onChange`.
- Close clears what the host holds when the video failed or no longer exists (`onChange(null)`); over a conversion it closes only the message (and the lost-answers sentence stays closed until an answer arrived in between). Handle `onChange(null)` as "no video".
- Removing a video while it converts is allowed; the server's file is the reclaim's (section 8).

## 13. Coming from 1.0

Two exports of the root entry are gone, each replaced by the one in
`@12-apps/storage`:

| 1.0 | now |
|---|---|
| `isLegalVideoScope(scope)` | `isLegalScope(scope)` |
| `megabytesOf(bytes)`, a number | `megabytes(bytes, locale)`, a string in the locale's format |
