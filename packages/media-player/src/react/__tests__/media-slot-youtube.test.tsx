// @vitest-environment jsdom
import { act, cleanup, fireEvent, render } from '@testing-library/react';
import { StrictMode } from 'react';
import type { ReactElement } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { FakePlayer, installFakeYouTube, removeFakeYouTube } from '../../__tests__/fake-youtube';
import type { MediaFailReason } from '../../types';
import { MediaSlot } from '../media-slot';
import type { MediaSlotProps } from '../media-slot';

const ID = 'dQw4w9WgXcQ';
const OTHER = 'aqz-KE-bpKQ';

beforeEach(() => {
  vi.useFakeTimers();
  removeFakeYouTube();
  installFakeYouTube();
});
afterEach(async () => {
  cleanup();
  // The loader's pending request is module state: let one still waiting give up, so the next test starts clean.
  await vi.advanceTimersByTimeAsync(61_000);
  removeFakeYouTube();
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const youtube = (extra: Partial<MediaSlotProps> = {}) =>
  ({ kind: 'youtube', videoId: ID, fit: 'contain-on-blur', stallSeconds: 5, ...extra }) as MediaSlotProps;

function mount(props: MediaSlotProps, options: { strict?: boolean } = {}) {
  const onFail = vi.fn<(reason: MediaFailReason) => void>();
  const wrap = (next: MediaSlotProps, callback: (reason: MediaFailReason) => void = onFail): ReactElement => {
    const slot = <MediaSlot {...next} onFail={callback} />;
    return options.strict ? <StrictMode>{slot}</StrictMode> : slot;
  };
  const utils = render(wrap(props));
  return {
    ...utils,
    onFail,
    rerenderWith: (next: MediaSlotProps) => utils.rerender(wrap(next)),
    get frameHost() {
      return utils.container.querySelector('[data-testid="media-slot-youtube"]') as HTMLElement;
    },
    get poster() {
      return utils.container.querySelector('[data-testid="media-slot-poster"]') as HTMLImageElement | null;
    },
    /** The still in the video's shape, while it is on its way. */
    get coming() {
      return utils.container.querySelector('[data-testid="media-slot-still"]') as HTMLImageElement | null;
    },
  };
}

const unmountSlot = (target: { unmount: () => void }): void => target.unmount();
const changeSlot = (target: { rerenderWith: (next: MediaSlotProps) => void }, next: MediaSlotProps): void => target.rerenderWith(next);
const settle = async (): Promise<void> => {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(0);
  });
};
const player = (index = 0): FakePlayer => FakePlayer.instances[index] as FakePlayer;

describe('MediaSlot youtube', () => {
  it('shows the thumbnail at once as the poster and as the blurred fill, until the first frame plays', async () => {
    const view = mount(youtube());
    await settle();
    const thumbnail = `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`;
    expect(view.poster?.getAttribute('src')).toBe(thumbnail);
    expect(view.poster?.style.visibility).toBe('visible');
    expect(view.container.querySelector('[data-media-blur] img')?.getAttribute('src')).toBe(thumbnail);
    expect(view.frameHost.style.visibility).toBe('hidden');
    expect(view.container.querySelector('[data-media-kind]')?.getAttribute('data-media-kind')).toBe('youtube');
  });

  it("uses the host's poster instead of the thumbnail, and none for ''", async () => {
    const own = mount(youtube({ poster: 'mine.jpg' }));
    await settle();
    expect(own.poster?.getAttribute('src')).toBe('mine.jpg');
    expect(own.container.querySelector('[data-media-blur] img')?.getAttribute('src')).toBe('mine.jpg');
    cleanup();
    const none = mount(youtube({ poster: '' }));
    await settle();
    expect(none.poster).toBeNull();
    expect(none.container.querySelectorAll('[data-media-blur]')).toHaveLength(0);
  });

  it('shows the player instead of the poster once frames play, and the poster again when they stop', async () => {
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); player().emitState(1); });
    // YouTube's own title bar fades out a few seconds after the start: the poster covers it.
    expect(view.frameHost.style.visibility).toBe('hidden');
    expect(view.poster?.style.visibility).toBe('visible');
    await act(async () => { await vi.advanceTimersByTimeAsync(4600); });
    expect(view.frameHost.style.visibility).toBe('visible');
    expect(view.poster?.style.visibility).toBe('hidden');
    act(() => { player().emitState(0); });
    expect(view.frameHost.style.visibility).toBe('hidden');
    expect(view.poster?.style.visibility).toBe('visible');
    expect(view.onFail).not.toHaveBeenCalled();
  });

  it('takes no clicks and no focus, and is decorative unless the host says what it shows', async () => {
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); });
    expect(view.frameHost.style.pointerEvents).toBe('none');
    expect(view.frameHost.getAttribute('aria-hidden')).toBe('true');
    expect(player().frame.matches('[tabindex="-1"]')).toBe(true);
    cleanup();
    const labelled = mount(youtube({ alt: 'a promo' }));
    await settle();
    expect(labelled.frameHost.getAttribute('aria-label')).toBe('a promo');
    expect(labelled.frameHost.hasAttribute('aria-hidden')).toBe(false);
  });

  it('has no blurred copy in cover', async () => {
    const view = mount(youtube({ fit: 'cover' }));
    await settle();
    expect(view.container.querySelectorAll('[data-media-blur]')).toHaveLength(0);
    expect(view.poster?.style.objectFit).toBe('cover');
  });

  it('uses no container query unit, aspect-ratio or inset', async () => {
    const view = mount(youtube());
    await settle();
    const styles = Array.from(view.container.querySelectorAll('[style]')).map((node) => node.getAttribute('style'));
    expect(styles.join(' ')).not.toMatch(/cq(w|h|i|b|min|max)|aspect-ratio|container|inset/);
  });

  it.each([
    [2, 'invalid'],
    [5, 'error'],
    [100, 'unavailable'],
    [101, 'embed-blocked'],
    [150, 'embed-blocked'],
  ] as const)('maps the player error %i to onFail(%s), once, and falls back to the poster', async (code, reason) => {
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); player().emitState(1); });
    act(() => { player().emitError(code); player().emitError(code); });
    expect(view.onFail).toHaveBeenCalledTimes(1);
    expect(view.onFail).toHaveBeenCalledWith(reason);
    expect(view.container.querySelector('[data-testid="media-slot"]')?.getAttribute('data-media-failed')).toBe('true');
    expect(view.frameHost.style.visibility).toBe('hidden');
    expect(view.frameHost.querySelectorAll('iframe')).toHaveLength(0);
    expect(view.poster?.style.visibility).toBe('visible');
  });

  it('falls back to the poster when the player fails after it was shown', async () => {
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); player().emitState(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4600); });
    expect(view.poster?.style.visibility).toBe('hidden');
    act(() => { player().emitError(100); });
    expect(view.onFail).toHaveBeenCalledExactlyOnceWith('unavailable');
    expect(view.frameHost.style.visibility).toBe('hidden');
    expect(view.poster?.style.visibility).toBe('visible');
  });

  it('fires onFail("invalid") at once for an id that is not one, without a player', async () => {
    const view = mount(youtube({ videoId: 'nope' }));
    await settle();
    expect(view.onFail).toHaveBeenCalledExactlyOnceWith('invalid');
    expect(FakePlayer.instances).toHaveLength(0);
    expect(view.poster).toBeNull();
  });

  it('fires onFail("offline") within the stall budget when the API script never loads', async () => {
    removeFakeYouTube();
    const view = mount(youtube());
    await act(async () => { await vi.advanceTimersByTimeAsync(4999); });
    expect(view.onFail).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(1); });
    expect(view.onFail).toHaveBeenCalledExactlyOnceWith('offline');
    expect(view.poster?.style.visibility).toBe('visible');
  });

  it('fires onFail("offline") at once when the script fails, and a new attempt afterwards is not poisoned', async () => {
    removeFakeYouTube();
    const slot = mount(youtube());
    act(() => { document.querySelector('script')?.dispatchEvent(new Event('error')); });
    await settle();
    expect(slot.onFail).toHaveBeenCalledExactlyOnceWith('offline');
    changeSlot(slot, youtube({ videoId: OTHER }));
    await settle();
    expect(document.querySelectorAll('script')).toHaveLength(1);
    installFakeYouTube();
    act(() => { (window as unknown as { onYouTubeIframeAPIReady?: () => void }).onYouTubeIframeAPIReady?.(); });
    await settle();
    expect(player().options.videoId).toBe(OTHER);
    expect(slot.onFail).toHaveBeenCalledTimes(1);
  });

  it('fires onFail("stall") when the player is ready and then never moves', async () => {
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(view.onFail).toHaveBeenCalledExactlyOnceWith('stall');
  });

  it('loads the API script once for two slots', async () => {
    removeFakeYouTube();
    const first = mount(youtube());
    const second = render(<MediaSlot {...youtube({ videoId: OTHER })} />);
    expect(document.querySelectorAll('script')).toHaveLength(1);
    installFakeYouTube();
    act(() => { (window as unknown as { onYouTubeIframeAPIReady?: () => void }).onYouTubeIframeAPIReady?.(); });
    await settle();
    expect(FakePlayer.instances.map((made) => made.options.videoId).sort()).toEqual([ID, OTHER].sort());
    unmountSlot(second);
    unmountSlot(first);
  });

  it('unmount is silent: it destroys the player, removes its frame, and a late error is dropped', async () => {
    const slot = mount(youtube());
    await settle();
    act(() => { player().ready(); player().emitState(1); });
    const frame = player().frame;
    unmountSlot(slot);
    expect(player().destroy).toHaveBeenCalledTimes(1);
    expect(frame.isConnected).toBe(false);
    act(() => { player().emitError(100); });
    await act(async () => { await vi.advanceTimersByTimeAsync(60_000); });
    expect(slot.onFail).not.toHaveBeenCalled();
  });

  it('unmount while the API is still loading creates no player', async () => {
    removeFakeYouTube();
    const view = mount(youtube());
    unmountSlot(view);
    installFakeYouTube();
    act(() => { (window as unknown as { onYouTubeIframeAPIReady?: () => void }).onYouTubeIframeAPIReady?.(); });
    await settle();
    expect(FakePlayer.instances).toHaveLength(0);
    expect(view.onFail).not.toHaveBeenCalled();
  });

  it('a new videoId is a new attempt: the old player is gone and its late error never reaches the new one', async () => {
    const view = mount(youtube());
    await settle();
    act(() => { player(0).ready(); player(0).emitState(1); });
    changeSlot(view, youtube({ videoId: OTHER }));
    await settle();
    expect(player(0).destroy).toHaveBeenCalledTimes(1);
    expect(player(1).options.videoId).toBe(OTHER);
    act(() => { player(0).emitError(150); });
    expect(view.onFail).not.toHaveBeenCalled();
    act(() => { player(1).ready(); player(1).emitError(100); });
    expect(view.onFail).toHaveBeenCalledExactlyOnceWith('unavailable');
  });

  it('a b a: returning to an id that failed earlier is a new attempt with its own verdict', async () => {
    const view = mount(youtube());
    await settle();
    act(() => { player(0).ready(); player(0).emitError(100); });
    changeSlot(view, youtube({ videoId: OTHER }));
    await settle();
    changeSlot(view, youtube());
    await settle();
    expect(FakePlayer.instances).toHaveLength(3);
    act(() => { player(2).ready(); player(2).emitError(150); });
    expect(view.onFail.mock.calls).toEqual([['unavailable'], ['embed-blocked']]);
  });

  it('the same id re-rendered after its own failure stays failed', async () => {
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); player().emitError(100); });
    changeSlot(view, youtube({ stallSeconds: 9 }));
    await settle();
    expect(FakePlayer.instances).toHaveLength(1);
    expect(view.onFail).toHaveBeenCalledTimes(1);
  });

  it('under StrictMode the first mount is released silently and exactly one player stays', async () => {
    const view = mount(youtube(), { strict: true });
    await settle();
    expect(FakePlayer.instances.filter((made) => !made.destroyed)).toHaveLength(1);
    expect(view.frameHost.querySelectorAll('iframe')).toHaveLength(1);
    expect(view.onFail).not.toHaveBeenCalled();
  });

  /** The slot's box, in a browser that measures one. */
  const measured = (width: number, height: number): void => {
    vi.stubGlobal('ResizeObserver', class {
      observe = vi.fn();
      disconnect = vi.fn();
    });
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(width);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(height);
  };
  /** The poster answers with a picture of this size. */
  const answer = (poster: HTMLImageElement | null, width: number, height: number): void => {
    Object.defineProperties(poster, { naturalWidth: { configurable: true, value: width }, naturalHeight: { configurable: true, value: height } });
    fireEvent.load(poster as HTMLImageElement);
  };
  const frameOf = (view: { frameHost: HTMLElement }): string[] => [view.frameHost.style.width, view.frameHost.style.height];
  const blurOf = (view: { container: HTMLElement }): string | null | undefined =>
    view.container.querySelector('[data-media-blur] img')?.getAttribute('src');

  it.each([
    ['a vertical video', 'contain-on-blur', 720, 1280, ['607px', '1080px']],
    ['a landscape video', 'contain-on-blur', 1920, 1080, ['1920px', '1080px']],
    ['a vertical video', 'cover', 720, 1280, ['1920px', '3414px']],
  ] as const)('gives the frame the shape of %s, in %s, with the player it already has', async (_name, fit, width, height, frame) => {
    measured(1920, 1080);
    const view = mount(youtube({ fit }));
    await settle();
    expect(frameOf(view)).toEqual(['1920px', '1080px']);
    answer(view.coming, width, height);
    expect(frameOf(view)).toEqual(frame);
    expect(FakePlayer.instances).toHaveLength(1);
  });

  it.each([
    ['fails to load', (poster: HTMLImageElement | null) => fireEvent.error(poster as HTMLImageElement)],
    ['is the grey picture YouTube sends for none', (poster: HTMLImageElement | null) => answer(poster, 120, 90)],
  ])('takes the 16:9 thumbnail and frame, poster and blur, when the still %s', async (_name, refuse) => {
    measured(1080, 1920);
    const view = mount(youtube());
    await settle();
    refuse(view.coming);
    expect(view.coming).toBeNull();
    const thumbnail = `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`;
    expect([view.poster?.getAttribute('src'), blurOf(view)]).toEqual([thumbnail, thumbnail]);
    answer(view.poster, 320, 180);
    expect(frameOf(view)).toEqual(['1080px', '607px']);
    // A second refusal has nothing left to fall to: no picture, and still no failure of the video.
    fireEvent.error(view.poster as HTMLImageElement);
    expect(view.poster).toBeNull();
    expect(view.onFail).not.toHaveBeenCalled();
    expect(FakePlayer.instances).toHaveLength(1);
  });

  it('takes a still that comes late, as long as the video was not on screen: the same picture, now seen', async () => {
    measured(1920, 1080);
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); });
    await act(async () => { await vi.advanceTimersByTimeAsync(2000); });
    act(() => { player().emitState(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4400); });
    const { coming } = view;
    const shaped = `https://i.ytimg.com/vi/${ID}/oar2.jpg`;
    expect([view.poster?.getAttribute('src'), coming?.getAttribute('src'), coming?.style.visibility]).toEqual([`https://i.ytimg.com/vi/${ID}/mqdefault.jpg`, shaped, 'hidden']);
    answer(coming, 720, 1280);
    expect([frameOf(view), blurOf(view), view.coming]).toEqual([['607px', '1080px'], shaped, null]);
    expect(view.poster).toBe(coming);
    expect(view.poster?.style.visibility).toBe('visible');
    expect(view.container.querySelectorAll('[data-testid="media-slot-poster"]')).toHaveLength(1);
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect([view.frameHost.style.visibility, frameOf(view)]).toEqual(['visible', ['607px', '1080px']]);
    expect(FakePlayer.instances).toHaveLength(1);
  });

  it('stops waiting at the first clean frame: frame, poster and blur stay 16:9, also after the video ends', async () => {
    measured(1920, 1080);
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); player().emitState(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4400); });
    const { coming } = view;
    expect(coming).not.toBeNull();
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect([view.frameHost.style.visibility, view.coming]).toEqual(['visible', null]);
    answer(coming, 720, 1280);
    act(() => { player().emitState(0); });
    const thumbnail = `https://i.ytimg.com/vi/${ID}/mqdefault.jpg`;
    expect([frameOf(view), view.poster?.getAttribute('src'), blurOf(view)]).toEqual([['1920px', '1080px'], thumbnail, thumbnail]);
    expect(view.poster?.style.visibility).toBe('visible');
    expect(view.onFail).not.toHaveBeenCalled();
  });

  it('keeps the frame when the still answers at the very moment the video is on screen', async () => {
    measured(1920, 1080);
    const view = mount(youtube());
    await settle();
    act(() => { player().ready(); player().emitState(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4400); });
    // The answer is in before the slot is drawn again.
    act(() => {
      vi.advanceTimersByTime(200);
      answer(view.coming, 720, 1280);
    });
    expect([view.frameHost.style.visibility, frameOf(view)]).toEqual(['visible', ['1920px', '1080px']]);
    expect(view.poster?.getAttribute('src')).toBe(`https://i.ytimg.com/vi/${ID}/mqdefault.jpg`);
  });

  it.each(['mine.jpg', ''])("keeps the frame on screen when the host takes its poster '%s' away", async (poster) => {
    measured(1920, 1080);
    const view = mount(youtube({ poster }));
    await settle();
    act(() => { player().ready(); player().emitState(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4600); });
    changeSlot(view, youtube());
    if (view.coming !== null) answer(view.coming, 720, 1280);
    expect([view.frameHost.style.visibility, frameOf(view)]).toEqual(['visible', ['1920px', '1080px']]);
    expect(FakePlayer.instances).toHaveLength(1);
  });

  it("does not take the thumbnail's own load for the still", async () => {
    measured(1920, 1080);
    const view = mount(youtube());
    await settle();
    answer(view.poster, 320, 180);
    expect(frameOf(view)).toEqual(['1920px', '1080px']);
    answer(view.coming, 720, 1280);
    expect(frameOf(view)).toEqual(['607px', '1080px']);
  });

  it('takes the still in the shape of the video when the thumbnail fails', async () => {
    const view = mount(youtube());
    await settle();
    fireEvent.error(view.poster as HTMLImageElement);
    expect(view.poster).toBeNull();
    answer(view.coming, 720, 1280);
    expect(view.poster?.getAttribute('src')).toBe(`https://i.ytimg.com/vi/${ID}/oar2.jpg`);
  });

  it.each([[120, 160], [160, 90]])('takes a still that is no grey picture, %i by %i, for the shape', async (width, height) => {
    measured(1920, 1080);
    const view = mount(youtube());
    await settle();
    answer(view.coming, width, height);
    expect(view.poster?.getAttribute('src')).toBe(`https://i.ytimg.com/vi/${ID}/oar2.jpg`);
  });

  it("keeps a 16:9 frame under a poster of the host's, whatever its size", async () => {
    measured(1920, 1080);
    const view = mount(youtube({ poster: 'mine.jpg' }));
    await settle();
    expect(view.coming).toBeNull();
    answer(view.poster, 720, 1280);
    expect(frameOf(view)).toEqual(['1920px', '1080px']);
  });

  it('forgets the shape, and the missing still, with the video they were of', async () => {
    measured(1920, 1080);
    const view = mount(youtube());
    await settle();
    answer(view.coming, 720, 1280);
    changeSlot(view, youtube({ videoId: OTHER }));
    await settle();
    expect(frameOf(view)).toEqual(['1920px', '1080px']);
    fireEvent.error(view.coming as HTMLImageElement);
    changeSlot(view, youtube());
    await settle();
    expect(view.coming?.getAttribute('src')).toBe(`https://i.ytimg.com/vi/${ID}/oar2.jpg`);
  });

  it('tells the host when the video is clean on screen and when it stops, and a failure by onFail only', async () => {
    const onShown = vi.fn();
    const view = mount(youtube({ onShown }));
    await settle();
    act(() => { player().ready(); player().emitState(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4400); });
    expect(onShown).not.toHaveBeenCalled();
    await act(async () => { await vi.advanceTimersByTimeAsync(200); });
    expect(onShown.mock.calls).toEqual([[true]]);
    act(() => { player().emitState(0); });
    expect(onShown.mock.calls).toEqual([[true], [false]]);
    act(() => { player().emitState(1); });
    await act(async () => { await vi.advanceTimersByTimeAsync(4600); });
    act(() => { player().emitError(100); });
    expect(onShown.mock.calls).toEqual([[true], [false], [true]]);
    expect(view.onFail).toHaveBeenCalledExactlyOnceWith('unavailable');
  });

  it('sizes the player 16:9 from the slot box, and again when the slot changes size', async () => {
    const observers: Array<() => void> = [];
    let box = { width: 1000, height: 400 };
    vi.stubGlobal(
      'ResizeObserver',
      class {
        constructor(callback: () => void) {
          observers.push(callback);
        }
        observe = vi.fn();
        disconnect = vi.fn();
      },
    );
    vi.spyOn(HTMLElement.prototype, 'clientWidth', 'get').mockImplementation(() => box.width);
    vi.spyOn(HTMLElement.prototype, 'clientHeight', 'get').mockImplementation(() => box.height);
    const view = mount(youtube());
    await settle();
    // contain: the height rules (400 / 9 per unit).
    expect(view.frameHost.style.width).toBe('711px');
    expect(view.frameHost.style.height).toBe('400px');
    box = { width: 300, height: 600 };
    act(() => { observers.forEach((notify) => notify()); });
    expect(view.frameHost.style.width).toBe('300px');
    expect(view.frameHost.style.height).toBe('168px');
    cleanup();
    const cover = mount(youtube({ fit: 'cover' }));
    await settle();
    // cover: the larger unit rules (600 / 9), the overflow is cropped by the slot.
    expect(cover.frameHost.style.width).toBe('1067px');
    expect(cover.frameHost.style.height).toBe('600px');
  });

  it('fills the slot until it is measured (no ResizeObserver)', async () => {
    const view = mount(youtube());
    await settle();
    expect(view.frameHost.style.width).toBe('100%');
    expect(view.frameHost.style.height).toBe('100%');
  });
});
