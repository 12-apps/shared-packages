// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { StrictMode } from 'react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { fakeVideo, pendingPlay, rejection, type FakeVideo } from '../../__tests__/fake-video';
import type { MediaFailReason } from '../../types';
import { MediaSlot } from '../media-slot';
import type { MediaSlotProps } from '../media-slot';

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const video = (extra: Partial<MediaSlotProps> = {}) =>
  ({ kind: 'video', src: 'clip.mp4', poster: 'poster.jpg', fit: 'contain-on-blur', stallSeconds: 5, ...extra }) as MediaSlotProps;

/**
 * Renders with every `<video>` React creates wrapped (jsdom implements no
 * `play`, `pause` or `load`) and `play()` answering `play`.
 */
function mount(
  props: MediaSlotProps,
  options: { play?: () => Promise<void>; strict?: boolean } = {},
) {
  const fakes: FakeVideo[] = [];
  const original = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag: string, init?: ElementCreationOptions) => {
    const made = original(tag, init);
    if (tag === 'video') fakes.push(fakeVideo(made as HTMLVideoElement, options.play));
    return made;
  });
  const onFail = vi.fn<(reason: MediaFailReason) => void>();
  const wrap = (next: MediaSlotProps): ReactElement => {
    const slot = <MediaSlot {...next} onFail={onFail} />;
    return options.strict ? <StrictMode>{slot}</StrictMode> : slot;
  };
  const utils = render(wrap(props));
  return {
    container: utils.container,
    unmount: utils.unmount,
    onFail,
    fakes,
    get element() {
      return utils.container.querySelector('video') as HTMLVideoElement;
    },
    rerenderWith: (next: MediaSlotProps) => utils.rerender(wrap(next)),
  };
}

describe('MediaSlot video', () => {
  it('plays muted, inline and looping with no control bar', () => {
    const { element } = mount(video());
    expect(element.getAttribute('src')).toBe('clip.mp4');
    expect(element.muted).toBe(true);
    expect(element.loop).toBe(true);
    expect(element.playsInline).toBe(true);
    expect(element.hasAttribute('controls')).toBe(false);
    expect(element.getAttribute('poster')).toBe('poster.jpg');
  });

  it('draws the whole video over a blurred copy of the poster in contain-on-blur', () => {
    const { container, element } = mount(video());
    const blur = container.querySelector('[data-media-blur] img') as HTMLImageElement;
    expect(blur.getAttribute('src')).toBe('poster.jpg');
    expect(element.style.objectFit).toBe('contain');
    expect(container.querySelectorAll('video')).toHaveLength(1);
  });

  it('crops to fill in cover, with no blurred copy', () => {
    const { container, element } = mount(video({ fit: 'cover' }));
    expect(element.style.objectFit).toBe('cover');
    expect(container.querySelectorAll('[data-media-blur]')).toHaveLength(0);
  });

  it('has no blurred copy without a poster, and never a second video', () => {
    const { container } = mount(video({ poster: undefined }));
    expect(container.querySelectorAll('[data-media-blur]')).toHaveLength(0);
    expect(container.querySelectorAll('video')).toHaveLength(1);
  });

  it('uses no container query unit and no aspect-ratio property', () => {
    const { container } = mount(video());
    const styles = Array.from(container.querySelectorAll('[style]')).map((node) => node.getAttribute('style'));
    expect(styles.join(' ')).not.toMatch(/cq(w|h|i|b|min|max)|aspect-ratio|container/);
  });

  it('fires onFail once for an error, then shows the poster and nothing else', () => {
    const { element, onFail, container } = mount(video());
    fireEvent.error(element);
    fireEvent.error(element);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('error');
    expect(element.hasAttribute('src')).toBe(false);
    expect(element.style.visibility).toBe('visible');
    expect(container.querySelector('[data-testid="media-slot"]')?.getAttribute('data-media-failed')).toBe('true');
  });

  it('hides the failed video when there is no poster to fall back to', () => {
    const { element } = mount(video({ poster: undefined }));
    fireEvent.error(element);
    expect(element.style.visibility).toBe('hidden');
  });

  it('fires onFail once for a stall, and never retries', () => {
    const { element, onFail, fakes } = mount(video());
    act(() => { vi.advanceTimersByTime(5000); });
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('stall');
    act(() => { vi.advanceTimersByTime(120_000); });
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(element.hasAttribute('src')).toBe(false);
    expect(fakes[0]?.play).toHaveBeenCalledTimes(1);
  });

  it('fires onFail once for a rejected play()', async () => {
    const { onFail } = mount(video(), { play: rejection('NotAllowedError') });
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('play-rejected');
  });

  it('fires once when an error and a stall arrive together', () => {
    const { element, onFail } = mount(video({ stallSeconds: 0 }));
    fireEvent.error(element);
    act(() => { vi.advanceTimersByTime(1000); });
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('unmount stops the video, clears its source and does not call onFail', async () => {
    const pending = pendingPlay();
    const { unmount, element, onFail, fakes } = mount(video(), { play: pending.play });
    unmount();
    expect(element.hasAttribute('src')).toBe(false);
    expect(fakes[0]?.pause).toHaveBeenCalled();
    expect(fakes[0]?.load).toHaveBeenCalled();
    pending.reject('AbortError');
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(onFail).not.toHaveBeenCalled();
  });

  it('a new src after a failure is a new source: it plays and has its own verdict', () => {
    const { element, onFail, rerenderWith } = mount(video());
    fireEvent.error(element);
    expect(element.hasAttribute('src')).toBe(false);
    rerenderWith(video({ src: 'next.mp4' }));
    expect(element.getAttribute('src')).toBe('next.mp4');
    expect(element.parentElement?.getAttribute('data-media-failed')).toBe('false');
    fireEvent.error(element);
    expect(onFail).toHaveBeenCalledTimes(2);
  });

  it('does not restart a failed source when the host re-renders', () => {
    const { element, rerenderWith } = mount(video());
    fireEvent.error(element);
    rerenderWith(video());
    expect(element.hasAttribute('src')).toBe(false);
  });

  it('survives StrictMode double mount: one net playback, onFail once', () => {
    const { element, onFail } = mount(video(), { strict: true });
    expect(element.getAttribute('src')).toBe('clip.mp4');
    expect(onFail).not.toHaveBeenCalled();
    fireEvent.error(element);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(onFail).toHaveBeenCalledTimes(1);
  });

  it('StrictMode unmount still releases without a failure', () => {
    const { element, unmount, onFail } = mount(video(), { strict: true });
    unmount();
    expect(element.hasAttribute('src')).toBe(false);
    expect(onFail).not.toHaveBeenCalled();
  });
});

describe('MediaSlot image', () => {
  const image = (extra: Partial<MediaSlotProps> = {}) =>
    ({ kind: 'image', src: 'photo.jpg', fit: 'contain-on-blur', ...extra }) as MediaSlotProps;

  it('draws the whole image over a blurred copy of itself', () => {
    const { container } = mount(image());
    const shown = container.querySelector('[data-testid="media-slot-image"]') as HTMLImageElement;
    const blur = container.querySelector('[data-media-blur] img') as HTMLImageElement;
    expect(shown.getAttribute('src')).toBe('photo.jpg');
    expect(shown.style.objectFit).toBe('contain');
    expect(blur.getAttribute('src')).toBe('photo.jpg');
  });

  it('fires onFail once on a load error and falls back to the poster', () => {
    const { container, onFail } = mount(image({ poster: 'poster.jpg' }));
    const shown = container.querySelector('[data-testid="media-slot-image"]') as HTMLImageElement;
    fireEvent.error(shown);
    fireEvent.error(shown);
    expect(onFail).toHaveBeenCalledTimes(1);
    expect(onFail).toHaveBeenCalledWith('error');
    expect(shown.getAttribute('src')).toBe('poster.jpg');
  });
});
