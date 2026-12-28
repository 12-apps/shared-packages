// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { StrictMode, useLayoutEffect } from 'react';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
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
  const wrap = (next: MediaSlotProps, callback: (reason: MediaFailReason) => void = onFail): ReactElement => {
    const slot = <MediaSlot {...next} onFail={callback} />;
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
    rerenderWith: (next: MediaSlotProps, callback?: (reason: MediaFailReason) => void) => utils.rerender(wrap(next, callback)),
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
    const m = mount(video());
    fireEvent.error(m.element);
    expect(m.element.hasAttribute('src')).toBe(false);
    m.rerenderWith(video({ src: 'next.mp4' }));
    expect(m.element.getAttribute('src')).toBe('next.mp4');
    expect(m.element.parentElement?.getAttribute('data-media-failed')).toBe('false');
    fireEvent.error(m.element);
    expect(m.onFail).toHaveBeenCalledTimes(2);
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
    ({ kind: 'image', src: 'photo.jpg', fit: 'contain-on-blur', stallSeconds: 5, ...extra }) as MediaSlotProps;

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
    const poster = container.querySelector('[data-testid="media-slot-poster"]') as HTMLImageElement;
    expect(poster.getAttribute('src')).toBe('poster.jpg');
    expect(poster.style.visibility).toBe('visible');
    expect(shown.style.visibility).toBe('hidden');
    expect(shown.hasAttribute('src')).toBe(false);
  });
});

describe('MediaSlot attempts', () => {
  it('a, b, a: the source that failed once plays and reports again when the host returns to it', () => {
    const m = mount(video({ src: 'a.mp4' }));
    fireEvent.error(m.element);
    m.rerenderWith(video({ src: 'b.mp4' }));
    expect(m.element.getAttribute('src')).toBe('b.mp4');
    m.rerenderWith(video({ src: 'a.mp4' }));
    expect(m.element.getAttribute('src')).toBe('a.mp4');
    expect(m.element.parentElement?.getAttribute('data-media-failed')).toBe('false');
    fireEvent.error(m.element);
    expect(m.onFail).toHaveBeenCalledTimes(2);
  });

  it('a change of kind is a new attempt: an image that failed on x then plays x as a video', () => {
    const m = mount({ kind: 'image', src: 'x', fit: 'cover', poster: 'p.jpg', stallSeconds: 5 });
    fireEvent.error(m.container.querySelector('img[data-testid="media-slot-image"]') as HTMLImageElement);
    m.rerenderWith(video({ src: 'x' }));
    expect(m.element.getAttribute('src')).toBe('x');
    expect(m.element.parentElement?.getAttribute('data-media-failed')).toBe('false');
  });

  it('a stall of the old slide never reaches the new slide: the callback of b is not called for a', () => {
    const forA = vi.fn();
    const forB = vi.fn();
    const m = mount(video({ src: 'a.mp4' }));
    m.rerenderWith(video({ src: 'a.mp4' }), forA);
    m.rerenderWith(video({ src: 'b.mp4' }), forB);
    act(() => { vi.advanceTimersByTime(4999); });
    expect(forA).not.toHaveBeenCalled();
    expect(forB).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(forB).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('an old timer due inside the commit of the new source reaches neither callback', () => {
    const forA = vi.fn();
    const forB = vi.fn();
    // The host moves the clock in its own layout effect, so the old slide's stall timer is due
    // between the commit and the passive effects: the moment a passive guard release would miss.
    function Host({ src, due, onFail }: { src: string; due: boolean; onFail: () => void }): ReactElement {
      useLayoutEffect(() => {
        if (due) vi.advanceTimersByTime(1);
      });
      return <MediaSlot {...video({ src })} onFail={onFail} />;
    }
    const m = mount(video({ src: 'a.mp4' }));
    m.unmount();
    const { rerender } = render(<Host src="a.mp4" due={false} onFail={forA} />);
    act(() => { vi.advanceTimersByTime(4999); });
    rerender(<Host src="b.mp4" due onFail={forB} />);
    expect(forA).not.toHaveBeenCalled();
    expect(forB).not.toHaveBeenCalled();
  });

  it('the old guard is released with the new render: its error does not fail the new slide', () => {
    const m = mount(video({ src: 'a.mp4' }));
    const old = m.element;
    m.rerenderWith(video({ src: 'b.mp4' }));
    fireEvent.error(old);
    expect(m.onFail).not.toHaveBeenCalled();
    expect(m.element.parentElement?.getAttribute('data-media-failed')).toBe('false');
  });

  it('a new onFail between renders is the one called, and the old one is not', () => {
    const first = vi.fn();
    const second = vi.fn();
    const m = mount(video(), {});
    m.rerenderWith(video(), first);
    m.rerenderWith(video(), second);
    fireEvent.error(m.element);
    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('error');
  });

  it('a new stallSeconds does not restart the video, and the new value counts at the next arm', () => {
    const m = mount(video({ stallSeconds: 5 }));
    const first = m.fakes[0];
    act(() => { vi.advanceTimersByTime(3000); });
    m.rerenderWith(video({ stallSeconds: 3 }));
    expect(m.fakes).toHaveLength(1);
    expect(first?.play).toHaveBeenCalledTimes(1);
    expect(m.element.getAttribute('src')).toBe('clip.mp4');
    first?.tick(1);
    act(() => { vi.advanceTimersByTime(2999); });
    expect(m.onFail).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(m.onFail).toHaveBeenCalledWith('stall');
  });

  it('fit, poster and alt changes do not restart the video either', () => {
    const m = mount(video());
    m.rerenderWith(video({ fit: 'cover', poster: 'other.jpg', alt: 'x' }));
    expect(m.fakes).toHaveLength(1);
    expect(m.fakes[0]?.play).toHaveBeenCalledTimes(1);
    expect(m.fakes[0]?.load).not.toHaveBeenCalled();
  });

  it('the stall window is the host seconds times 1000', () => {
    const m = mount(video({ stallSeconds: 2 }));
    act(() => { vi.advanceTimersByTime(1999); });
    expect(m.onFail).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(m.onFail).toHaveBeenCalledWith('stall');
  });

  it('after a failure and after an unmount no timer or listener is left', () => {
    const failed = mount(video());
    const spy = vi.spyOn(failed.element, 'removeEventListener');
    fireEvent.error(failed.element);
    expect(vi.getTimerCount()).toBe(0);
    expect(spy.mock.calls.map((call) => call[0]).sort()).toEqual(['error', 'seeked', 'timeupdate']);
    cleanup();
    const gone = mount(video());
    const spyGone = vi.spyOn(gone.element, 'removeEventListener');
    gone.unmount();
    expect(vi.getTimerCount()).toBe(0);
    expect(spyGone.mock.calls.map((call) => call[0]).sort()).toEqual(['error', 'seeked', 'timeupdate']);
  });

  it('StrictMode: a source that fails is still reported once, and a b after it plays', () => {
    const m = mount(video({ src: 'a.mp4' }), { strict: true });
    fireEvent.error(m.element);
    m.rerenderWith(video({ src: 'b.mp4' }));
    expect(m.onFail).toHaveBeenCalledTimes(1);
    expect(m.element.getAttribute('src')).toBe('b.mp4');
    act(() => { vi.advanceTimersByTime(5000); });
    expect(m.onFail).toHaveBeenCalledTimes(2);
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('MediaSlot style', () => {
  it('blurs and darkens the copy, scaled up from a quarter to cover the slot', () => {
    const { container } = mount(video());
    const box = container.querySelector('[data-media-blur]') as HTMLElement;
    const img = box.querySelector('img') as HTMLImageElement;
    expect(img.style.filter).toMatch(/blur\(\d+px\)/);
    expect(img.style.filter).toMatch(/brightness\(0?\.\d+\)/);
    expect(box.style.width).toBe('25%');
    expect(box.style.transform).toMatch(/scale\(4\.4\)/);
  });
});

const imageProps = (extra: Partial<MediaSlotProps> = {}) =>
  ({ kind: 'image', src: 'photo.jpg', fit: 'contain-on-blur', stallSeconds: 5, ...extra }) as MediaSlotProps;
const q = (container: HTMLElement, id: string) => container.querySelector(`[data-testid="media-slot-${id}"]`) as HTMLImageElement | null;

describe('MediaSlot poster failure is not a source failure', () => {
  it('ignores an error event the video does not own (Chromium 90 poster), and keeps playing', () => {
    const m = mount(video());
    m.fakes[0]?.setError(null);
    fireEvent.error(m.element);
    expect(m.onFail).not.toHaveBeenCalled();
    expect(m.element.getAttribute('src')).toBe('clip.mp4');
    expect(m.fakes[0]?.pause).not.toHaveBeenCalled();
    m.fakes[0]?.setError({ code: 4 });
    fireEvent.error(m.element);
    expect(m.onFail).toHaveBeenCalledWith('error');
  });
});

describe('MediaSlot nothing broken is visible', () => {
  it('image and poster both failing: both hidden or gone, onFail once', () => {
    const m = mount(imageProps({ poster: 'poster.jpg' }));
    fireEvent.error(q(m.container, 'image') as HTMLElement);
    fireEvent.error(q(m.container, 'poster') as HTMLElement);
    expect(m.onFail).toHaveBeenCalledTimes(1);
    expect(q(m.container, 'poster')).toBeNull();
    expect((q(m.container, 'image') as HTMLElement).style.visibility).toBe('hidden');
  });

  it('a blurred copy that fails removes itself', () => {
    const m = mount(video());
    fireEvent.error(m.container.querySelector('[data-media-blur] img') as HTMLElement);
    expect(m.container.querySelectorAll('[data-media-blur]')).toHaveLength(0);
    expect(m.onFail).not.toHaveBeenCalled();
  });

  it('an image is hidden until it has loaded, then shown', () => {
    const m = mount(imageProps());
    expect((q(m.container, 'image') as HTMLElement).style.visibility).toBe('hidden');
    fireEvent.load(q(m.container, 'image') as HTMLElement);
    expect((q(m.container, 'image') as HTMLElement).style.visibility).toBe('visible');
  });
});

describe('MediaSlot source change leaves nothing of the old slide', () => {
  it('a new src gives new media and blur nodes, and the old video is released', () => {
    const m = mount(video({ src: 'a.mp4', poster: 'a.jpg' }));
    const oldVideo = m.element;
    const oldBlur = m.container.querySelector('[data-media-blur]');
    m.rerenderWith(video({ src: 'b.mp4', poster: 'b.jpg' }));
    expect(m.element).not.toBe(oldVideo);
    expect(m.container.querySelector('[data-media-blur]')).not.toBe(oldBlur);
    expect(m.container.querySelectorAll('[data-media-blur] img')).toHaveLength(1);
    expect(m.container.querySelector('[data-media-blur] img')?.getAttribute('src')).toBe('b.jpg');
    expect(oldVideo.hasAttribute('src')).toBe(false);
    expect(m.container.querySelectorAll('video')).toHaveLength(1);
  });

  it('image to image: the old image node is gone, not kept until the new one loads', () => {
    const m = mount(imageProps({ src: 'a.jpg' }));
    fireEvent.load(q(m.container, 'image') as HTMLElement);
    const old = q(m.container, 'image');
    m.rerenderWith(imageProps({ src: 'b.jpg' }));
    const next = q(m.container, 'image') as HTMLElement;
    expect(next).not.toBe(old);
    expect(next.style.visibility).toBe('hidden');
    expect(m.container.querySelector('[data-media-blur] img')?.getAttribute('src')).toBe('b.jpg');
  });

  it('a new blur source under the same attempt is a new node (poster change)', () => {
    const m = mount(video({ poster: 'a.jpg' }));
    const old = m.container.querySelector('[data-media-blur]');
    m.rerenderWith(video({ poster: 'b.jpg' }));
    expect(m.container.querySelector('[data-media-blur]')).not.toBe(old);
    expect(m.fakes).toHaveLength(1);
  });
});

describe('MediaSlot image loading', () => {
  it('draws the poster only after a short grace, so a fast load shows none', () => {
    const m = mount(imageProps({ poster: 'poster.jpg' }));
    expect((q(m.container, 'poster') as HTMLElement).style.visibility).toBe('hidden');
    act(() => { vi.advanceTimersByTime(199); });
    expect((q(m.container, 'poster') as HTMLElement).style.visibility).toBe('hidden');
    act(() => { vi.advanceTimersByTime(1); });
    expect((q(m.container, 'poster') as HTMLElement).style.visibility).toBe('visible');
    fireEvent.load(q(m.container, 'image') as HTMLElement);
    expect((q(m.container, 'poster') as HTMLElement).style.visibility).toBe('hidden');
    expect((q(m.container, 'image') as HTMLElement).style.visibility).toBe('visible');
  });

  it('an image that does not load within stallSeconds is a stall, once, and falls back to the poster', () => {
    const m = mount(imageProps({ poster: 'poster.jpg', stallSeconds: 3 }));
    act(() => { vi.advanceTimersByTime(2999); });
    expect(m.onFail).not.toHaveBeenCalled();
    act(() => { vi.advanceTimersByTime(1); });
    expect(m.onFail).toHaveBeenCalledTimes(1);
    expect(m.onFail).toHaveBeenCalledWith('stall');
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(m.onFail).toHaveBeenCalledTimes(1);
    expect((q(m.container, 'poster') as HTMLElement).style.visibility).toBe('visible');
    expect(q(m.container, 'image')?.hasAttribute('src')).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('a loaded image never stalls, and leaves no timer', () => {
    const m = mount(imageProps({ stallSeconds: 3 }));
    fireEvent.load(q(m.container, 'image') as HTMLElement);
    expect(vi.getTimerCount()).toBe(0);
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(m.onFail).not.toHaveBeenCalled();
  });

  it.each([0, -1, Number.NaN, Number.POSITIVE_INFINITY])('stallSeconds %s turns the image stall off', (stallSeconds) => {
    const m = mount(imageProps({ stallSeconds }));
    act(() => { vi.advanceTimersByTime(600_000); });
    expect(m.onFail).not.toHaveBeenCalled();
  });

  it('hidden page time is not an image stall', () => {
    const m = mount(imageProps({ stallSeconds: 3 }));
    act(() => { vi.advanceTimersByTime(2000); });
    Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); vi.advanceTimersByTime(600_000); });
    expect(m.onFail).not.toHaveBeenCalled();
    Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true });
    act(() => { document.dispatchEvent(new Event('visibilitychange')); vi.advanceTimersByTime(3000); });
    expect(m.onFail).toHaveBeenCalledWith('stall');
  });

  it('an empty image src is an error at once, and renders no src', () => {
    const m = mount(imageProps({ src: '', poster: 'poster.jpg' }));
    expect(m.onFail).toHaveBeenCalledTimes(1);
    expect(m.onFail).toHaveBeenCalledWith('error');
    expect(q(m.container, 'image')?.hasAttribute('src')).toBe(false);
  });

  it('an empty video src is an error at once, with nothing played', () => {
    const m = mount(video({ src: '' }));
    expect(m.onFail).toHaveBeenCalledWith('error');
    expect(m.fakes[0]?.play).not.toHaveBeenCalled();
  });

  it('StrictMode: an image that stalls reports once', () => {
    const m = mount(imageProps({ stallSeconds: 2 }), { strict: true });
    act(() => { vi.advanceTimersByTime(2000); });
    expect(m.onFail).toHaveBeenCalledTimes(1);
  });
});

const attr = (root: ParentNode, selector: string, name: string): string | null => root.querySelector(selector)?.getAttribute(name) ?? null;
const count = (root: ParentNode, selector: string): number => root.querySelectorAll(selector).length;

/**
 * A server-rendered page: the markup is on screen before React hydrates, so an image
 * that failed in between has lost its `error` event. jsdom loads no images, so the
 * element's state is stubbed the way a browser reports it: `complete` with no pixels.
 */
describe('MediaSlot hydrated from a server render', () => {
  const imageState = (broken: (src: string) => boolean, loaded: (src: string) => boolean = () => false) => {
    const address = (node: HTMLImageElement) => node.getAttribute('src') ?? '';
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockImplementation(function (this: HTMLImageElement) {
      return broken(address(this)) || loaded(address(this));
    });
    vi.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockImplementation(function (this: HTMLImageElement) {
      return loaded(address(this)) ? 64 : 0;
    });
  };
  const hydrate = (props: MediaSlotProps) => {
    const onFail = vi.fn<(reason: MediaFailReason) => void>();
    const container = document.createElement('div');
    document.body.appendChild(container);
    container.innerHTML = renderToString(<MediaSlot {...props} onFail={onFail} />);
    act(() => { hydrateRoot(container, <MediaSlot {...props} onFail={onFail} />); });
    return { container, onFail };
  };
  const imageSlot = (extra: Partial<MediaSlotProps> = {}) =>
    ({ kind: 'image', src: '/none.png', poster: '/nop.png', fit: 'contain-on-blur', stallSeconds: 4, ...extra }) as MediaSlotProps;

  it('an image that failed before hydration reports error at once, once, with the signal on or off', () => {
    imageState(() => true);
    for (const stallSeconds of [4, 0]) {
      const { onFail } = hydrate(imageSlot({ stallSeconds }));
      act(() => { vi.advanceTimersByTime(20_000); });
      expect(onFail.mock.calls).toEqual([['error']]);
    }
  });

  it('a poster and a blurred copy that failed before hydration are removed', () => {
    imageState(() => true);
    const { container } = hydrate(imageSlot());
    expect(count(container, '[data-testid="media-slot-poster"]')).toBe(0);
    expect(count(container, '[data-media-blur]')).toBe(0);
  });

  it('a video\'s blurred copy that failed before hydration is removed, and the video plays on', () => {
    imageState((src) => src === 'poster.jpg');
    // React warns that the server markup lacks `muted` (the attribute is not server-rendered); jsdom has no play().
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    const { container, onFail } = hydrate(video());
    expect(count(container, '[data-media-blur]')).toBe(0);
    expect(onFail).not.toHaveBeenCalled();
  });

  it('an image that loaded before hydration keeps working: no failure, no stall, nothing removed', () => {
    imageState(() => false, () => true);
    const { container, onFail } = hydrate(imageSlot());
    act(() => { vi.advanceTimersByTime(60_000); });
    expect(onFail).not.toHaveBeenCalled();
    expect(count(container, '[data-media-blur]')).toBe(1);
    expect(attr(container, '[data-testid="media-slot-image"]', 'style')).not.toContain('hidden');
  });

  it('an image still loading at hydration is not judged early', () => {
    vi.spyOn(HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(false);
    const { container, onFail } = hydrate(imageSlot());
    act(() => { vi.advanceTimersByTime(3999); });
    expect(onFail).not.toHaveBeenCalled();
    expect(count(container, '[data-media-blur]')).toBe(1);
    act(() => { vi.advanceTimersByTime(1); });
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('an image with no address reports one error, from the empty-src rule (complete is true with no src)', () => {
    imageState(() => true);
    const { container, onFail } = hydrate(imageSlot({ src: '', poster: undefined, fit: 'cover' }));
    expect(onFail.mock.calls).toEqual([['error']]);
    expect(count(container, 'img')).toBe(1);
  });
});

const posterImage = (poster: string) =>
  ({ kind: 'image', src: 'x.png', poster, fit: 'contain-on-blur', stallSeconds: 5 }) as MediaSlotProps;

describe('MediaSlot a new poster after a broken one', () => {
  it('is drawn: the poster is keyed by its URL, as the blurred copy is', () => {
    const m = mount(posterImage('bad.png'));
    fireEvent.error(q(m.container, 'poster') as HTMLElement);
    expect(q(m.container, 'poster')).toBeNull();
    // eslint-disable-next-line test-flakiness/no-test-isolation -- false positive: `m` is local to this case, the rule misreads the re-render after a removal
    m.rerenderWith(posterImage('good.png'));
    expect(q(m.container, 'poster')?.getAttribute('src')).toBe('good.png');
    expect(m.onFail).not.toHaveBeenCalled();
  });

  it('a new blurred copy after a broken one is drawn too (a video poster change)', () => {
    const m = mount(video({ poster: 'bad.jpg' }));
    fireEvent.error(m.container.querySelector('[data-media-blur] img') as HTMLElement);
    expect(count(m.container, '[data-media-blur]')).toBe(0);
    m.rerenderWith(video({ poster: 'good.jpg' }));
    expect(attr(m.container, '[data-media-blur] img', 'src')).toBe('good.jpg');
    expect(m.onFail).not.toHaveBeenCalled();
  });
});
