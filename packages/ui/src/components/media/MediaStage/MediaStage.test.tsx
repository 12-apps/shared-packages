import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MediaStage, StageEmbed, StageImage, StageVideo } from './index';
import { FakePlayer, installFakeYouTube, removeFakeYouTube } from './__tests__/fake-youtube';

const ID = 'dQw4w9WgXcQ';

/** jsdom plays nothing: the element's three verbs are spies, and `play()` answers what a test says. */
const engine = { play: vi.fn((): Promise<void> => Promise.resolve()), pause: vi.fn(), load: vi.fn() };
const media = window.HTMLMediaElement.prototype;

beforeEach(() => {
  vi.useFakeTimers();
  installFakeYouTube();
  vi.spyOn(media, 'play').mockImplementation(() => engine.play());
  vi.spyOn(media, 'pause').mockImplementation(() => engine.pause());
  vi.spyOn(media, 'load').mockImplementation(() => engine.load());
});
afterEach(() => {
  cleanup();
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.clearAllMocks();
  removeFakeYouTube();
});

/** Moves the fake clock, and lets React and the promises it woke settle. */
async function pass(ms: number): Promise<void> {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
  });
}

describe('MediaStage', () => {
  it('fills its parent, crops what is in it, and carries the data attributes of its caller', () => {
    render(
      <MediaStage data-slide="7">
        <StageImage src="/a.png" fit="contain" data-layer="picture" />
      </MediaStage>,
    );
    const stage = screen.getByTestId('media-stage');
    expect(stage).toHaveAttribute('data-slide', '7');
    expect(stage).toHaveStyle({ width: '100%', height: '100%', overflow: 'hidden', position: 'relative' });
    expect(screen.getByTestId('stage-image')).toHaveAttribute('data-layer', 'picture');
  });

  it('writes nothing Chrome 90 does not know', () => {
    const { container } = render(
      <MediaStage>
        <StageImage src="/a.png" fit="cover" treatment="backdrop" />
        <StageVideo src="/a.webm" fit="contain" stallSeconds={5} />
        <StageEmbed provider="youtube" videoId={ID} fit="cover" stallSeconds={5} />
      </MediaStage>,
    );
    expect(container.innerHTML).not.toMatch(/inset|aspect-ratio|container|cq[wh]/);
  });
});

describe('StageImage', () => {
  it('is decorative with no words, and says them when it has some', () => {
    const { rerender } = render(<StageImage src="/a.png" fit="contain" />);
    expect(screen.queryAllByRole('img')).toHaveLength(0);
    rerender(<StageImage src="/a.png" fit="contain" alt="Two burgers" />);
    expect(screen.getByRole('img', { name: 'Two burgers' })).toHaveStyle({ objectFit: 'contain' });
  });

  it('fails once, drops the broken source and is out of sight', () => {
    const onFail = vi.fn();
    render(<StageImage src="/gone.png" fit="contain" onFail={onFail} />);
    const image = screen.getByTestId('stage-image');
    fireEvent.error(image);
    fireEvent.error(image);
    expect(onFail.mock.calls).toEqual([['error']]);
    expect(image).not.toHaveAttribute('src');
    expect(image).toHaveStyle({ visibility: 'hidden' });
  });

  it('is a stall only when the host gave it a time, and never once loaded', async () => {
    const patient = vi.fn();
    const strict = vi.fn();
    const loaded = vi.fn();
    render(<StageImage src="/a.png" fit="contain" onFail={patient} />);
    render(<StageImage src="/b.png" fit="contain" stallSeconds={3} onFail={strict} />);
    render(<StageImage src="/c.png" fit="contain" stallSeconds={3} onFail={loaded} dataTestId="quick" />);
    fireEvent.load(screen.getByTestId('quick'));
    await pass(10_000);
    expect(patient).not.toHaveBeenCalled();
    expect(strict.mock.calls).toEqual([['stall']]);
    expect(loaded).not.toHaveBeenCalled();
  });

  it('starts over on a new source', () => {
    const onFail = vi.fn();
    const { rerender } = render(<StageImage src="/a.png" fit="contain" onFail={onFail} />);
    fireEvent.error(screen.getByTestId('stage-image'));
    rerender(<StageImage src="/b.png" fit="contain" onFail={onFail} />);
    expect(screen.getByTestId('stage-image')).toHaveAttribute('src', '/b.png');
    fireEvent.error(screen.getByTestId('stage-image'));
    expect(onFail).toHaveBeenCalledTimes(2);
  });

  it('hears an image that loaded, or failed, before anything listened to it', () => {
    const onLoad = vi.fn();
    const onFail = vi.fn();
    vi.spyOn(window.HTMLImageElement.prototype, 'complete', 'get').mockReturnValue(true);
    const width = vi.spyOn(window.HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(800);
    render(<StageImage src="/a.png" fit="contain" onLoad={onLoad} onFail={onFail} />);
    expect([onLoad.mock.calls.length, onFail.mock.calls.length]).toEqual([1, 0]);
    width.mockReturnValue(0);
    render(<StageImage src="/b.png" fit="contain" onLoad={onLoad} onFail={onFail} />);
    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(onFail.mock.calls).toEqual([['error']]);
  });

  it('tells the size of the picture it drew, and null for one with none', () => {
    const onLoad = vi.fn();
    render(<StageImage src="/a.png" fit="contain" onLoad={onLoad} />);
    const image = screen.getByTestId('stage-image');
    fireEvent.load(image);
    Object.defineProperties(image, { naturalWidth: { value: 720 }, naturalHeight: { value: 1280 } });
    fireEvent.load(image);
    expect(onLoad.mock.calls).toEqual([[null], [{ width: 720, height: 1280 }]]);
  });

  it('draws the backdrop small and scaled up, covering and never announced', () => {
    render(<StageImage src="/a.png" fit="contain" treatment="backdrop" alt="ignored" />);
    const box = screen.getByTestId('stage-image');
    expect(box).toHaveAttribute('aria-hidden', 'true');
    expect(box).toHaveStyle({ width: '25%', transform: 'translate(-50%, -50%) scale(4.4)' });
    const image = box.querySelector('img');
    expect(image).toHaveAttribute('alt', '');
    expect(image).toHaveStyle({ objectFit: 'cover', filter: 'blur(6px) brightness(0.5)' });
  });
});

describe('StageVideo', () => {
  it('plays muted, looping and inline, and lets go of the element on unmount', () => {
    const { unmount } = render(<StageVideo src="/a.webm" fit="cover" stallSeconds={5} alt="The grill" />);
    const video = screen.getByTestId<HTMLVideoElement>('stage-video');
    expect([video.muted, video.loop, video.getAttribute('src'), video.getAttribute('aria-label')]).toEqual([true, true, '/a.webm', 'The grill']);
    expect(engine.play).toHaveBeenCalledTimes(1);
    unmount();
    expect(video).not.toHaveAttribute('src');
    expect(engine.pause).toHaveBeenCalledTimes(1);
    expect(engine.load).toHaveBeenCalledTimes(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('reports a stall once, after it let go of the element, and shows only a poster it has', async () => {
    const onFail = vi.fn(() => expect(engine.pause).toHaveBeenCalledTimes(1));
    const { rerender } = render(<StageVideo src="/a.webm" fit="cover" stallSeconds={5} onFail={onFail} />);
    await pass(20_000);
    expect(onFail.mock.calls).toEqual([['stall']]);
    expect(screen.getByTestId('stage-video')).toHaveStyle({ visibility: 'hidden' });
    rerender(<StageVideo src="/a.webm" fit="cover" stallSeconds={5} onFail={onFail} poster="/still.png" />);
    expect(screen.getByTestId('stage-video')).toHaveStyle({ visibility: 'visible' });
  });

  it('counts nothing while the page is hidden, and a window under a second as one', async () => {
    const onFail = vi.fn();
    const hidden = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    render(<StageVideo src="/a.webm" fit="cover" stallSeconds={0.1} onFail={onFail} />);
    await pass(60_000);
    expect(onFail).not.toHaveBeenCalled();
    hidden.mockReturnValue('visible');
    fireEvent(document, new Event('visibilitychange'));
    await pass(900);
    expect(onFail).not.toHaveBeenCalled();
    await pass(100);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('takes a moving playhead and a loop wrap for progress, and a frozen playhead for none', async () => {
    const onFail = vi.fn();
    render(<StageVideo src="/a.webm" fit="cover" stallSeconds={5} onFail={onFail} />);
    const video = screen.getByTestId<HTMLVideoElement>('stage-video');
    await pass(4000);
    video.currentTime = 1;
    fireEvent.timeUpdate(video);
    await pass(4000);
    fireEvent.seeked(video);
    await pass(4000);
    expect(onFail).not.toHaveBeenCalled();
    fireEvent.timeUpdate(video);
    await pass(1000);
    expect(onFail.mock.calls).toEqual([['stall']]);
  });

  it('leaves a poster that does not load alone (Chrome 90), and fails its own error or an empty source', () => {
    const onFail = vi.fn();
    render(<StageVideo src="/a.webm" fit="cover" stallSeconds={5} onFail={onFail} />);
    const video = screen.getByTestId<HTMLVideoElement>('stage-video');
    const errorIs = (error: { code: number } | null) => Object.defineProperty(video, 'error', { configurable: true, value: error });
    errorIs(null);
    fireEvent.error(video);
    expect(onFail).not.toHaveBeenCalled();
    errorIs({ code: 4 });
    fireEvent.error(video);
    expect(onFail.mock.calls).toEqual([['error']]);
    render(<StageVideo src="" fit="cover" stallSeconds={5} onFail={onFail} />);
    expect(onFail).toHaveBeenCalledTimes(2);
  });

  it('tells a refused start from a source it cannot play, and ignores its own release', async () => {
    const reasons: string[] = [];
    for (const name of ['NotAllowedError', 'NotSupportedError', 'AbortError']) {
      engine.play.mockImplementationOnce(() => Promise.reject(Object.assign(new Error(name), { name })));
      const { unmount } = render(<StageVideo src="/a.webm" fit="cover" stallSeconds={5} onFail={(reason) => reasons.push(reason)} />);
      await pass(0);
      unmount();
    }
    expect(reasons).toEqual(['play-rejected', 'error']);
  });
});

describe('StageEmbed', () => {
  it('stays out of sight until the player has a clean picture, and says when it shows', async () => {
    const onShown = vi.fn();
    render(<StageEmbed provider="youtube" videoId={ID} fit="contain" stallSeconds={60} onShown={onShown} alt="The grill" />);
    await pass(0);
    const frame = screen.getByTestId('stage-embed');
    expect(frame).toHaveStyle({ visibility: 'hidden' });
    act(() => {
      FakePlayer.instances[0]?.ready();
      FakePlayer.instances[0]?.emitState(1);
    });
    await pass(4600);
    expect(frame).toHaveStyle({ visibility: 'visible' });
    expect(onShown.mock.calls).toEqual([[true]]);
    expect(screen.getByRole('img', { name: 'The grill' })).toBe(frame);
  });

  it('sizes the player to its box again when the box changes, and hides one that fails while it shows', async () => {
    const watching: (() => void)[] = [];
    vi.stubGlobal('ResizeObserver', class {
      constructor(private readonly measure: () => void) {}
      observe(): void {
        watching.push(this.measure);
      }
      disconnect(): void {}
    });
    const width = vi.spyOn(window.HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1920);
    vi.spyOn(window.HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(1080);
    render(<StageEmbed provider="youtube" videoId={ID} fit="contain" stallSeconds={60} />);
    const frame = screen.getByTestId('stage-embed');
    expect(frame).toHaveStyle({ width: '1920px', height: '1080px' });
    width.mockReturnValue(1280);
    act(() => watching.forEach((measure) => measure()));
    expect(frame).toHaveStyle({ width: '1280px', height: '720px' });
    await pass(0);
    act(() => {
      FakePlayer.instances[0]?.ready();
      FakePlayer.instances[0]?.emitState(1);
    });
    await pass(4600);
    expect(frame).toHaveStyle({ visibility: 'visible' });
    act(() => FakePlayer.instances[0]?.emitError(100));
    expect(frame).toHaveStyle({ visibility: 'hidden' });
  });

  it('takes the shape of the video when it is told, with the same player', async () => {
    vi.stubGlobal('ResizeObserver', class {
      observe(): void {}
      disconnect(): void {}
    });
    vi.spyOn(window.HTMLElement.prototype, 'clientWidth', 'get').mockReturnValue(1920);
    vi.spyOn(window.HTMLElement.prototype, 'clientHeight', 'get').mockReturnValue(1080);
    const embed = (shape?: { width: number; height: number }) => (
      <StageEmbed provider="youtube" videoId={ID} fit="contain" stallSeconds={60} shape={shape} />
    );
    const { rerender } = render(embed());
    await pass(0);
    const player = document.querySelector('iframe');
    rerender(embed({ width: 720, height: 1280 }));
    expect(screen.getByTestId('stage-embed')).toHaveStyle({ width: '607px', height: '1080px' });
    expect(document.querySelector('iframe')).toBe(player);
    expect(FakePlayer.instances).toHaveLength(1);
  });

  it('destroys the player on unmount and reports a refused video once', async () => {
    const onFail = vi.fn();
    const { unmount } = render(<StageEmbed provider="youtube" videoId={ID} fit="contain" stallSeconds={60} onFail={onFail} />);
    await pass(0);
    act(() => {
      FakePlayer.instances[0]?.emitError(150);
      FakePlayer.instances[0]?.emitError(150);
    });
    expect(onFail.mock.calls).toEqual([['embed-blocked']]);
    unmount();
    render(<StageEmbed provider="youtube" videoId={ID} fit="contain" stallSeconds={60} onFail={onFail} />).unmount();
    expect(FakePlayer.instances.every((player) => player.destroyed)).toBe(true);
    expect(document.querySelectorAll('iframe')).toHaveLength(0);
  });
});
