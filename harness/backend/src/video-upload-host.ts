/**
 * Everything `@12-apps/video-upload` needs from a HOST: a caller, a storage
 * driver, the rows, a job queue and an encoder. The queue only remembers its jobs
 * and the encoder is the package's fake, so a suite runs a conversion when it
 * wants one, with no ffmpeg installed.
 */
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { createLocalDiskDriver } from '@12-apps/storage/server';
import { PT_BR_VIDEO_UPLOAD_MESSAGES } from '@12-apps/video-upload';
import { videoUploadManifest } from '@12-apps/video-upload/manifest';
import {
  videoUploadServerManifest,
  type createWireApiVideoUpload,
} from '@12-apps/video-upload/manifest/server';
import type { VideoSourceFetch } from '@12-apps/video-upload/server';
import {
  FAKE_CONVERSION,
  createFakeTranscoder,
  createMemoryVideoRecords,
} from '@12-apps/video-upload/server/testing';
import { createWiringHost } from '@12-apps/wiring/consumer';

import { harnessLoggerFor, honoRouterFor } from './wire-hono';

/** Where `mount-surfaces.ts` hangs the package's router. */
export const VIDEO_UPLOAD_MOUNT_PATH = '/api';

/** The surface, adopted through `@12-apps/wiring/consumer`. */
export function videoUploadHost() {
  const root = mkdtempSync(join(tmpdir(), 'harness-video-'));
  const jobs: string[] = [];
  const records = createMemoryVideoRecords();
  const host = createWiringHost({
    name: 'harness-backend',
    kind: 'server',
    ports: { loggerFor: harnessLoggerFor },
  });
  host.adoptServer({
    manifest: videoUploadManifest,
    server: videoUploadServerManifest,
    bindings: {
      http: {
        mountPath: VIDEO_UPLOAD_MOUNT_PATH,
        config: {
          driver: createLocalDiskDriver({ root, publicPathPrefix: '/api/uploads/image' }),
          records,
          enqueue: async ({ videoKey }: { videoKey: string }) => {
            jobs.push(videoKey);
            return { enqueued: true };
          },
          onSettled: () => undefined,
          limits: { maxBytes: 1024, maxSeconds: 60, outputMaxHeight: 1080, maxPerScope: 2 },
          keyPrefix: 'videos',
          transcoder: createFakeTranscoder(FAKE_CONVERSION),
          fetch: (guarded: VideoSourceFetch) => guarded,
          sourceTimeoutMs: 1000,
          references: [],
          messages: PT_BR_VIDEO_UPLOAD_MESSAGES,
          logger: harnessLoggerFor('video-upload'),
        },
      },
    },
  });
  const wired = host.assemble();
  const router = honoRouterFor(wired.routes, (c) => {
    const scope = c.req.header('x-video-scope');
    return scope ? { scope, mayUpload: true } : null;
  });
  const api = wired.http[videoUploadManifest.name] as ReturnType<typeof createWireApiVideoUpload>;
  return {
    api,
    router,
    jobs,
    report: wired.report,
    /** No rows and no queued jobs, for the suite between cases. */
    reset: async () => {
      jobs.length = 0;
      for (const { videoKey } of records.all()) await records.remove(videoKey);
    },
    close: () => rmSync(root, { recursive: true, force: true }),
  };
}
