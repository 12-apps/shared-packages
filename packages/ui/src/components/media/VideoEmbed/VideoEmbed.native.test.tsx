import { act, render, screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { VideoEmbed, type VideoEmbedProps } from './index.native';

/** THE NATIVE `VideoEmbed` (FUT-7886), with `react-native-webview` mocked at its boundary. */
interface ViewProps {
  source: { html: string; baseUrl: string };
  mediaPlaybackRequiresUserAction?: boolean;
  onMessage: (event: { nativeEvent: { data: string } }) => void;
  onError: () => void;
  onOpenWindow: (event: { nativeEvent: { targetUrl: string } }) => void;
  onShouldStartLoadWithRequest: (request: { url: string; isTopFrame: boolean }) => boolean;
}

const PLAYER = 'https://www.youtube-nocookie.com';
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

type Page = Window & typeof globalThis;
/** The one part of jsdom used here; the package ships no types of its own. */
interface PageOpener {
  JSDOM: new (html: string | undefined, options: { url?: string; runScripts: 'dangerously'; beforeParse: (page: Page) => void }) => { window: Page };
}
const { JSDOM } = await vi.importActual<PageOpener>('jsdom');

/** The page the web view was given, its own script running, with the app's side of the bridge recorded. */
function openPage() {
  const heard: string[] = [];
  const { window } = new JSDOM(device.view?.source.html, {
    url: device.view?.source.baseUrl,
    runScripts: 'dangerously',
    beforeParse: (page) => void Object.assign(page, { ReactNativeWebView: { postMessage: (data: string) => heard.push(data) } }),
  });
  const player = window.document.querySelector('iframe')!.contentWindow!;
  const deliver = (from: MessageEventInit): void => {
    window.dispatchEvent(new window.MessageEvent('message', { data: 'word', origin: PLAYER, source: player, ...from }));
  };
  return { heard, window, player, deliver };
}

beforeEach(() => {
  vi.useFakeTimers();
  device.view = null;
  device.injected = [];
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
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

  it.each([{ captionLanguage: 'pt' }, { autoPlay: true }, { videoId: 'aqz-KE-bpKQ' }])('watches the player it reloads for %j', (change) => {
    const { onError, rerender } = setup();
    says('onReady');
    const before = device.view?.source;
    rerender(<VideoEmbed provider="youtube" videoId="dQw4w9WgXcQ" title="How to" onError={onError} {...change} />);
    expect(device.view?.source).not.toBe(before);
    act(() => void vi.advanceTimersByTime(20_000));
    expect(onError.mock.calls).toEqual([['offline']]);
  });

  it('keeps the page and its attempt when only the title changes', () => {
    const { onError, rerender } = setup();
    says('onReady');
    const before = device.view?.source;
    rerender(<VideoEmbed provider="youtube" videoId="dQw4w9WgXcQ" title="Renamed" onError={onError} />);
    expect(device.view?.source).toBe(before);
    act(() => void vi.advanceTimersByTime(20_000));
    expect(onError).not.toHaveBeenCalled();
  });

  it('opens a link of the player outside the app, and only a web address', () => {
    const open = vi.spyOn(Linking, 'openURL').mockResolvedValue(undefined);
    setup();
    const before = device.view?.source;
    for (const targetUrl of ['https://www.youtube.com/watch?v=dQw4w9WgXcQ', 'intent://x', 'javascript:alert(1)']) {
      act(() => device.view?.onOpenWindow({ nativeEvent: { targetUrl } }));
    }
    expect(open.mock.calls).toEqual([['https://www.youtube.com/watch?v=dQw4w9WgXcQ']]);
    expect(device.view?.source).toBe(before);
  });

  it('never lets the page go anywhere else, while its frames load what they need', () => {
    setup();
    const may = (url: string, isTopFrame: boolean) => device.view?.onShouldStartLoadWithRequest({ url, isTopFrame });
    expect([may(PLAYER, true), may(`${PLAYER}/`, true), may(`${PLAYER}/embed/dQw4w9WgXcQ`, false)]).toEqual([true, true, true]);
    expect([may('https://www.youtube.com/watch?v=dQw4w9WgXcQ', true), may(`${PLAYER}/embed/dQw4w9WgXcQ`, true)]).toEqual([false, false]);
  });
});

describe('the page of the web view, its script running', () => {
  it('hands the app what the player says', () => {
    setup();
    const page = openPage();
    page.deliver({});
    expect(page.heard).toEqual(['word']);
  });

  it('ignores another origin', () => {
    setup();
    const page = openPage();
    page.deliver({ origin: 'https://evil.example' });
    expect(page.heard).toEqual([]);
  });

  it('ignores another window at the same origin', () => {
    setup();
    const page = openPage();
    page.deliver({ source: page.window });
    expect(page.heard).toEqual([]);
  });

  it('gives the player what the app asks, at the player origin only', () => {
    setup();
    act(() => void vi.advanceTimersByTime(500));
    const page = openPage();
    const post = vi.spyOn(page.player, 'postMessage').mockImplementation(() => undefined);
    for (const script of device.injected) page.window.eval(script);
    expect(post.mock.calls).toEqual([
      [expect.stringContaining('"listening"'), PLAYER],
      [expect.stringContaining('"addEventListener"'), PLAYER],
    ]);
  });
});
