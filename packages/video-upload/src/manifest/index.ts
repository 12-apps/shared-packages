/**
 * `@12-apps/video-upload/manifest`: the SHARED wiring manifest.
 *
 * Identity only, for now. The core is a library a host calls, with nothing to
 * mount: the upload route arrives with `./server` (and this manifest then
 * inventories `http`), the browser field with `./react`. Owning no table and
 * reading no process environment, it declares no `db` and no `env`: every
 * limit and the key prefix are arguments.
 *
 * `@12-apps/wiring` is a TYPE-ONLY devDependency, as in every package here: the
 * manifest is a plain `satisfies`-checked value, and the producer assertions
 * run in this package's own suite.
 */

import type { PackageManifest } from '@12-apps/wiring';

export const videoUploadManifest = {
  name: '@12-apps/video-upload',
  contract: 1,
} as const satisfies PackageManifest;
