/**
 * `@12-apps/video-upload/manifest`: the SHARED wiring manifest.
 *
 * Identity and the runtime inventory: the `./server` half's routes, whose
 * failures file under `video-upload`. It declares neither tables nor settings:
 * the rows are the host's, behind the records port, and every deployment-shaped
 * decision is an argument. The conversion job is not inventoried either: the host's
 * own queue runs it, through the `enqueue` port.
 *
 * `@12-apps/wiring` is a TYPE-ONLY devDependency, as in every package here: the
 * manifest is a plain `satisfies`-checked value, and the producer assertions
 * run in this package's own suite.
 */

import type { PackageManifest } from '@12-apps/wiring';

export const videoUploadManifest = {
  name: '@12-apps/video-upload',
  contract: 1,
  observability: { namespace: 'video-upload' },
  server: ['http'],
} as const satisfies PackageManifest;
