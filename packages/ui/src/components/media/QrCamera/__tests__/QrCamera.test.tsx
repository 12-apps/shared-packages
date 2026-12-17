/**
 * The web `QrCamera` (FUT-6993): what the component adds over the moved hook —
 * the aim frame's shape, the faults and the live flag handed up, `once`, and
 * the lens off on every exit, including a decoder that fails to load.
 *
 * The camera and the decoder are stubbed at their boundaries (`getUserMedia`,
 * `../decode`); the hook's own lifecycle is `use-qr-camera.test.tsx`'s.
 */
import { act, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { PRODUCT_CODE_FORMATS } from '../QrCamera.base';
import { QrCamera } from '../QrCamera';

const stub = vi.hoisted(() => ({
  decode: vi.fn<(frame: ImageData) => Promise<string | null>>(async () => null),
  create: vi.fn<() => Promise<(frame: ImageData) => Promise<string | null>>>(),
}));

vi.mock('../decode', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../decode')>()),
  createQrDecoder: () => stub.create(),
}));

/** A stream whose tracks count their own stops, so the lens going off is observable. */
const lens = { stopped: 0 };
const stream = { getTracks: () => [{ stop: () => (lens.stopped += 1) }] } as unknown as MediaStream;

function grant(): void {
  Object.defineProperty(navigator, 'mediaDevices', {
    configurable: true,
    value: { getUserMedia: vi.fn(async () => stream) },
  });
}

beforeEach(() => {
  lens.stopped = 0;
  stub.decode.mockReset();
  stub.decode.mockResolvedValue(null);
  stub.create.mockReset();
  stub.create.mockResolvedValue(stub.decode);
  vi.stubGlobal('isSecureContext', true);
  grant();
  Object.defineProperty(HTMLVideoElement.prototype, 'play', { configurable: true, value: vi.fn(async () => undefined) });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoWidth', { configurable: true, get: () => 640 });
  Object.defineProperty(HTMLVideoElement.prototype, 'videoHeight', { configurable: true, get: () => 480 });
  Object.defineProperty(HTMLCanvasElement.prototype, 'getContext', {
    configurable: true,
    value: () => ({
      drawImage: () => undefined,
      getImageData: (_x: number, _y: number, width: number, height: number) => ({
        data: new Uint8ClampedArray(width * height * 4),
        width,
        height,
      }),
    }),
  });
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const reticle = (): HTMLElement => screen.getByTestId('cam-reticle');
const pane = (): HTMLElement => screen.getByTestId('cam');
/** The frame's aspect ratio as the browser resolved it, spaces dropped (emotion minifies `1 / 1`). */
const ratio = (): string => window.getComputedStyle(reticle()).aspectRatio.replace(/\s/g, '');

describe('the look', () => {
  it('fills its box with a covering preview and draws a square frame for a QR', () => {
    render(<QrCamera active={false} onRead={() => undefined} dataTestId="cam" />);
    expect(window.getComputedStyle(screen.getByTestId('cam-video')).objectFit).toBe('cover');
    expect(ratio()).toBe('1/1');
  });

  it('draws a 5:2 band for a 1D ask', () => {
    render(<QrCamera active={false} formats={PRODUCT_CODE_FORMATS} onRead={() => undefined} dataTestId="cam" />);
    expect(ratio()).toBe('5/2');
  });

  it('keeps the frame from assistive tech until something hangs from it', () => {
    const view = render(<QrCamera active={false} onRead={() => undefined} dataTestId="cam" />);
    expect(reticle().getAttribute('aria-hidden')).toBe('true');
    view.rerender(
      <QrCamera active={false} onRead={() => undefined} dataTestId="cam" found aimChildren={<span>Read</span>}>
        <button type="button">Close</button>
      </QrCamera>,
    );
    expect(reticle().hasAttribute('aria-hidden')).toBe(false);
    expect(reticle().hasAttribute('data-solid')).toBe(true);
    expect(reticle().textContent).toBe('Read');
    expect(screen.getByRole('button', { name: 'Close' })).toBeTruthy();
  });
});

describe('the camera state handed up', () => {
  it('reports live once frames are read', async () => {
    const onLive = vi.fn();
    render(<QrCamera active onRead={() => undefined} onLive={onLive} dataTestId="cam" />);
    await waitFor(() => expect(onLive).toHaveBeenCalledWith(true));
    expect(pane().hasAttribute('data-live')).toBe(true);
  });

  it('reports `unsupported` on an insecure origin, before any prompt, and drops the frame', async () => {
    vi.stubGlobal('isSecureContext', false);
    const onFault = vi.fn();
    render(<QrCamera active onRead={() => undefined} onFault={onFault} dataTestId="cam" />);
    await waitFor(() => expect(onFault).toHaveBeenCalledWith('unsupported'));
    expect(navigator.mediaDevices.getUserMedia).not.toHaveBeenCalled();
    // eslint-disable-next-line test-flakiness/no-element-removal-check -- the fault is already reported above, and the frame is drawn in the same render.
    expect(screen.queryByTestId('cam-reticle')).toBeNull();
  });

  it('reports a refused prompt as `denied`', async () => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => {
          throw new DOMException('no', 'NotAllowedError');
        }),
      },
    });
    const onFault = vi.fn();
    render(<QrCamera active onRead={() => undefined} onFault={onFault} dataTestId="cam" />);
    await waitFor(() => expect(onFault).toHaveBeenCalledWith('denied'));
  });
});

describe('a retry after a fault', () => {
  const refuse = (): void => {
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(async () => {
          throw new DOMException('no', 'NotAllowedError');
        }),
      },
    });
  };

  it('clears the fault when `active` goes false, so the frame is back and a refused retry reports again', async () => {
    refuse();
    const onFault = vi.fn();
    const view = render(<QrCamera active onRead={() => undefined} onFault={onFault} dataTestId="cam" />);
    await waitFor(() => expect(onFault).toHaveBeenCalledTimes(1));
    view.rerender(<QrCamera active={false} onRead={() => undefined} onFault={onFault} dataTestId="cam" />);
    await waitFor(() => expect(screen.getByTestId('cam-reticle')).toBeTruthy());
    view.rerender(<QrCamera active onRead={() => undefined} onFault={onFault} dataTestId="cam" />);
    await waitFor(() => expect(onFault).toHaveBeenCalledTimes(2));
    expect(onFault).toHaveBeenLastCalledWith('denied');
  });

  it('reports `unsupported` again on a retry from an insecure origin', async () => {
    vi.stubGlobal('isSecureContext', false);
    const onFault = vi.fn();
    const view = render(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(onFault).toHaveBeenCalledTimes(1));
    view.rerender(<QrCamera active={false} onRead={() => undefined} onFault={onFault} />);
    view.rerender(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(onFault).toHaveBeenCalledTimes(2));
    expect(onFault).toHaveBeenLastCalledWith('unsupported');
  });
});

describe('the lens goes off on every exit', () => {
  it('when `active` goes false', async () => {
    const onLive = vi.fn();
    const view = render(<QrCamera active onRead={() => undefined} onLive={onLive} />);
    await waitFor(() => expect(onLive).toHaveBeenCalledWith(true));
    view.rerender(<QrCamera active={false} onRead={() => undefined} onLive={onLive} />);
    await waitFor(() => expect(lens.stopped).toBe(1));
    await waitFor(() => expect(onLive).toHaveBeenLastCalledWith(false));
  });

  it('on unmount', async () => {
    const onLive = vi.fn();
    const view = render(<QrCamera active onRead={() => undefined} onLive={onLive} />);
    await waitFor(() => expect(onLive).toHaveBeenCalledWith(true));
    view.unmount();
    expect(lens.stopped).toBe(1);
  });

  it('after the first read with `once`, and only then', async () => {
    stub.decode.mockResolvedValue('HELLO');
    const onRead = vi.fn();
    render(<QrCamera active once onRead={onRead} />);
    await waitFor(() => expect(onRead).toHaveBeenCalledWith('HELLO'), { timeout: 3000 });
    await waitFor(() => expect(lens.stopped).toBe(1));
    expect(onRead).toHaveBeenCalledTimes(1);
  });

  it('keeps reading after a read without `once`', async () => {
    stub.decode.mockResolvedValue('HELLO');
    const onRead = vi.fn();
    render(<QrCamera active onRead={onRead} />);
    await waitFor(() => expect(onRead.mock.calls.length).toBeGreaterThan(1), { timeout: 3000 });
    expect(lens.stopped).toBe(0);
  });

  it('when the decoder fails to load after the camera opened', async () => {
    // The camera answers first; the decoder's chunk then fails to download.
    // The stream that opened beside it must not stay on.
    const load: { fail?: (error: Error) => void } = {};
    stub.create.mockImplementation(
      () =>
        new Promise((_resolve, reject) => {
          load.fail = reject;
        }),
    );
    const onFault = vi.fn();
    render(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(load.fail).toBeTypeOf('function'));
    await act(async () => {
      await Promise.resolve();
      load.fail?.(new Error('chunk failed'));
    });
    await waitFor(() => expect(onFault).toHaveBeenCalledWith('failed'));
    expect(lens.stopped).toBe(1);
  });
});

describe('the same exits before the camera answers', () => {
  it('stops a stream that arrives after the decoder already failed', async () => {
    const prompt: { grant?: (value: MediaStream) => void } = {};
    Object.defineProperty(navigator, 'mediaDevices', {
      configurable: true,
      value: {
        getUserMedia: vi.fn(
          () =>
            new Promise<MediaStream>((resolve) => {
              prompt.grant = resolve;
            }),
        ),
      },
    });
    stub.create.mockRejectedValue(new Error('chunk failed'));
    const onFault = vi.fn();
    render(<QrCamera active onRead={() => undefined} onFault={onFault} />);
    await waitFor(() => expect(onFault).toHaveBeenCalledWith('failed'));
    await act(async () => {
      prompt.grant?.(stream);
      await Promise.resolve();
    });
    await waitFor(() => expect(lens.stopped).toBe(1));
  });
});
