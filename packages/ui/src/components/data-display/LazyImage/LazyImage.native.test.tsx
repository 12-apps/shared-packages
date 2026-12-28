import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Animated, PixelRatio, Text, View } from 'react-native';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { pickSource, retryUri } from './LazyImage.metrics';
import { LazyImage } from './LazyImage.native';

/**
 * jsdom fetches no picture, so `Image` is stood in by a view that keeps the
 * props of its latest render: a test answers the request itself.
 */
interface Request {
  source: { uri: string };
  alt?: string;
  testID: string;
  resizeMode: string;
  fadeDuration?: number;
  accessible?: boolean;
  role?: string;
  'aria-label'?: string;
  'aria-hidden'?: boolean;
  onLoad?: (event: unknown) => void;
  onError?: (event: unknown) => void;
}

const requests = new Map<string, Request>();
const spinner: { size?: unknown; color?: unknown } = {};

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Image = (props: Request) => {
    requests.set(props.testID, props);
    return React.createElement(actual.View, { testID: props.testID });
  };
  const getSize = (_uri: string, success: (width: number, height: number) => void) => success(300, 150);
  const ActivityIndicator = (props: { size?: unknown; color?: unknown; testID: string }) => {
    Object.assign(spinner, { size: props.size, color: props.color });
    return React.createElement(actual.View, { testID: props.testID });
  };
  return { ...actual, ActivityIndicator, Image: Object.assign(Image, { getSize }) };
});

const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
afterAll(() => vi.unstubAllGlobals());
afterEach(() => {
  requests.clear();
  vi.useRealTimers();
});

const request = (part: string): Request => requests.get(`lazy-image-${part}`) as Request;

const load = (part: string, width = 400, height = 200) =>
  act(() => request(part).onLoad?.({ nativeEvent: { source: { width, height } } }));

const fail = (part: string) => act(() => request(part).onError?.({ nativeEvent: { error: 'gone' } }));

function measure(element: HTMLElement, width: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: width });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

describe('LazyImage (native) rendering and props', () => {
  it('asks for the picture at once, under a skeleton, named by its alt', () => {
    const onLoadStart = vi.fn();
    render(<LazyImage src="a.png" alt="Banana prata" width={120} height={80} onLoadStart={onLoadStart} />);
    expect(screen.getByTestId('lazy-image')).toHaveStyle({ width: '120px', height: '80px', maxWidth: '100%' });
    expect(screen.getByTestId('lazy-image-skeleton')).toBeInTheDocument();
    expect(request('img')).toMatchObject({ source: { uri: 'a.png' }, alt: 'Banana prata', resizeMode: 'cover' });
    expect(onLoadStart).toHaveBeenCalledTimes(1);
  });

  it('drops the skeleton and reports the load', async () => {
    const onLoad = vi.fn();
    render(<LazyImage src="a.png" alt="Banana" objectFit="contain" onLoad={onLoad} />);
    load('img');
    await waitFor(() => expect(screen.queryByTestId('lazy-image-skeleton')).not.toBeInTheDocument());
    expect(onLoad).toHaveBeenCalledTimes(1);
    expect(request('img').resizeMode).toBe('contain');
  });

  it('asks for the size of a picture whose load event carries none', async () => {
    render(<LazyImage src="a.png" alt="Banana" />);
    act(() => request('img').onLoad?.({ nativeEvent: { target: null } }));
    await waitFor(() => expect(screen.getByTestId('lazy-image')).toHaveStyle({ width: '300px', aspectRatio: '2' }));
  });

  it('borrows the field height until loaded, then takes the picture own shape', () => {
    render(<LazyImage src="a.png" alt="Banana" />);
    const box = screen.getByTestId('lazy-image');
    expect(box).toHaveStyle({ width: '40px', height: '40px' });
    load('img', 400, 200);
    expect(box).toHaveStyle({ width: '400px', maxWidth: '100%', aspectRatio: '2' });
  });

  it('takes a fraction of the parent and squares a lone relative width', () => {
    render(<LazyImage src="a.png" alt="Banana" width={0.5} />);
    expect(screen.getByTestId('lazy-image')).toHaveStyle({ width: '50%', aspectRatio: '1' });
  });

  it('draws the spinner for showSpinner, and nothing for none', async () => {
    const { rerender } = render(<LazyImage src="a.png" alt="Banana" showSpinner />);
    expect(screen.getByTestId('lazy-image-spinner')).toBeInTheDocument();
    rerender(<LazyImage src="a.png" alt="Banana" loadingState="none" />);
    await waitFor(() => expect(screen.queryByTestId('lazy-image-spinner')).not.toBeInTheDocument());
    await waitFor(() => expect(screen.queryByTestId('lazy-image-skeleton')).not.toBeInTheDocument());
  });

  it('keeps the placeholder up until the picture has faded in', async () => {
    vi.useFakeTimers();
    render(<LazyImage src="a.png" alt="Banana" width={100} loadingState="placeholder" placeholder="low.png" />);
    expect(request('placeholder')).toMatchObject({ source: { uri: 'low.png' }, alt: 'Banana (loading)' });
    load('placeholder', 20, 10);
    expect(screen.getByTestId('lazy-image')).toHaveStyle({ aspectRatio: '2' });
    load('img', 400, 400);
    expect(screen.getByTestId('lazy-image-placeholder')).toBeInTheDocument();
    act(() => vi.advanceTimersByTime(300));
    vi.useRealTimers();
    await waitFor(() => expect(screen.queryByTestId('lazy-image-placeholder')).not.toBeInTheDocument());
  });
});

/** The opacity the picture is drawn at: its fading wrapper's. */
const opacityOf = (part: string): number =>
  Number(screen.getByTestId(`lazy-image-${part}`).parentElement?.style.opacity || 1);

describe('LazyImage (native) fade', () => {
  // react-native-web swaps `Animated` for a mock that jumps to the end when
  // NODE_ENV is test, so the duration is read off the animation asked for.
  it('hides the picture until it loads, then fades it in over fadeInDuration', () => {
    const timing = vi.spyOn(Animated, 'timing');
    render(<LazyImage src="a.png" alt="Banana" width={100} fadeInDuration={1000} />);
    expect(opacityOf('img')).toBe(0);
    load('img');
    expect(opacityOf('img')).toBe(1);
    expect(timing.mock.lastCall?.[1]).toMatchObject({ toValue: 1, duration: 1000 });
    timing.mockRestore();
  });

  it('shows the picture at once with fadeIn off', () => {
    render(<LazyImage src="a.png" alt="Banana" width={100} fadeIn={false} />);
    expect(opacityOf('img')).toBe(1);
  });

  it('turns Android own fade off on every picture it draws', () => {
    render(<LazyImage src="a.png" alt="Banana" loadingState="placeholder" placeholder="low.png" fallback="b.png" />);
    expect(request('img').fadeDuration).toBe(0);
    expect(request('placeholder').fadeDuration).toBe(0);
    fail('img');
    expect(request('fallback').fadeDuration).toBe(0);
  });
});

describe('LazyImage (native) forwarded props', () => {
  it('names the picture by aria-label over alt, and hands on its role', () => {
    render(<LazyImage src="a.png" alt="Banana" aria-label="Banana da terra" role="img" />);
    expect(request('img')).toMatchObject({ 'aria-label': 'Banana da terra', accessible: true, role: 'img' });
  });

  it('marks a picture with an empty alt decorative', () => {
    render(<LazyImage src="a.png" alt="" />);
    expect(request('img')).toMatchObject({ accessible: false, 'aria-hidden': true });
  });

  it('announces no load start with lazy off', () => {
    const onLoadStart = vi.fn();
    render(<LazyImage src="a.png" alt="Banana" lazy={false} onLoadStart={onLoadStart} />);
    expect(onLoadStart).not.toHaveBeenCalled();
  });

  it('puts borderRadius and style on the box', () => {
    render(<LazyImage src="a.png" alt="Banana" borderRadius={12} style={{ marginTop: 7 }} />);
    expect(screen.getByTestId('lazy-image')).toHaveStyle({ borderTopLeftRadius: '12px', marginTop: '7px' });
  });

  it('hands spinnerProps to the spinner', () => {
    render(<LazyImage src="a.png" alt="Banana" loadingState="spinner" spinnerProps={{ size: 18, color: '#123456' }} />);
    expect(spinner).toEqual({ size: 18, color: '#123456' });
  });

  it('hands skeletonProps.variant to the skeleton', () => {
    render(<LazyImage src="a.png" alt="Banana" width={64} height={64} skeletonProps={{ variant: 'circular' }} />);
    expect(screen.getByTestId('lazy-image-skeleton')).toHaveStyle({ borderTopLeftRadius: '9999px' });
  });

  it('hands skeletonProps.animation to the skeleton', () => {
    render(<LazyImage src="a.png" alt="Banana" skeletonProps={{ animation: 'wave' }} />);
    expect(screen.getByTestId('lazy-image-skeleton-wash')).toBeInTheDocument();
  });

  it('hands skeletonProps.intensity to the skeleton', () => {
    render(<LazyImage src="a.png" alt="Banana" skeletonProps={{ intensity: 'high' }} />);
    expect(screen.getByTestId('lazy-image-skeleton').style.backgroundColor).toMatch(/0\.15\)$/);
  });

  it('names the placeholder by placeholderAlt', () => {
    render(<LazyImage src="a.png" alt="Banana" loadingState="placeholder" placeholder="p.png" placeholderAlt="Prévia" />);
    expect(request('placeholder').alt).toBe('Prévia');
  });

  it('rounds the skeleton by borderRadius', () => {
    render(<LazyImage src="a.png" alt="Banana" borderRadius={12} />);
    expect(screen.getByTestId('lazy-image-skeleton')).toHaveStyle({ borderTopLeftRadius: '12px' });
  });

  it('names the fallback picture by fallbackAlt', () => {
    render(<LazyImage src="a.png" alt="Banana" fallback="b.png" fallbackAlt="Sem foto" />);
    fail('img');
    expect(request('fallback').alt).toBe('Sem foto');
  });
});

describe('LazyImage (native) request', () => {
  it('keeps the same load and error handlers across renders', () => {
    const { rerender } = render(<LazyImage src="a.png" alt="Banana" onLoad={() => {}} />);
    const { onLoad, onError } = request('img');
    rerender(<LazyImage src="a.png" alt="Banana prata" onLoad={() => {}} />);
    expect(request('img').alt).toBe('Banana prata');
    expect(request('img').onLoad).toBe(onLoad);
    expect(request('img').onError).toBe(onError);
  });

  it('retires a placeholder that cannot be read, and keeps asking for the picture', async () => {
    render(<LazyImage src="a.png" alt="Banana" loadingState="placeholder" placeholder="low.png" />);
    fail('placeholder');
    await waitFor(() => expect(screen.queryByTestId('lazy-image-placeholder')).not.toBeInTheDocument());
    expect(screen.getByTestId('lazy-image-img')).toBeInTheDocument();
  });
});

describe('LazyImage (native) srcSet', () => {
  const srcSet = 'small.png 160w, mid.png 320w, big.png 640w';

  it('waits for the measured width, then asks for the file that covers it', async () => {
    render(<LazyImage src="a.png" srcSet={srcSet} alt="Banana" width="100%" height={80} />);
    expect(requests.has('lazy-image-img')).toBe(false);
    measure(screen.getByTestId('lazy-image'), 300);
    await waitFor(() => expect(request('img')?.source.uri).toBe('mid.png'));
  });

  it('counts the screen density in the file it asks for', async () => {
    const density = vi.spyOn(PixelRatio, 'get').mockReturnValue(2);
    render(<LazyImage src="a.png" srcSet={srcSet} alt="Banana" width="100%" height={80} />);
    measure(screen.getByTestId('lazy-image'), 300);
    await waitFor(() => expect(request('img')?.source.uri).toBe('big.png'));
    density.mockRestore();
  });

  it('keeps its file when the box gets smaller', async () => {
    render(<LazyImage src="a.png" srcSet={srcSet} alt="Banana" width="100%" height={80} />);
    measure(screen.getByTestId('lazy-image'), 300);
    await waitFor(() => expect(request('img')?.source.uri).toBe('mid.png'));
    measure(screen.getByTestId('lazy-image'), 100);
    await act(() => new Promise((resolve) => setTimeout(resolve, 50)));
    expect(request('img').source.uri).toBe('mid.png');
  });

  it('takes the largest for a box with no width of its own', () => {
    render(<LazyImage src="a.png" srcSet={srcSet} alt="Banana" />);
    expect(request('img').source.uri).toBe('big.png');
  });

  it('picks by density, keeps commas in a URL, and falls back to src', () => {
    expect(pickSource('a.png', srcSet, 100, 3)).toBe('mid.png');
    expect(pickSource('a.png', srcSet, 900, 2)).toBe('big.png');
    expect(pickSource('a.png', 'one.png 1x, two.png 2x', 100, 2)).toBe('two.png');
    expect(pickSource('a.png', 'i/w_160,q_80.png 160w,i/w_320,q_80.png 320w', 200, 1)).toBe('i/w_320,q_80.png');
    expect(pickSource('a.png', 'two files', 100, 1)).toBe('a.png');
    expect(pickSource('a.png', ' one.png ', 100, 2)).toBe('one.png');
    expect(retryUri('a.png?v=2', 1)).toBe('a.png?v=2&retry=1');
  });

  it('reads commas, bare URLs and a missing 1x as a browser does', () => {
    const pick = (set: string, density = 1) => pickSource('src.png', set, 100, density);
    for (const set of ['one.png,', ',one.png', 'one.png ,']) expect(pick(set, 2)).toBe('one.png');
    expect(pick(',')).toBe('src.png');
    expect(pick('a.png, b.png')).toBe('a.png');
    expect(pick('a.png, b.png', 2)).toBe('a.png');
    expect(pick('a.png, b.png 2x')).toBe('a.png');
    expect(pick('b.png 2x')).toBe('src.png');
    expect(pick('one.png 2x,', 2)).toBe('one.png');
    expect(pick('one.png foo')).toBe('src.png');
  });
});

describe('LazyImage (native) errors', () => {
  it('retries with a cache buster, then fails once', async () => {
    vi.useFakeTimers();
    const onError = vi.fn();
    render(<LazyImage src="a.png" alt="Banana" retryOnError maxRetries={1} retryDelay={50} onError={onError} />);
    fail('img');
    act(() => vi.advanceTimersByTime(50));
    expect(request('img').source.uri).toBe('a.png?retry=1');
    expect(onError).not.toHaveBeenCalled();
    fail('img');
    vi.useRealTimers();
    await waitFor(() => expect(screen.queryByTestId('lazy-image-img')).not.toBeInTheDocument());
    expect(onError).toHaveBeenCalledTimes(1);
  });

  it('shows a string fallback as a picture', () => {
    render(<LazyImage src="a.png" alt="Banana" fallback="broken.png" />);
    fail('img');
    expect(request('fallback')).toMatchObject({ source: { uri: 'broken.png' }, alt: 'Banana (fallback)' });
  });

  it('names a string fallback that cannot be read either', () => {
    render(<LazyImage src="a.png" alt="Banana" width={96} fallback="broken.png" />);
    fail('img');
    fail('fallback');
    expect(screen.getByTestId('lazy-image-fallback')).toHaveTextContent('Banana (fallback)');
  });

  it('shows a fallback element in a box of its own', () => {
    render(<LazyImage src="a.png" alt="Banana" width={96} fallback={<View testID="glyph" />} />);
    fail('img');
    expect(screen.getByTestId('lazy-image')).toHaveStyle({ width: '96px', height: '96px' });
    expect(screen.getByTestId('lazy-image-fallback')).toContainElement(screen.getByTestId('glyph'));
  });

  it('puts bare text handed as the fallback in a Text of its own', () => {
    render(<LazyImage src="a.png" alt="Banana" width={96} fallback={['Sem ', 'foto', <Text key="t">!</Text>]} />);
    fail('img');
    const run = screen.getByText('Sem foto');
    expect(run).not.toBe(screen.getByTestId('lazy-image-fallback'));
    expect(run.parentElement?.childNodes).toHaveLength(2);
  });

  it('leaves no box behind a failure with no fallback', () => {
    render(<LazyImage src="a.png" alt="Banana" />);
    fail('img');
    expect(screen.getByTestId('lazy-image')).not.toHaveStyle({ width: '40px' });
  });
});

describe('LazyImage (native) in a recycled row', () => {
  it('starts clean on a new src, and ignores the old request late answer', () => {
    const { rerender } = render(<LazyImage src="a.png" alt="Banana" />);
    const late = request('img').onError;
    load('img');
    rerender(<LazyImage src="b.png" alt="Uva" />);
    act(() => late?.({ nativeEvent: { error: 'gone' } }));
    expect(request('img').source.uri).toBe('b.png');
    expect(screen.getByTestId('lazy-image-skeleton')).toBeInTheDocument();
  });
});
