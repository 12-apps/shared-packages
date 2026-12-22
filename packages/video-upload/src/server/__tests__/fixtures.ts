import type { DownloadableStorageDriver, StoredObject } from '@12-apps/storage/server';
import { vi } from 'vitest';

import { MP4_H264 } from '../../__tests__/fixtures';
import { PT_BR_VIDEO_UPLOAD_MESSAGES } from '../../pt-BR';
import { createApiVideoUpload, type ApiVideoUpload, type ApiVideoUploadConfig } from '../index';
import {
  FAKE_CONVERSION,
  createFakeTranscoder,
  createMemoryVideoRecords,
  type MemoryVideoRecords,
} from '../testing';

export const SCOPE = 'tenant-a';
export const ACTOR = { scope: SCOPE, mayUpload: true };
export const LIMITS = { maxBytes: 1024, maxSeconds: 60, outputMaxHeight: 1080, maxPerScope: 2 };

interface MemoryDriver extends DownloadableStorageDriver {
  objects: Map<string, StoredObject>;
}

/** When every row of the harness is created. */
export const CREATED_AT = new Date('2026-12-21T12:00:00Z');

export function memoryDriver(): MemoryDriver {
  const objects = new Map<string, StoredObject>();
  return {
    name: 'memory',
    objects,
    async put(key, bytes, contentType) {
      objects.set(key, { bytes, contentType });
    },
    async delete(key) {
      objects.delete(key);
    },
    publicUrl: (key) => `https://cdn.example/${key}`,
    download: async (key) => objects.get(key) ?? null,
  };
}

interface Harness {
  api: ApiVideoUpload;
  config: ApiVideoUploadConfig;
  driver: MemoryDriver;
  records: MemoryVideoRecords;
  enqueue: ReturnType<typeof vi.fn>;
  onSettled: ReturnType<typeof vi.fn>;
  logged: ReturnType<typeof vi.fn>;
  /** The leaves stored, sorted: `original`, `poster.webp`, `video.mp4`. */
  leaves(): string[];
}

/** The server half over in-memory ports, any of them replaced. */
export function harness(overrides: Partial<ApiVideoUploadConfig> = {}): Harness {
  const driver = memoryDriver();
  const records = createMemoryVideoRecords(() => CREATED_AT);
  const enqueue = vi.fn(async () => ({ enqueued: true }));
  const onSettled = vi.fn();
  const logged = vi.fn();
  const config: ApiVideoUploadConfig = {
    driver,
    records,
    enqueue,
    onSettled,
    limits: LIMITS,
    keyPrefix: 'videos',
    transcoder: createFakeTranscoder(FAKE_CONVERSION),
    fetch: (guarded) => guarded,
    sourceTimeoutMs: 1000,
    references: [],
    messages: PT_BR_VIDEO_UPLOAD_MESSAGES,
    logger: { error: logged },
    ...overrides,
  };
  const leaves = (): string[] => [...driver.objects.keys()].map((key) => key.split('/').at(-1) ?? '').sort();
  return { api: createApiVideoUpload(config), config, driver, records, enqueue, onSettled, logged, leaves };
}

/** Send `body` to one of the mount's POST routes. */
export function post(
  api: ApiVideoUpload,
  path: string,
  body: BodyInit | null,
  actor: { scope: string; mayUpload: boolean } | null = ACTOR,
): Promise<{ status: number; body: unknown }> {
  const route = api.routes.find((candidate) => candidate.path === path && candidate.method === 'POST');
  if (!route) throw new Error(`no route ${path}`);
  const request = new Request('https://host.example/', { method: 'POST', body, duplex: 'half' } as RequestInit);
  return route.handle({ actor, params: {}, request });
}

/** Upload a small MP4 and answer its key. */
export async function uploaded(api: ApiVideoUpload, scope = SCOPE): Promise<string> {
  const answer = await post(api, '/uploads/video', MP4_H264, { scope, mayUpload: true });
  return (answer.body as { data: { videoKey: string } }).data.videoKey;
}

export function failsWith(message: string) {
  return async (): Promise<never> => {
    throw new Error(message);
  };
}
