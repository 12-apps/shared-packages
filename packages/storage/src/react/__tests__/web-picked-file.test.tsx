// @vitest-environment jsdom
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { createWebStorage } from '../create-web-storage';
import { pickerOf, previewOf, shrinkOf, shrinks } from '../picked-file';
import { PT_BR_WEB_STORAGE_MESSAGES } from '../pt-BR';
import { sendWithFetch } from '../upload-request';

/**
 * What a browser does with a picked file, at the seam the device build
 * replaces: the `File` itself is the body sent, the preview is drawn whole in
 * its box, and the browser needs nothing from a host to pick or to shrink.
 */

const KEY = 'products/minha-loja/3f2504e0-4f89-41d3-9a0c-0305e82c3301/full.webp';
const MESSAGES = PT_BR_WEB_STORAGE_MESSAGES({ limit: '8 MB' });
const LABELS = { label: MESSAGES.fieldLabel, removeLabel: MESSAGES.fieldRemove, uploadCopy: MESSAGES.field } as const;
const png = (): File => new File([new Uint8Array(64)], 'p.png', { type: 'image/png' });

function mount() {
  const bodies: unknown[] = [];
  const fetchImpl = ((_input: RequestInfo | URL, init?: RequestInit) => {
    bodies.push(init?.body);
    return Promise.resolve(new Response(JSON.stringify({ data: { imageKey: KEY } }), { status: 200 }));
  }) as typeof fetch;
  const storage = createWebStorage({ apiBase: '/api', fetchImpl, messages: () => MESSAGES });
  const keys: (string | null)[] = [];
  const view = render(<storage.ImageField {...LABELS} onChange={(key) => keys.push(key)} />);
  return { bodies, keys, view };
}

function pick(container: HTMLElement, file: File): void {
  const input = container.querySelector('input[type="file"]');
  if (!input) throw new Error('the browser field has no file input');
  fireEvent.change(input, { target: { files: [file] } });
}

beforeEach(() => {
  URL.createObjectURL = vi.fn(() => 'blob:preview');
  URL.revokeObjectURL = vi.fn();
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('a picked file in a browser', () => {
  it('sends the File itself as the body of the request', async () => {
    const { bodies, keys, view } = mount();
    const file = png();

    pick(view.container, file);

    await waitFor(() => expect(keys).toEqual([KEY]));
    expect(bodies).toHaveLength(1);
    expect(bodies[0]).toBe(file);
  });

  it('hands the bytes, not their description, to a host fetch', async () => {
    const file = png();
    const request = vi.fn<typeof fetch>(() => Promise.resolve(new Response('{}', { status: 200 })));

    const outcome = await sendWithFetch(request, '/api/storage/upload', { type: file.type, size: file.size, body: file }, new AbortController().signal);

    expect(outcome.kind).toBe('response');
    expect(request.mock.calls[0]?.[1]?.body).toBe(file);
    expect(new Headers(request.mock.calls[0]?.[1]?.headers).get('content-type')).toBe('image/png');
  });

  it('draws the picked photo whole, inside a square box', async () => {
    const { view } = mount();

    pick(view.container, png());

    const picture = await screen.findByTestId<HTMLImageElement>('storage-image-field-preview');
    expect(picture.getAttribute('src')).toBe('blob:preview');
    expect(picture.style.objectFit).toBe('contain');
    expect(picture.style.width).not.toBe('');
    expect(picture.style.height).toBe(picture.style.width);
  });

  it('needs nothing from a host to pick or to shrink', () => {
    expect(pickerOf({} as Parameters<typeof pickerOf>[0])).toEqual({});
    expect(shrinkOf({})).toEqual({});
    expect(shrinks({})).toBe(true);
  });

  it('refuses a picked file that is not a File, by name', () => {
    const device = { uri: 'file:///photo.jpg', name: 'photo.jpg' } as unknown as Parameters<typeof previewOf>[0];

    expect(() => previewOf(device)).toThrow(TypeError);
  });
});
