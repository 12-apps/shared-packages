import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VideoEmbed, type VideoEmbedProps } from './index';

const ORIGIN = 'https://www.youtube-nocookie.com';
const ID = 'dQw4w9WgXcQ';

function setup(props: Partial<VideoEmbedProps> = {}) {
  const onError = vi.fn();
  const onReady = vi.fn();
  const view = render(<VideoEmbed provider="youtube" videoId={ID} title="How to" onError={onError} onReady={onReady} {...props} />);
  return { onError, onReady, ...view };
}
const player = (): HTMLIFrameElement => screen.getByTitle<HTMLIFrameElement>('How to');
const speak = (data: unknown, from: Partial<MessageEventInit> = {}): void => {
  act(() => {
    window.dispatchEvent(new MessageEvent('message', { data, origin: ORIGIN, source: player().contentWindow, ...from }));
  });
};
const says = (event: string, info?: unknown): string => JSON.stringify({ event, info });

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('VideoEmbed', () => {
  it('loads the privacy address in a named 16:9 frame, without autoplay or captions unless asked', () => {
    setup();
    const src = new URL(player().src);
    expect(src.origin + src.pathname).toBe(`${ORIGIN}/embed/${ID}`);
    expect(src.searchParams.get('origin')).toBe(window.location.origin);
    expect(src.searchParams.has('autoplay')).toBe(false);
    expect(src.searchParams.has('cc_lang_pref')).toBe(false);
    expect(player().getAttribute('referrerpolicy')).toBe('strict-origin-when-cross-origin');
    expect(screen.getByTestId('video-embed').style.aspectRatio).toMatch(/^1\.77/);
  });

  it('starts by itself, focused and captioned, when asked', () => {
    const focus = vi.spyOn(HTMLIFrameElement.prototype, 'focus');
    setup({ autoPlay: true, captionLanguage: 'pt', dataTestId: 'clip' });
    const query = new URL(player().src).searchParams;
    expect([query.get('autoplay'), query.get('cc_load_policy'), query.get('cc_lang_pref')]).toEqual(['1', '1', 'pt']);
    expect(focus).toHaveBeenCalledTimes(1);
    expect(screen.getByTestId('clip')).toBeTruthy();
  });

  it('asks the player until it answers, then reports ready once', () => {
    const { onReady, onError } = setup();
    const post = vi.spyOn(player().contentWindow!, 'postMessage').mockImplementation(() => undefined);
    act(() => void vi.advanceTimersByTime(1000));
    expect(post).toHaveBeenCalledTimes(4);
    expect(post).toHaveBeenCalledWith(expect.stringContaining('"listening"'), ORIGIN);
    speak(says('initialDelivery'));
    speak(says('onReady'));
    const asked = post.mock.calls.length;
    act(() => void vi.advanceTimersByTime(60_000));
    expect(post).toHaveBeenCalledTimes(asked);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onError).not.toHaveBeenCalled();
  });

  it.each([
    [2, 'invalid'], [5, 'error'], [100, 'unavailable'], [101, 'embed-blocked'], [150, 'embed-blocked'], [153, 'error'], [undefined, 'error'],
  ])('reports the player error %s as %s, once', (code, reason) => {
    const { onError, onReady } = setup();
    speak(says('onError', code));
    speak(says('onError', code));
    speak(says('onReady'));
    expect(onError.mock.calls).toEqual([[reason]]);
    expect(onReady).not.toHaveBeenCalled();
  });

  it('hears only its own frame at the player origin, and only its messages', () => {
    const { onError, onReady } = setup();
    speak(says('onError', 100), { origin: 'https://evil.example' });
    speak(says('onError', 100), { source: window });
    for (const noise of ['not json', '7', 'null', '{}', { event: 'onError' }]) speak(noise);
    expect(onError).not.toHaveBeenCalled();
    expect(onReady).not.toHaveBeenCalled();
  });

  it('is offline after 20 s of silence, and not before', () => {
    const { onError } = setup();
    act(() => void vi.advanceTimersByTime(19_999));
    expect(onError).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(1));
    expect(onError.mock.calls).toEqual([['offline']]);
  });

  it('is offline at once with no connection', () => {
    vi.spyOn(window.navigator, 'onLine', 'get').mockReturnValue(false);
    expect(setup().onError.mock.calls).toEqual([['offline']]);
  });

  it.each(['', 'short', 'dQw4w9WgXc"', '../../../../x'])('never loads the id %j', (videoId) => {
    const { onError } = setup({ videoId });
    expect(screen.queryAllByTitle('How to')).toHaveLength(0);
    expect(onError.mock.calls).toEqual([['invalid']]);
  });

  it('says nothing after it unmounts', () => {
    const { onError, unmount } = setup();
    unmount();
    vi.advanceTimersByTime(30_000);
    expect(onError).not.toHaveBeenCalled();
  });

  it.each([{ captionLanguage: 'pt' }, { autoPlay: true }])('watches the player it reloads for %j', (change) => {
    const { onError, onReady, rerender } = setup();
    speak(says('onReady'));
    const before = player();
    rerender(<VideoEmbed provider="youtube" videoId={ID} title="How to" onError={onError} onReady={onReady} {...change} />);
    expect(player()).not.toBe(before);
    act(() => void vi.advanceTimersByTime(20_000));
    expect(onError.mock.calls).toEqual([['offline']]);
  });

  it('keeps the player and its attempt when only the title changes', () => {
    const { onError, rerender } = setup();
    speak(says('onReady'));
    const before = player();
    rerender(<VideoEmbed provider="youtube" videoId={ID} title="Renamed" onError={onError} />);
    expect(screen.getByTitle('Renamed')).toBe(before);
    act(() => void vi.advanceTimersByTime(20_000));
    expect(onError).not.toHaveBeenCalled();
  });

  it('gives a new id its own attempt, and its own verdict', () => {
    const { onError, rerender } = setup();
    speak(says('onError', 100));
    rerender(<VideoEmbed provider="youtube" videoId="aqz-KE-bpKQ" title="How to" onError={onError} />);
    speak(says('onError', 101));
    expect(onError.mock.calls).toEqual([['unavailable'], ['embed-blocked']]);
  });
});
