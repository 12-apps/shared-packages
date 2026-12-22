import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VideoEmbed, type VideoEmbedProps } from './index.native';

/** THE NATIVE `VideoEmbed` (FUT-7886), with `react-native-webview` mocked at its boundary. */
interface ViewProps {
  source: { html: string; baseUrl: string };
  mediaPlaybackRequiresUserAction?: boolean;
  onMessage: (event: { nativeEvent: { data: string } }) => void;
  onError: () => void;
}

const device = vi.hoisted(() => ({ view: null as ViewProps | null, injected: [] as string[] }));

vi.mock('react-native-webview', async () => {
  const react = await import('react');
  return {
    WebView: react.forwardRef((props: ViewProps, ref) => {
      react.useImperativeHandle(ref, () => ({ injectJavaScript: (script: string) => device.injected.push(script) }));
      device.view = props;
      return react.createElement('div', { 'data-testid': 'web-view' });
    }),
  };
});

function setup(props: Partial<VideoEmbedProps> = {}) {
  const onError = vi.fn();
  const onReady = vi.fn();
  const view = render(<VideoEmbed provider="youtube" videoId="dQw4w9WgXcQ" title="How to" onError={onError} onReady={onReady} {...props} />);
  return { onError, onReady, ...view };
}
const says = (event: string, info?: number): void => act(() => device.view?.onMessage({ nativeEvent: { data: JSON.stringify({ event, info }) } }));

beforeEach(() => {
  vi.useFakeTimers();
  device.view = null;
  device.injected = [];
});
afterEach(() => {
  vi.useRealTimers();
});

describe('VideoEmbed on a device', () => {
  it('draws the privacy player in the web view, on its own origin', () => {
    setup({ autoPlay: true, captionLanguage: 'pt' });
    expect(device.view?.source.baseUrl).toBe('https://www.youtube-nocookie.com');
    expect(device.view?.source.html).toContain('src="https://www.youtube-nocookie.com/embed/dQw4w9WgXcQ?enablejsapi=1&amp;playsinline=1&amp;rel=0&amp;autoplay=1&amp;cc_load_policy=1&amp;cc_lang_pref=pt&amp;');
    expect(device.view?.mediaPlaybackRequiresUserAction).toBe(false);
  });

  it('writes the title as text, whatever it holds', () => {
    setup({ title: '"><script>alert(1)</script> & co' });
    expect(device.view?.source.html).toContain('title="&quot;&gt;&lt;script&gt;alert(1)&lt;/script&gt; &amp; co"');
  });

  it('asks the player through the page, and reports ready and failure once', () => {
    const { onReady, onError } = setup();
    act(() => void vi.advanceTimersByTime(500));
    expect(device.injected).toHaveLength(2);
    expect(device.injected[0]).toContain('window.say(');
    says('onReady');
    says('infoDelivery');
    says('onError', 150);
    says('onError', 150);
    expect(onReady).toHaveBeenCalledTimes(1);
    expect(onError.mock.calls).toEqual([['embed-blocked']]);
  });

  it('is offline when the page does not open or the player stays silent', () => {
    const first = setup();
    act(() => device.view?.onError());
    expect(first.onError.mock.calls).toEqual([['offline']]);
    first.unmount();
    const second = setup();
    act(() => void vi.advanceTimersByTime(20_000));
    expect(second.onError.mock.calls).toEqual([['offline']]);
  });

  it('never loads an id the provider cannot have, and is silent once unmounted', () => {
    const { onError, unmount } = setup({ videoId: '"><script>' });
    expect(screen.queryAllByTestId('web-view')).toHaveLength(0);
    expect(onError.mock.calls).toEqual([['invalid']]);
    unmount();
    act(() => void vi.advanceTimersByTime(30_000));
    expect(onError).toHaveBeenCalledTimes(1);
  });
});
