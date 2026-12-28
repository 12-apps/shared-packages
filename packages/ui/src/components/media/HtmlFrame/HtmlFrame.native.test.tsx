import { render, screen } from '@testing-library/react';
import { Linking } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { HtmlFrame } from './index.native';

/**
 * THE NATIVE `HtmlFrame` (FUT-8178). The web view is mocked at its boundary,
 * but each address is asked through the library's OWN gate
 * (`createOnShouldStartLoadWithRequest`): that is where an address its list
 * does not name goes to the device, so a test of our handler alone would miss it.
 */
interface ViewProps {
  source: { html: string };
  originWhitelist: string[];
  javaScriptEnabled?: boolean;
  dataDetectorTypes?: string;
  allowsLinkPreview?: boolean;
  nestedScrollEnabled?: boolean;
  accessibilityLabel?: string;
  onShouldStartLoadWithRequest: (request: { url: string; navigationType: string }) => boolean;
  onOpenWindow: (event: { nativeEvent: { targetUrl: string } }) => void;
}

const device = vi.hoisted(() => ({ view: null as ViewProps | null }));

vi.mock('react-native-webview', async () => {
  const react = await import('react');
  return {
    WebView: (props: ViewProps) => {
      device.view = props;
      return react.createElement('div', { 'data-testid': 'web-view' });
    },
  };
});

// Its source, typed by its build: the build is CommonJS, which loads React Native itself.
const { createOnShouldStartLoadWithRequest } = await vi.importActual<typeof import('react-native-webview/lib/WebViewShared')>(
  'react-native-webview/src/WebViewShared',
);

const HTML = '<!doctype html><html><body><p>Hello</p></body></html>';

/** What the web view is told about an address, and nothing left pending behind the answer. */
async function asks(url: string, navigationType = 'click'): Promise<boolean> {
  const answer = vi.fn();
  const view = device.view!;
  const gate = createOnShouldStartLoadWithRequest(answer, view.originWhitelist, view.onShouldStartLoadWithRequest as never);
  gate({ nativeEvent: { url, navigationType, lockIdentifier: 1 } } as never);
  await Promise.resolve();
  await Promise.resolve();
  expect(answer).toHaveBeenCalledTimes(1);
  return answer.mock.calls[0]![0] as boolean;
}

describe('HtmlFrame (native)', () => {
  const opened = vi.fn();

  beforeEach(() => {
    opened.mockReset();
    vi.spyOn(Linking, 'canOpenURL').mockResolvedValue(true);
    vi.spyOn(Linking, 'openURL').mockImplementation(async (url) => void opened(url));
    render(<HtmlFrame html={HTML} title="Preview: Welcome" height={640} />);
  });
  afterEach(() => {
    vi.restoreAllMocks();
    device.view = null;
  });

  it('hands the whole document over, named by its title, on white, as wide as its parent', () => {
    expect(device.view).toMatchObject({ source: { html: HTML }, accessibilityLabel: 'Preview: Welcome' });
    expect(screen.getByTestId('html-frame')).toHaveStyle({ width: '100%', height: '640px', backgroundColor: 'rgb(255, 255, 255)' });
  });

  it('takes px or a percentage on both sides', () => {
    render(<HtmlFrame html={HTML} title="Welcome" width={320} height="50%" testID="phone" />);
    expect(screen.getByTestId('phone')).toHaveStyle({ width: '320px', height: '50%' });
  });

  it('draws px(N) as the same number of dp on both sides', () => {
    render(<HtmlFrame html={HTML} title="Welcome" width="px(390)" height="px(760.5)" testID="phone" />);
    expect(screen.getByTestId('phone')).toHaveStyle({ width: '390px', height: '760.5px' });
  });

  it('writes no max width of its own', () => {
    render(<HtmlFrame html={HTML} title="Welcome" width={320} height={640} testID="phone" />);
    expect(getComputedStyle(screen.getByTestId('phone')).maxWidth).toBe('');
  });

  it.each([
    ['100%', '100%'],
    ['px(390)', '390px'],
    [320, '320px'],
  ] as const)('writes the max width it is given: %s', (maxWidth, written) => {
    render(<HtmlFrame html={HTML} title="Welcome" width="px(800)" maxWidth={maxWidth} height={640} testID="phone" />);
    expect(getComputedStyle(screen.getByTestId('phone')).maxWidth).toBe(written);
  });

  it('runs no script of the document', () => {
    expect(device.view?.javaScriptEnabled).toBe(false);
  });

  it('lets the document itself load', async () => {
    expect(await asks('about:blank', 'other')).toBe(true);
    expect(opened).not.toHaveBeenCalled();
  });

  it.each([
    ['an http link', 'http://example.com/'],
    ['an https link', 'https://example.com/orders/1'],
    ['a mailto: link', 'mailto:someone@example.com'],
    ['a tel: link', 'tel:+15550100'],
    ['a link of another app', 'whatsapp://send?text=hi'],
    ['a link back to the empty page', 'about:blank'],
  ])('refuses %s, inside the app and outside it', async (_name, url) => {
    expect(await asks(url)).toBe(false);
    expect(opened).not.toHaveBeenCalled();
  });

  it('refuses an address the document goes to with no tap (a refresh)', async () => {
    expect(await asks('https://example.com/', 'other')).toBe(false);
    expect(opened).not.toHaveBeenCalled();
  });

  it('opens no window for a target="_blank" link, inside the app or outside it', () => {
    // Without a handler of ours the web view loads the address in itself.
    expect(device.view?.onOpenWindow).toBeTypeOf('function');
    device.view?.onOpenWindow({ nativeEvent: { targetUrl: 'https://example.com/' } });
    expect(opened).not.toHaveBeenCalled();
    expect(device.view?.source.html).toBe(HTML);
  });

  it('makes no link of a phone number in the text, and previews none', () => {
    expect(device.view).toMatchObject({ dataDetectorTypes: 'none', allowsLinkPreview: false });
  });

  it('scrolls the document inside a screen that scrolls too', () => {
    expect(device.view?.nestedScrollEnabled).toBe(true);
  });
});
