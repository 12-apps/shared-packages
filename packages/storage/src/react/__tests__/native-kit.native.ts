import type { PickedFile, PickFiles } from '@12-apps/ui/form/UploadButton';
import { vi } from 'vitest';

import { PT_BR_DEVICE_STORAGE_MESSAGES } from '../pt-BR';

/**
 * What the device's cases share: a picker with no device behind it, the
 * files it hands over, the bytes at their `uri`s and a request moved by hand.
 */

export const KEY = 'products/minha-loja/3f2504e0-4f89-41d3-9a0c-0305e82c3301/full.webp';
export const MESSAGES = PT_BR_DEVICE_STORAGE_MESSAGES({ limit: '8 MB' });
export const LABELS = {
  label: MESSAGES.fieldLabel,
  removeLabel: MESSAGES.fieldRemove,
  uploadCopy: MESSAGES.field,
} as const;

export const PHOTO: PickedFile = { uri: 'file:///photo.jpg', name: 'photo.jpg', type: 'image/jpeg', size: 640 };

export const photo = (name: string, over: Partial<PickedFile> = {}): PickedFile => ({
  ...PHOTO,
  uri: `file:///${name}`,
  name,
  ...over,
});

/** A picker that answers with each of `answers` in turn, the last one again after that. */
export function picks(...answers: (readonly PickedFile[] | null | Error)[]): ReturnType<typeof vi.fn<PickFiles>> {
  const picker: ReturnType<typeof vi.fn<PickFiles>> = vi.fn<PickFiles>(() => {
    // The call being answered is already counted.
    const answer = answers[Math.min(picker.mock.calls.length, answers.length) - 1];
    return answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer);
  });
  return picker;
}

/**
 * What the device reads at a `uri`: `sizes` bytes of each named file, typed as
 * the device types them (`types`, default JPEG). A `uri` in neither cannot be read.
 */
export function stubDeviceFiles(sizes: Record<string, number>, types: Record<string, string> = {}): string[] {
  const read: string[] = [];
  vi.stubGlobal('fetch', (input: RequestInfo | URL) => {
    const uri = String(input);
    read.push(uri);
    const size = sizes[uri];
    if (size === undefined) return Promise.reject(new TypeError('Network request failed'));
    const body = new Blob([new Uint8Array(size)], { type: types[uri] ?? 'image/jpeg' });
    return Promise.resolve({ blob: () => Promise.resolve(body) } as Response);
  });
  return read;
}

/** A host shrinking that answers only when released, so a case can look at the wait. */
export function heldShrinking(answer: PickedFile): { shrinkImage: () => Promise<PickedFile>; release: () => void } {
  const waiting: (() => void)[] = [];
  return {
    shrinkImage: vi.fn(() => new Promise<PickedFile>((resolve) => waiting.push(() => resolve(answer)))),
    release: () => waiting.forEach((answerNow) => answerNow()),
  };
}

type Handler = ((event: { loaded: number; total: number; lengthComputable: boolean }) => void) | null;

/** A device's request: it reports the bytes sent, and never that the body ended. */
export class DeviceXhr {
  upload: { onprogress: Handler; onload: (() => void) | null } = { onprogress: null, onload: null };
  onload: (() => void) | null = null;
  onerror: (() => void) | null = null;
  ontimeout: (() => void) | null = null;
  onabort: (() => void) | null = null;
  status = 0;
  responseText = '';
  opened: { method: string; url: string } | null = null;
  headers: Record<string, string> = {};
  body: unknown = null;

  open(method: string, url: string): void {
    this.opened = { method, url };
  }

  setRequestHeader(name: string, value: string): void {
    this.headers[name] = value;
  }

  getResponseHeader(): string | null {
    return 'application/json';
  }

  send(body: unknown): void {
    this.body = body;
  }

  abort(): void {
    this.onabort?.();
  }

  sent(loaded: number, total: number): void {
    this.upload.onprogress?.({ loaded, total, lengthComputable: true });
  }

  answer(status: number, payload: unknown): void {
    this.status = status;
    this.responseText = JSON.stringify(payload);
    this.onload?.();
  }

  accept(): void {
    this.answer(200, { data: { imageKey: KEY } });
  }

  drop(): void {
    this.onerror?.();
  }
}

/** The requests a storage makes, in order, and the factory that makes them. */
export function deviceRequests(): {
  made: DeviceXhr[];
  /** The request at this place, which must have been made. */
  request: (index: number) => DeviceXhr;
  xhrFactory: () => XMLHttpRequest;
} {
  const made: DeviceXhr[] = [];
  return {
    made,
    request: (index) => {
      const xhr = made[index];
      if (!xhr) throw new Error(`no request #${index + 1} was made (${made.length} so far)`);
      return xhr;
    },
    xhrFactory: () => {
      const xhr = new DeviceXhr();
      made.push(xhr);
      return xhr as unknown as XMLHttpRequest;
    },
  };
}
