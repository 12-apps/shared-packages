import { createVideoUploadCore } from '../../core';
import { mintVideoKeys } from '../../keys';
import { MP4_H264 } from '../../__tests__/fixtures';
import type { VideoUploadBinding } from '../use-video-upload';
import { webVideoUploadMessages } from '../locales';

/** The core a host would build: 50 MB, 20 s, 10 videos. */
export const MB = 1024 * 1024;
export const core = createVideoUploadCore({
  limits: { maxBytes: 50 * MB, maxSeconds: 20, outputMaxHeight: 1080, maxPerScope: 10 },
  keyPrefix: 'videos',
});

export const messages = webVideoUploadMessages('pt-BR', { maxBytes: 50 * MB, maxSeconds: 20, maxPerScope: 10 });

const UUID_A = '11111111-1111-4111-8111-111111111111';
const UUID_B = '22222222-2222-4222-8222-222222222222';
export const KEY_A = mintVideoKeys({ prefix: 'videos', scope: 'store1', uuid: UUID_A }).videoKey;
export const KEY_B = mintVideoKeys({ prefix: 'videos', scope: 'store1', uuid: UUID_B }).videoKey;

/** A small file whose first bytes are an MP4's; `type` is what the browser declared (often wrong or empty). */
export function mp4File(name = 'a.mp4', type = ''): File {
  return new File([MP4_H264, new Uint8Array(64)], name, { type });
}

/** A file that is not a video, whatever it is called. */
export function textFile(name = 'a.mp4', type = 'video/mp4'): File {
  return new File(['this is plainly not a video file at all, only words'], name, { type });
}

/** A file of `bytes` bytes without allocating them. */
export function bigFile(bytes: number): File {
  const file = mp4File();
  Object.defineProperty(file, 'size', { value: bytes });
  return file;
}

/** An XMLHttpRequest the test drives: jsdom fires no upload events. */
export class FakeXhr {
  static all: FakeXhr[] = [];
  method = '';
  url = '';
  headers: Record<string, string> = {};
  body: unknown = null;
  status = 0;
  responseText = '';
  withCredentials = false;
  aborted = false;
  upload: { onprogress: ((event: { loaded: number; total: number; lengthComputable: boolean }) => void) | null } = {
    onprogress: null,
  };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;

  constructor() {
    FakeXhr.all.push(this);
  }
  open(method: string, url: string): void {
    this.method = method;
    this.url = url;
  }
  setRequestHeader(name: string, value: string): void {
    this.headers[name.toLowerCase()] = value;
  }
  send(body: unknown): void {
    this.body = body;
  }
  abort(): void {
    this.aborted = true;
    this.onabort?.();
  }
  progress(loaded: number, total: number): void {
    this.upload.onprogress?.({ loaded, total, lengthComputable: total > 0 });
  }
  respond(status: number, body: unknown): void {
    this.status = status;
    this.responseText = JSON.stringify(body);
    this.onload?.();
  }
  fail(): void {
    this.onerror?.();
  }
  static reset(): void {
    FakeXhr.all = [];
  }
  static last(): FakeXhr {
    const last = FakeXhr.all[FakeXhr.all.length - 1];
    if (!last) throw new Error('no request was made');
    return last;
  }
}

/** A `fetch` the test answers one call at a time. */
export function fakeFetch() {
  const calls: { url: string; signal: AbortSignal | null | undefined }[] = [];
  const queue: (() => Promise<Response>)[] = [];
  const fetchImpl = ((input: RequestInfo | URL, init?: RequestInit) => {
    calls.push({ url: String(input), signal: init?.signal });
    const next = queue.shift();
    return next ? next() : new Promise<Response>(() => {});
  }) as typeof fetch;
  return {
    fetchImpl,
    calls,
    answer(status: number, body: unknown) {
      queue.push(() => Promise.resolve(new Response(JSON.stringify(body), { status })));
    },
    /** An answer the test gives later, by calling the returned function. */
    defer(): (status: number, body: unknown) => void {
      let give!: (response: Response) => void;
      const pending = new Promise<Response>((resolve) => {
        // eslint-disable-next-line test-flakiness/no-global-state-mutation -- the executor hands `resolve` to this call's own `give`
        give = resolve;
      });
      queue.push(() => pending);
      return (status, body) => give(new Response(JSON.stringify(body), { status }));
    },
    drop() {
      queue.push(() => Promise.reject(new TypeError('Failed to fetch')));
    },
  };
}

export const processing = (key: string) => ({ data: { videoKey: key, status: 'processing' } });
export const ready = (key: string) => ({
  data: { videoKey: key, status: 'ready', durationSeconds: 20, width: 1920, height: 1080 },
});
export const failed = (key: string, reason: string, cause?: string) => ({
  data: { videoKey: key, status: 'failed', reason, ...(cause && { cause }) },
});

export function binding(extra: Partial<VideoUploadBinding> = {}): VideoUploadBinding {
  return {
    apiBase: '/api',
    core,
    messages,
    credentials: 'include',
    xhrFactory: () => new FakeXhr() as unknown as XMLHttpRequest,
    ...extra,
  };
}
