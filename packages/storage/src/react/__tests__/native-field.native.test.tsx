import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { createWebStorage } from '../create-web-storage';
import { megabytes } from '../../limits';
import { deviceRequests, KEY, LABELS, MESSAGES, PHOTO, photo, picks, stubDeviceFiles } from './native-kit.native';

/**
 * The field as a React Native app gets it: drawn by the native components of
 * `@12-apps/ui`, with the host's picker in place of a file input and a picked
 * file that is a `uri`. Each case is something the person does with it.
 */

const FIELD = 'storage-image-field';
const picker = (): HTMLElement => screen.getByTestId(`${FIELD}-picker`);
/** Press the picker, and let its answer and the bytes' read land. */
const pressPicker = async (): Promise<void> => {
  await act(async () => void fireEvent.click(picker()));
};
/** The picture the preview draws, by the address it was given. */
const previewSource = (): string | null =>
  screen.queryByTestId(`${FIELD}-preview`)?.querySelector('img')?.getAttribute('src') ?? null;
const alertText = (): string => screen.getByTestId(`${FIELD}-error`).textContent ?? '';

function mount(options: { pick: ReturnType<typeof picks>; maxBytes?: number; previewUrl?: string }) {
  const requests = deviceRequests();
  const storage = createWebStorage({
    apiBase: '/api',
    messages: () => MESSAGES,
    pickFiles: options.pick,
    xhrFactory: requests.xhrFactory,
    maxBytes: options.maxBytes,
  });
  const changes: (string | null)[] = [];
  const view = render(
    <storage.ImageField {...LABELS} previewUrl={options.previewUrl} onChange={(key) => changes.push(key)} />,
  );
  return { ...requests, changes, view };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('the image field on a device', () => {
  it('draws the picker alone when nothing is picked, with no file input behind it', () => {
    const { view, made } = mount({ pick: picks([PHOTO]) });

    expect(picker().textContent).toContain(LABELS.label);
    expect(screen.queryByTestId(`${FIELD}-preview`)).toBeNull();
    expect(screen.queryByTestId(`${FIELD}-remove`)).toBeNull();
    expect(screen.queryByTestId(`${FIELD}-error`)).toBeNull();
    expect(view.container.querySelector('input')).toBeNull();
    expect(made).toHaveLength(0);
  });

  it('asks the host picker for one image of the accepted types', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const pick = picks([PHOTO]);
    mount({ pick });

    await pressPicker();

    expect(pick).toHaveBeenCalledWith(
      expect.objectContaining({ accept: 'image/png,image/jpeg,image/webp,image/gif', multiple: false }),
    );
  });

  it('shows the picked photo at once, sends its bytes to our own origin and hands back the key', async () => {
    const read = stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { made, request, changes } = mount({ pick: picks([PHOTO]) });

    await pressPicker();

    // The preview is the picked file itself, before any answer.
    expect(previewSource()).toBe(PHOTO.uri);
    expect(changes).toEqual([]);
    await waitFor(() => expect(made).toHaveLength(1));
    expect(read).toEqual([PHOTO.uri]);
    expect(request(0).opened).toEqual({ method: 'POST', url: '/api/uploads/image' });
    expect(request(0).headers['content-type']).toBe('image/jpeg');
    expect(request(0).body).toBeInstanceOf(Blob);
    expect((request(0).body as Blob).size).toBe(640);
    // While it goes up the picker is busy and cannot be pressed again.
    expect(picker().getAttribute('aria-busy')).toBe('true');

    await act(async () => request(0).accept());

    await waitFor(() => expect(changes).toEqual([KEY]));
    expect(previewSource()).toBe(PHOTO.uri);
    expect(picker().getAttribute('aria-busy')).not.toBe('true');
    expect(screen.getByTestId(`${FIELD}-remove`).textContent).toBe(LABELS.removeLabel);
  });

  it('changes nothing when the picker is closed without a photo', async () => {
    const read = stubDeviceFiles({});
    const { made, changes } = mount({ pick: picks(null), previewUrl: 'https://cdn.test/saved.webp' });

    await pressPicker();

    expect(previewSource()).toBe('https://cdn.test/saved.webp');
    expect(screen.queryByTestId(`${FIELD}-error`)).toBeNull();
    expect(read).toEqual([]);
    expect(made).toHaveLength(0);
    expect(changes).toEqual([]);
  });

  it('says why when the device refuses the picker, and sends nothing', async () => {
    stubDeviceFiles({});
    const { made, view } = mount({ pick: picks(new Error('Permita o acesso às fotos.')) });

    await pressPicker();

    await waitFor(() => expect(view.container.textContent).toContain('Permita o acesso às fotos.'));
    expect(screen.queryByTestId(`${FIELD}-preview`)).toBeNull();
    expect(made).toHaveLength(0);
  });

  it('puts the saved photo back and says why when the server refuses the new one', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { made, request, changes } = mount({ pick: picks([PHOTO]), previewUrl: 'https://cdn.test/saved.webp' });

    await pressPicker();
    await waitFor(() => expect(made).toHaveLength(1));
    expect(previewSource()).toBe(PHOTO.uri);
    await act(async () => request(0).answer(415, { error: 'unsupported_content_type' }));

    await waitFor(() => expect(alertText()).toBe(MESSAGES.unsupported_content_type));
    expect(previewSource()).toBe('https://cdn.test/saved.webp');
    expect(changes).toEqual([]);
  });

  it('says the connection was lost, and a second try stores the photo', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { made, request, changes } = mount({ pick: picks([PHOTO]) });

    await pressPicker();
    await waitFor(() => expect(made).toHaveLength(1));
    await act(async () => request(0).drop());
    await waitFor(() => expect(alertText()).toBe(MESSAGES.transport));
    expect(screen.queryByTestId(`${FIELD}-preview`)).toBeNull();

    // Retry: the same control, pressed again.
    await pressPicker();
    await waitFor(() => expect(made).toHaveLength(2));
    expect(screen.queryByTestId(`${FIELD}-error`)).toBeNull();
    await act(async () => request(1).accept());

    await waitFor(() => expect(changes).toEqual([KEY]));
    expect(previewSource()).toBe(PHOTO.uri);
  });

  it('refuses a file that is not an image before any request', async () => {
    const pdf = photo('contrato.pdf', { type: 'application/pdf' });
    stubDeviceFiles({ [pdf.uri]: 640 });
    const { made } = mount({ pick: picks([pdf]) });

    await pressPicker();

    await waitFor(() =>
      expect(alertText()).toBe(MESSAGES.unsupported_content_type_upfront({ contentType: 'application/pdf' })),
    );
    expect(screen.queryByTestId(`${FIELD}-preview`)).toBeNull();
    expect(made).toHaveLength(0);
  });

  it('refuses a photo over the ceiling by the bytes it really has, whatever the picker said', async () => {
    // The picker reported no size: the refusal is on what was read.
    const large = photo('grande.jpg', { size: undefined });
    stubDeviceFiles({ [large.uri]: 4096 });
    const { made } = mount({ pick: picks([large]), maxBytes: 1024 });

    await pressPicker();

    await waitFor(() =>
      expect(alertText()).toBe(
        MESSAGES.file_too_large_upfront({ size: megabytes(4096), limit: megabytes(1024) }),
      ),
    );
    expect(made).toHaveLength(0);
  });

  it('uses the type the bytes were read with when the picker named none', async () => {
    const untyped = photo('sem-tipo', { type: undefined });
    stubDeviceFiles({ [untyped.uri]: 640 }, { [untyped.uri]: 'image/png' });
    const { made, request } = mount({ pick: picks([untyped]) });

    await pressPicker();

    await waitFor(() => expect(made).toHaveLength(1));
    expect(request(0).headers['content-type']).toBe('image/png');
  });

  it('says the upload failed when the device cannot read the picked file', async () => {
    stubDeviceFiles({});
    const { made } = mount({ pick: picks([PHOTO]) });

    await pressPicker();

    await waitFor(() => expect(alertText()).toBe(MESSAGES.upload_failed));
    expect(screen.queryByTestId(`${FIELD}-preview`)).toBeNull();
    expect(made).toHaveLength(0);
  });

  it('replaces the photo with a second pick and removes it on request', async () => {
    const second = photo('outra.jpg');
    stubDeviceFiles({ [PHOTO.uri]: 640, [second.uri]: 320 });
    const { made, request, changes } = mount({ pick: picks([PHOTO], [second]) });

    await pressPicker();
    await waitFor(() => expect(made).toHaveLength(1));
    await act(async () => request(0).accept());
    await waitFor(() => expect(changes).toEqual([KEY]));

    await pressPicker();
    expect(previewSource()).toBe(second.uri);
    await waitFor(() => expect(made).toHaveLength(2));
    expect((request(1).body as Blob).size).toBe(320);
    await act(async () => request(1).accept());
    await waitFor(() => expect(changes).toEqual([KEY, KEY]));

    fireEvent.click(screen.getByTestId(`${FIELD}-remove`));

    expect(screen.queryByTestId(`${FIELD}-preview`)).toBeNull();
    expect(screen.queryByTestId(`${FIELD}-remove`)).toBeNull();
    expect(changes).toEqual([KEY, KEY, null]);
  });

  it('draws the whole upload page, and the stored key under the field', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const requests = deviceRequests();
    const storage = createWebStorage({
      apiBase: '/api',
      messages: () => MESSAGES,
      pickFiles: picks([PHOTO]),
      xhrFactory: requests.xhrFactory,
    });
    render(<storage.page />);

    expect(screen.getByTestId('storage-upload-page').textContent).toContain(MESSAGES.pageTitle);
    await pressPicker();
    await waitFor(() => expect(requests.made).toHaveLength(1));
    await act(async () => requests.request(0).accept());

    await waitFor(() => expect(screen.getByTestId(`${FIELD}-key`).textContent).toBe(KEY));
  });
});
