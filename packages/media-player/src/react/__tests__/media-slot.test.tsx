// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeVideo, rejection, type FakeVideo } from '../../__tests__/fake-video';
import type { MediaFailReason } from '../../types';
import { MediaSlot } from '../media-slot';

/** Every `<video>` the suite renders is wrapped before React effects run. */
const fakes: FakeVideo[] = [];
let playResult: () => Promise<void> = () => Promise.resolve();
const original = document.createElement.bind(document);

beforeEach(() => {
  vi.useFakeTimers();
  fakes.length = 0;
  playResult = () => Promise.resolve();
  vi.spyOn(document, 'createElement').mockImplementation((tag: string, options?: ElementCreationOptions) => {
    const element = original(tag, options);
    if (tag === 'video') fakes.push(fakeVideo(element as HTMLVideoElement, () => playResult()));
    return element;
  });
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const video = (extra: Partial<Parameters<typeof MediaSlot>[0]> = {}) =>
  ({ kind: 'video', src: 'clip.mp4', poster: 'poster.jpg', fit: 'contain-on-blur', stallSeconds: 5, ...extra }) as Parameters<typeof MediaSlot>[0];

function setup(props = video()) {
  const onFail = vi.fn<(reason: MediaFailReason) => void>();
  const view = render(<MediaSlot {...props} onFail={onFail} />);
  const element = view.container.querySelector('video') as HTMLVideoElement;
  return { ...view, onFail, element, rerenderWith: (next: Parameters<typeof MediaSlot>[0]) => view.rerender(<MediaSlot {...next} onFail={onFail} />) };
}

describe('MediaSlot video', () => {
  it('plays muted, inline and looping with no control bar', () => {
    const { element } = setup();
    expect(element.getAttribute('src')).toBe('clip.mp4');
    expect(element.muted).toBe(true);
    expect(element.loop).toBe(true);
    expect(element.playsInline).toBe(true);
    expect(element.hasAttribute('controls')).toBe(false);
    expect(element.getAttribute('poster')).toBe('poster.jpg');
  });

  it('draws the whole video over a blurred copy of the poster in contain-on-blur', () => {
    const { container, element } = setup();
    const blur = container.querySelector('[data-media-blur] img') as HTMLImageElement;
    expect(blur.getAttribute('src')).toBe('poster.jpg');
    expect(element.style.objectFit).toBe('contain');
    expect(container.querySelectorAll('video')).toHaveLength(1);
  });

  it('crops to fill in cover, with no blurred copy', () => {
    const { container, element } = setup(video({ fit: 'cover' }));
    expect(element.style.objectFit).toBe('cover');
    expect(container.querySelector('[data-media-blur]')).toBeNull();
  });

  it('has no blurred copy without a poster, and never a second video', () => {
    const { container } = setup(video({ poster: undefined }));
    expect(container.querySelector('[data-media-blur]')).toBeNull();
    expect(container.querySelectorAll('video')).toHaveLength(1);
  });

  it('uses no container query unit and no aspect-ratio property', () => {
    const { container } = setup();
    const styles = Array.from(container.querySelectorAll('[style]')).map((node) => node.getAttribute('style'));
    expect(styles.join(' ')).not.toMatch(/cq(w|h|i|b|min|max)|aspect-ratio|container/);
  });

  it('fires onFail once for an error, then shows the poster and nothing else', () => {
    const { element, onFail, container } = setup();
    fireEvent.error(element);
    fireEvent.error(element);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('error');
    expect(element.hasAttribute('src')).toBe(false);
    expect(element.style.visibility).toBe('visible');
    expect(container.querySelector('[data-testid="media-slot"]')?.getAttribute('data-media-failed')).toBe('true');
  });

  it('hides the failed video when there is no poster to fall back to', () => {
    const { element } = setup(video({ poster: undefined }));
    fireEvent.error(element);
    expect(element.style.visibility).toBe('hidden');
  });

  it('fires onFail once for a stall, and never retries', () => {
    const { element, onFail } = setup();
    act(() => { vi.advanceTimersByTime(5000); });
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('stall');
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(element.hasAttribute('src')).toBe(false);
    expect(fakes[0]?.play).toHaveBeenCalledTimes(1);
  });

  it('fires onFail once for a rejected play()', async () => {
    playResult = rejection('NotAllowedError');
    const { onFail } = setup();
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('play-rejected');
  });

  it('fires once when an error and a stall arrive together', () => {
    const { element, onFail } = setup(video({ stallSeconds: 0 }));
    fireEvent.error(element);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('unmount stops the video, clears its source and does not call onFail', async () => {
    let rejectPlay: (reason: unknown) => void = () => undefined;
    playResult = () => new Promise<void>((_, reject) => { rejectPlay = reject; });
    const { unmount, element, onFail } = setup();
    unmount();
    expect(element.hasAttribute('src')).toBe(false);
    expect(fakes[0]?.pause).toHaveBeenCalled();
    expect(fakes[0]?.load).toHaveBeenCalled();
    rejectPlay(Object.assign(new Error('interrupted'), { name: 'AbortError' }));
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(onFail).not.toHaveBeenCalled();
  });

  it('a new src after a failure is a new source: it plays and has its own verdict', () => {
    const { element, onFail, rerenderWith } = setup();
    fireEvent.error(element);
    expect(element.hasAttribute('src')).toBe(false);
    rerenderWith(video({ src: 'next.mp4' }));
    expect(element.getAttribute('src')).toBe('next.mp4');
    expect(element.parentElement?.getAttribute('data-media-failed')).toBe('false');
    fireEvent.error(element);
    expect(onFail).toHaveBeenCalledTimes(2);
  });

  it('does not restart a failed source when only the host callback changes', () => {
    const { element, rerenderWith } = setup();
    fireEvent.error(element);
    rerenderWith(video());
    expect(element.hasAttribute('src')).toBe(false);
  });

  it('survives StrictMode double mount: one net playback, onFail once', () => {
    const onFail = vi.fn<(reason: MediaFailReason) => void>();
    const view = render(<StrictMode><MediaSlot {...video()} onFail={onFail} /></StrictMode>);
    const element = view.container.querySelector('video') as HTMLVideoElement;
    expect(element.getAttribute('src')).toBe('clip.mp4');
    expect(onFail).not.toHaveBeenCalled();
    fireEvent.error(element);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('StrictMode unmount still releases without a failure', () => {
    const onFail = vi.fn<(reason: MediaFailReason) => void>();
    const view = render(<StrictMode><MediaSlot {...video()} onFail={onFail} /></StrictMode>);
    const element = view.container.querySelector('video') as HTMLVideoElement;
    view.unmount();
    expect(element.hasAttribute('src')).toBe(false);
    expect(onFail).not.toHaveBeenCalled();
  });
});

describe('MediaSlot image', () => {
  const image = (extra: Partial<Parameters<typeof MediaSlot>[0]> = {}) =>
    ({ kind: 'image', src: 'photo.jpg', fit: 'contain-on-blur', ...extra }) as Parameters<typeof MediaSlot>[0];

  it('draws the whole image over a blurred copy of itself', () => {
    const { container } = render(<MediaSlot {...image()} />);
    const shown = container.querySelector('[data-testid="media-slot-image"]') as HTMLImageElement;
    const blur = container.querySelector('[data-media-blur] img') as HTMLImageElement;
    expect(shown.getAttribute('src')).toBe('photo.jpg');
    expect(shown.style.objectFit).toBe('contain');
    expect(blur.getAttribute('src')).toBe('photo.jpg');
  });

  it('fires onFail once on a load error and falls back to the poster', () => {
    const onFail = vi.fn<(reason: MediaFailReason) => void>();
    const { container } = render(<MediaSlot {...image({ poster: 'poster.jpg' })} onFail={onFail} />);
    const shown = container.querySelector('[data-testid="media-slot-image"]') as HTMLImageElement;
    fireEvent.error(shown);
    fireEvent.error(shown);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('error');
    expect(shown.getAttribute('src')).toBe('poster.jpg');
  });
});
