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
