import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { CATALOG_IMAGE_PROFILE, optimizeImage, resetWebpSupportProbe } from '../index';
import { resetMeasuredUploadRate } from '../upload-progress';
import { sendWithXhr } from '../upload-request';
import { useUpload, type UseUploadConfig } from '../use-upload';
import { deviceRequests, heldShrinking, KEY, MESSAGES, PHOTO, photo, stubDeviceFiles } from './native-kit.native';

/**
 * The upload as a device runs it: the same request, progress and refusals as
 * the browser's, over a picked file that is a `uri`, with the shrinking the
 * host gives (or none).
 */

function mount(extra: Partial<UseUploadConfig> = {}) {
  const requests = deviceRequests();
  const hook = renderHook(() =>
    useUpload({ apiBase: '/api', maxBytes: 8 * 1024 * 1024, messages: () => MESSAGES, xhrFactory: requests.xhrFactory, ...extra }),
  );
  return { ...requests, now: () => hook.result.current };
}

/**
 * Start an upload and let the bytes' read land. The upload's own promise comes
 * back inside an object: returned bare, awaiting this would wait for the
 * upload to end.
 */
async function start(now: () => ReturnType<typeof useUpload>, file = PHOTO, options?: { optimize?: boolean }) {
  const started: Promise<string | null>[] = [];
  await act(async () => {
    started.push(now().upload(file, options));
  });
  return { result: started[0] ?? Promise.resolve(null) };
}

afterEach(() => {
  vi.unstubAllGlobals();
  resetMeasuredUploadRate();
});

describe('an upload from a device', () => {
  it('shows the bytes going up, then the wait for the answer once the last byte is sent', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { made, request, now } = mount();

    const { result } = await start(now);
    await waitFor(() => expect(made).toHaveLength(1));
    // No shrinking was given: the upload starts at the sending stage.
    expect(now().progress).toMatchObject({ stage: 'sending', fraction: 0 });
    expect(now().uploading).toBe(true);

    act(() => request(0).sent(160, 640));
    expect(now().progress).toMatchObject({ stage: 'sending', fraction: 0.25 });

    // A device never announces the body's end: the last byte is the end.
    act(() => request(0).sent(640, 640));
    expect(now().progress).toMatchObject({ stage: 'saving' });

    await act(async () => request(0).accept());
    await expect(result).resolves.toBe(KEY);
    expect(now().progress).toBeNull();
    expect(now().uploading).toBe(false);
    expect(now().error).toBeNull();
  });

  it('sends what the host shrinking returns, under the profile it was asked for', async () => {
    const small = photo('small.webp', { type: 'image/webp' });
    const read = stubDeviceFiles({ [PHOTO.uri]: 640, [small.uri]: 64 });
    const shrinkImage = vi.fn(() => Promise.resolve(small));
    const { made, request, now } = mount({ shrinkImage });

    await start(now);
    await waitFor(() => expect(made).toHaveLength(1));

    expect(shrinkImage).toHaveBeenCalledWith(PHOTO, CATALOG_IMAGE_PROFILE);
    // Both are read: the smaller of the two is what goes up.
    expect([...read].sort()).toEqual([PHOTO.uri, small.uri].sort());
    expect((request(0).body as Blob).size).toBe(64);
    expect(request(0).headers['content-type']).toBe('image/webp');
  });

  it('shows the preparing stage while the host shrinks the photo', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { shrinkImage, release } = heldShrinking(PHOTO);
    const { made, now } = mount({ shrinkImage, estimatePrepareMs: () => 2000 });

    await start(now);
    expect(now().progress).toMatchObject({ stage: 'preparing', step: 1 });
    expect(made).toHaveLength(0);

    await act(async () => release());
    await waitFor(() => expect(made).toHaveLength(1));
    expect(now().progress).toMatchObject({ stage: 'sending' });
  });

  it('sends the original when the host shrinking fails', async () => {
    const read = stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { made, request, now } = mount({ shrinkImage: () => Promise.reject(new Error('no module')) });

    await start(now);
    await waitFor(() => expect(made).toHaveLength(1));

    expect(read).toEqual([PHOTO.uri]);
    expect((request(0).body as Blob).size).toBe(640);
    expect(now().error).toBeNull();
  });

  it('sends the original when what the host shrinking made is not smaller', async () => {
    const same = photo('same.webp', { type: 'image/webp' });
    stubDeviceFiles({ [PHOTO.uri]: 640, [same.uri]: 640 });
    const { made, request, now } = mount({ shrinkImage: () => Promise.resolve(same) });

    await start(now);
    await waitFor(() => expect(made).toHaveLength(1));

    expect((request(0).body as Blob).size).toBe(640);
    expect(request(0).headers['content-type']).toBe('image/jpeg');
  });

  it('sends the original when what the host shrinking made cannot be read', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { made, request, now } = mount({ shrinkImage: () => Promise.resolve(photo('gone.webp', { type: 'image/webp' })) });

    await start(now);
    await waitFor(() => expect(made).toHaveLength(1));

    expect(request(0).headers['content-type']).toBe('image/jpeg');
    expect(now().error).toBeNull();
  });

  it('does not shrink a file the caller asked to send as it is', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const shrinkImage = vi.fn(() => Promise.resolve(photo('small.webp')));
    const { made, request, now } = mount({ shrinkImage });

    await start(now, PHOTO, { optimize: false });
    await waitFor(() => expect(made).toHaveLength(1));

    expect(shrinkImage).not.toHaveBeenCalled();
    expect((request(0).body as Blob).size).toBe(640);
  });

  it('estimates nothing for a photo whose size the picker did not report', async () => {
    const unsized = photo('sem-tamanho.jpg', { size: undefined });
    stubDeviceFiles({ [unsized.uri]: 640 });
    const { shrinkImage, release } = heldShrinking(unsized);
    const { made, now } = mount({ shrinkImage, assumedBytesPerSecond: 100 });

    await start(now, unsized);

    // No size, so no fraction and no time: the spinner, never a made-up number.
    expect(now().progress).toEqual({ stage: 'preparing', fraction: null, secondsLeft: null, step: 1, totalSecondsLeft: 0 });
    await act(async () => release());
    await waitFor(() => expect(made).toHaveLength(1));
  });

  it('cancels a running upload with no message', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { made, now } = mount();

    const { result } = await start(now);
    await waitFor(() => expect(made).toHaveLength(1));
    act(() => now().abort());

    await expect(result).resolves.toBeNull();
    expect(now().progress).toBeNull();
    expect(now().error).toBeNull();
  });

  it('says the session ended when the server answers 401', async () => {
    stubDeviceFiles({ [PHOTO.uri]: 640 });
    const { made, request, now } = mount();

    const { result } = await start(now);
    await waitFor(() => expect(made).toHaveLength(1));
    await act(async () => request(0).answer(401, {}));

    await expect(result).resolves.toBeNull();
    expect(now().error).toBe(MESSAGES.session_expired);
    expect(now().progress).toBeNull();
  });
});

describe('the request on a device', () => {
  it('says the body was sent once, however many times the last byte is reported', async () => {
    const { made, request, xhrFactory } = deviceRequests();
    const onSent = vi.fn();
    const body = new Blob([new Uint8Array(640)], { type: 'image/jpeg' });

    const outcome = sendWithXhr(xhrFactory(), '/api/storage/upload', { type: 'image/jpeg', size: 640, body }, { onProgress: vi.fn(), onSent });
    request(0).sent(320, 640);
    expect(onSent).not.toHaveBeenCalled();
    request(0).sent(640, 640);
    request(0).sent(640, 640);
    request(0).accept();

    await expect(outcome).resolves.toMatchObject({ kind: 'response' });
    expect(made).toHaveLength(1);
    expect(onSent).toHaveBeenCalledTimes(1);
  });
});

describe('the device shrinking on its own', () => {
  it('returns the picked file when the host gave no shrinking', async () => {
    // The entry's `optimizeImage` is the device's here, typed over a picked file.
    await expect(optimizeImage(PHOTO)).resolves.toBe(PHOTO);
    expect(() => resetWebpSupportProbe()).not.toThrow();
  });
});
