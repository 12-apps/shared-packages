import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Image } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { boxMeasures, forgetProps, photoArrives, photoProps, propsOf } from './__tests__/native.fixture';
import { Lightbox, type LightboxItem, type LightboxProps, type LightboxRef } from './index.native';
import { drag, touch } from '../../../platform/__tests__/touch.fixture';
import { PT_BR_LIGHTBOX_COPY as copy } from '../../../pt-BR';

vi.mock('react-native', async (importOriginal) =>
  (await import('./__tests__/native.fixture')).recording(await importOriginal<typeof import('react-native')>()),
);

const photos = (count = 3): LightboxItem[] =>
  ['a', 'b', 'c', 'd', 'e'].slice(0, count).map((id) => ({ src: `https://x.test/${id}.jpg`, alt: `Foto ${id}`, caption: `Legenda ${id}` }));

const mount = async (props: Partial<LightboxProps> = {}) => {
  const ref = React.createRef<LightboxRef>();
  const onClose = vi.fn();
  const all = { copy, isOpen: true, onClose, items: photos(), ...props };
  const view = render(<Lightbox ref={ref} {...all} />);
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});
  return {
    ...view,
    onClose,
    ref: () => ref.current!,
    update: (next: Partial<LightboxProps>) => view.rerender(<Lightbox ref={ref} {...all} {...next} />),
  };
};

type Mounted = Awaited<ReturnType<typeof mount>>;

const closeAndReopen = async ({ update }: Mounted): Promise<void> => {
  update({ isOpen: false, items: photos(5) });
  await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  update({ isOpen: true, items: photos(5) });
};

const part = (suffix: string) => screen.getByTestId(`lightbox-${suffix}`);
const missing = (suffix: string) => screen.queryAllByTestId(`lightbox-${suffix}`).length === 0;
const press = (suffix: string) => fireEvent.click(part(suffix));
const shownSrc = () => (photoProps().source as { uri: string }).uri;
const shown = () => shownSrc().slice(-5, -4);

/** What the photo's own box says: `translateX(10px) translateY(0px) scale(1.2)`. */
const placed = () => {
  const [x, y, scale] = part('image').style.transform.match(/-?[\d.]+/g)!.map(Number);
  return { x, y, scale };
};
const zoom = () => Math.round(placed().scale! * 100) / 100;

const tap = (at: number, [x, y] = [100, 100]) => {
  touch(part('image'), 'touchstart', [x!, y!], at);
  touch(part('image'), 'touchend', [x!, y!], at + 50);
};
const pan = (dx: number, dy: number) => drag(part('image'), [200, 200], [200 + dx, 200 + dy]);

beforeEach(() => {
  forgetProps();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Lightbox on React Native: opening and closing', () => {
  it('draws nothing while closed, and one named dialog while open', async () => {
    const { update } = await mount({ isOpen: false });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    update({ isOpen: true });
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', `${copy.dialogLabel} - Foto a`);
    expect(screen.getByTestId('lightbox')).toBeInTheDocument();
    update({ isOpen: false });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('is closed unless it is told to be open', async () => {
    await mount({ isOpen: undefined });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('closes from the button, the hardware back and a swipe down, and not from a swipe up', async () => {
    const { onClose } = await mount();
    fireEvent.click(screen.getByRole('button', { name: copy.close }));
    expect(onClose).toHaveBeenCalledTimes(1);
    act(() => (propsOf('Modal').onRequestClose as () => void)());
    expect(onClose).toHaveBeenCalledTimes(2);
    pan(0, -150);
    expect(onClose).toHaveBeenCalledTimes(2);
    pan(0, 150);
    expect(onClose).toHaveBeenCalledTimes(3);
  });

  it('names an item with no alt by its place, and an empty viewer by the dialog alone', async () => {
    const { update } = await mount({ items: photos().map(({ src }) => ({ src })), startIndex: 1 });
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', `${copy.dialogLabel} - ${copy.itemPosition(2, 3)}`);
    expect(photoProps()['aria-label']).toBe(copy.imageFallback(2, 3));
    update({ items: [] });
    expect(screen.getByRole('dialog')).toHaveAttribute('aria-label', copy.dialogLabel);
  });

  it('uses the caller\'s test id for every part', async () => {
    await mount({ dataTestId: 'fotos', thumbnails: true, autoplay: true });
    for (const suffix of ['', '-content', '-close', '-prev', '-next', '-zoom-controls', '-zoom-in', '-zoom-out', '-zoom-reset', '-autoplay', '-image', '-loading', '-caption', '-counter', '-thumbnails', '-thumbnail-2'])
      expect(screen.getByTestId(`fotos${suffix}`)).toBeInTheDocument();
  });

  it('answers again when it is reopened before it has faded out, and goes once it has', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const { update } = await mount({ isOpen: false });
    update({ isOpen: true });
    const leaves = () => {
      const ended = new Event('animationend', { bubbles: true });
      act(() => void screen.getByTestId('lightbox').dispatchEvent(ended));
    };
    update({ isOpen: false });
    // Still on its way out.
    expect(part('image')).toBeInTheDocument();
    update({ isOpen: true });
    leaves();
    pan(-150, 0);
    expect(shown()).toBe('b');
    update({ isOpen: false });
    leaves();
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('keeps the photo and the zoom over a close and a reopen, and starts again once remounted', async () => {
    const { update, unmount } = await mount();
    press('next');
    press('zoom-in');
    update({ isOpen: false });
    update({ isOpen: true });
    expect([shown(), zoom()]).toEqual(['b', 1.2]);
    unmount();
    await mount();
    expect([shown(), zoom()]).toEqual(['a', 1]);
  });
});

describe('Lightbox on React Native: paging', () => {
  it('pages with a swipe either way', async () => {
    await mount();
    pan(-150, 5);
    expect(shown()).toBe('b');
    pan(150, 5);
    expect(shown()).toBe('a');
  });

  describe.each([
    ['the photo turns', 'image', false, async ({ ref }: Mounted) => act(() => ref().goTo(1))],
    ['the photo turns while zoomed in', 'image', true, async ({ ref }: Mounted) => act(() => ref().goTo(1))],
    ['the photo fails', 'image', false, async () => act(() => (photoProps().onError as () => void)())],
    ['the photo fails while zoomed in', 'image', true, async () => act(() => (photoProps().onError as () => void)())],
    ['the viewer closes', 'image', false, closeAndReopen],
    ['the viewer closes while zoomed in', 'image', true, closeAndReopen],
    ['the viewer closes, touched beside the photo,', 'content', false, closeAndReopen],
  ])('when %s under a finger', (_name, touched, isZoomed, leave) => {
    it.each([
      ['sideways', [90, 0]],
      ['down', [0, 90]],
      ['nowhere yet', null],
    ])('still pages both ways and closes with the next swipes, the finger having gone %s', async (_way, moved) => {
      const view = await mount({ items: photos(5) });
      if (isZoomed) press('zoom-in');
      const gone = part(touched);
      // Far from where the next swipes start, so one read from here would go another way.
      touch(gone, 'touchstart', [20, 20], 100);
      if (moved) touch(gone, 'touchmove', [20 + moved[0]!, 20 + moved[1]!], 200);
      await leave(view);
      expect(gone.isConnected).toBe(false);
      // Counted, because an error thrown inside a listener reaches no `expect`.
      const ends = vi.fn();
      gone.addEventListener('touchend', ends);
      touch(gone, 'touchend', [20, 20], 900);
      expect(ends).toHaveBeenCalledOnce();

      if (!missing('zoom-reset')) press('zoom-reset');
      act(() => view.ref().goTo(2));
      view.onClose.mockClear();
      pan(-150, 0);
      expect(shown()).toBe('d');
      pan(150, 0);
      expect(shown()).toBe('c');
      expect(view.onClose).not.toHaveBeenCalled();
      pan(0, 150);
      expect(view.onClose).toHaveBeenCalledOnce();
      expect(shown()).toBe('c');
    });
  });

  it('ignores a short drag', async () => {
    const { onClose } = await mount();
    drag(part('image'), [200, 200], [170, 200], { ms: 900 });
    drag(part('image'), [200, 200], [200, 230], { ms: 900 });
    expect(shown()).toBe('a');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('stops at both ends without `loop`, where the arrow is disabled', async () => {
    await mount();
    expect(part('prev')).toHaveAttribute('aria-disabled', 'true');
    expect(part('next')).not.toHaveAttribute('aria-disabled', 'true');
    pan(150, 0);
    expect(shown()).toBe('a');
    press('next');
    expect(part('prev')).not.toHaveAttribute('aria-disabled', 'true');
    press('next');
    expect(part('next')).toHaveAttribute('aria-disabled', 'true');
    pan(-150, 0);
    expect(shown()).toBe('c');
  });

  it('wraps both ways with `loop`', async () => {
    await mount({ loop: true });
    press('prev');
    expect(shown()).toBe('c');
    press('next');
    expect(shown()).toBe('a');
  });

  it('counts the photos aloud and shows each caption', async () => {
    await mount();
    expect(part('counter')).toHaveTextContent('1 / 3');
    expect(part('counter')).toHaveAttribute('aria-live', 'polite');
    expect(part('caption')).toHaveTextContent('Legenda a');
    press('next');
    expect(part('counter')).toHaveTextContent('2 / 3');
    expect(part('caption')).toHaveTextContent('Legenda b');
  });

  it('pages from the thumbnails, which name each photo', async () => {
    const { update } = await mount({ thumbnails: true });
    fireEvent.click(part('thumbnail-2'));
    expect(shown()).toBe('c');
    expect(part('thumbnail-0')).toHaveAttribute('aria-label', 'Foto a');
    update({ thumbnails: true, items: photos().map(({ src }) => ({ src })) });
    expect(part('thumbnail-0')).toHaveAttribute('aria-label', copy.thumbnailFallback(1));
  });

  it('answers its ref: open, next, prev, goTo and close', async () => {
    const { ref, onClose } = await mount({ startIndex: 1 });
    act(() => ref().next());
    expect(shown()).toBe('c');
    act(() => ref().prev());
    expect(shown()).toBe('b');
    act(() => ref().goTo(9));
    expect(shown()).toBe('c');
    act(() => ref().open());
    expect(shown()).toBe('a');
    act(() => ref().open(1));
    expect(shown()).toBe('b');
    act(() => {
      ref().prev();
      ref().next();
      ref().next();
    });
    expect(shown()).toBe('c');
    act(() => ref().close());
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

describe('Lightbox on React Native: what it is given', () => {
  it('survives no items at all, with every option on', async () => {
    const { ref, onClose } = await mount({ items: [], thumbnails: true, autoplay: true, loop: true });
    act(() => {
      ref().next();
      ref().prev();
      ref().goTo(2);
    });
    for (const suffix of ['image', 'video', 'caption', 'counter', 'prev', 'next', 'zoom-controls', 'autoplay', 'thumbnails'])
      expect(missing(suffix)).toBe(true);
    press('close');
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('draws nothing to page with for one photo', async () => {
    await mount({ items: photos(1), thumbnails: true, autoplay: true, loop: true });
    for (const suffix of ['prev', 'next', 'counter', 'thumbnails', 'autoplay']) expect(missing(suffix)).toBe(true);
    expect(missing('zoom-controls')).toBe(false);
    pan(-150, 0);
    expect(shown()).toBe('a');
  });

  it.each([
    [-3, 'a'],
    [1, 'b'],
    [99, 'c'],
  ])('starts at %s as photo %s', async (startIndex, photo) => {
    await mount({ startIndex });
    expect(shown()).toBe(photo);
  });

  it('shows the last photo left when the list shrinks under it, at 1x', async () => {
    const { update } = await mount({ startIndex: 2 });
    press('zoom-in');
    update({ items: photos(2) });
    expect([shown(), zoom()]).toEqual(['b', 1]);
    update({ items: photos(3) });
    expect(shown()).toBe('b');
    update({ items: [] });
    expect(missing('image')).toBe(true);
    update({ items: photos(3) });
    expect(shown()).toBe('a');
  });

  it('hides the arrows, the captions and the zoom on request', async () => {
    await mount({ showControls: false, showCaptions: false, zoomable: false });
    for (const suffix of ['prev', 'next', 'caption', 'zoom-controls']) expect(missing(suffix)).toBe(true);
    tap(1000);
    tap(1150);
    expect(zoom()).toBe(1);
    pan(-150, 0);
    expect(shown()).toBe('b');
  });

  it('drops the zoom while it is not allowed, and counts no double tap made then', async () => {
    const { update } = await mount({ items: photos(1) });
    press('zoom-in');
    update({ items: photos(1), zoomable: false });
    expect(zoom()).toBe(1);
    tap(1000);
    tap(1150);
    update({ items: photos(1) });
    expect(zoom()).toBe(1.2);
  });

  it('has no filmstrip, no slideshow and no way past the last photo unless asked', async () => {
    vi.useFakeTimers();
    await mount();
    expect([missing('thumbnails'), missing('autoplay')]).toEqual([true, true]);
    act(() => vi.advanceTimersByTime(20000));
    expect(shown()).toBe('a');
  });

  it.each([
    ['its alt', { alt: 'Preparo do prato' }, 'Preparo do prato'],
    ['its place', {}, copy.videoFallback(1, 2)],
  ])('names a video by %s, with no zoom', async (_name, words, label) => {
    await mount({ items: [{ src: 'https://x.test/v.mp4', type: 'video', ...words }, ...photos(1)], thumbnails: true });
    expect(part('video')).toHaveTextContent(label);
    expect(part('video')).toHaveAttribute('aria-label', label);
    expect(missing('zoom-controls')).toBe(true);
    expect(missing('image')).toBe(true);
    drag(part('video'), [200, 200], [50, 200]);
    expect(shown()).toBe('a');
  });

  it('says what a photo that does not come was, and still pages', async () => {
    await mount();
    expect(missing('loading')).toBe(false);
    act(() => photoProps().onError?.());
    expect(part('image')).toHaveTextContent('Foto a');
    expect(part('image')).toHaveAttribute('aria-label', 'Foto a');
    expect(missing('loading')).toBe(true);
    drag(part('image'), [200, 200], [50, 200]);
    expect(shown()).toBe('b');
    expect(missing('loading')).toBe(false);
    expect(part('image')).not.toHaveTextContent('Foto b');
  });

  it.each([
    ['as it is', false],
    ['zoomed in', true],
  ])('has no zoom for a photo that failed %s, by button or double tap, and still pages and closes', async (_name, isZoomed) => {
    const { onClose } = await mount({ startIndex: 1 });
    if (isZoomed) press('zoom-in');
    act(() => photoProps().onError?.());
    const pressed = missing('zoom-in') ? 0 : fireEvent.click(part('zoom-in'));
    tap(1000);
    tap(1150);
    pan(0, 150);
    expect(onClose).toHaveBeenCalledOnce();
    pan(-150, 0);
    expect(shown()).toBe('c');
    expect(pressed).toBe(0);
    // The zoom is back with a photo that may come, at 1x.
    expect([missing('zoom-in'), zoom()]).toEqual([false, 1]);
    // A press this soon after a drag is taken for its end, so by double tap.
    tap(9000);
    tap(9150);
    expect(zoom()).toBe(1.2);
  });

  it('allows the zoom again when a failed photo is asked for again', async () => {
    const { update } = await mount({ items: photos(1) });
    act(() => photoProps().onError?.());
    expect(missing('zoom-controls')).toBe(true);
    update({ items: photos(1), isOpen: false });
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    update({ items: photos(1), isOpen: true });
    expect([missing('loading'), missing('zoom-controls')]).toEqual([false, false]);
    act(() => photoProps().onError?.());
    update({ items: [{ src: 'https://x.test/z.jpg' }] });
    expect([shown(), missing('zoom-controls')]).toEqual(['z', false]);
  });

  it('starts at 1x, and pages, when a new address replaces a photo that failed zoomed in', async () => {
    const { update } = await mount();
    press('zoom-in');
    act(() => photoProps().onError?.());
    update({ items: [{ src: 'https://x.test/z.jpg' }, ...photos().slice(1)] });
    expect([shown(), zoom()]).toEqual(['z', 1]);
    pan(-150, 0);
    expect(shown()).toBe('b');
  });

  it('spins until the photo comes, and again for a new address', async () => {
    const { update } = await mount();
    photoArrives(800, 600);
    expect(missing('loading')).toBe(true);
    update({ items: [{ src: 'https://x.test/z.jpg' }] });
    expect(missing('loading')).toBe(false);
  });
});

describe('Lightbox on React Native: zoom', () => {
  it('steps in, out and back, and starts again at 1x on the next photo', async () => {
    await mount();
    press('zoom-in');
    press('zoom-in');
    expect(zoom()).toBe(1.44);
    press('zoom-out');
    expect(zoom()).toBe(1.2);
    press('zoom-reset');
    expect(zoom()).toBe(1);
    press('zoom-in');
    press('next');
    expect(zoom()).toBe(1);
  });

  it('stays between 0.5x and 5x', async () => {
    await mount();
    for (let i = 0; i < 12; i += 1) press('zoom-in');
    expect(zoom()).toBe(5);
    for (let i = 0; i < 20; i += 1) press('zoom-out');
    expect(zoom()).toBe(0.5);
  });

  it('zooms in on a double tap, and back on the next', async () => {
    await mount();
    tap(1000);
    expect(zoom()).toBe(1);
    tap(1150);
    expect(zoom()).toBe(1.2);
    // The third tap of three is the first of a new pair.
    tap(1250);
    expect(zoom()).toBe(1.2);
    tap(1350);
    expect(zoom()).toBe(1);
  });

  it('does not take two slow taps, a drag and a tap, or two fingers for a double tap', async () => {
    await mount();
    tap(1000);
    tap(1310);
    expect(zoom()).toBe(1);
    // A drag that ends where a tap follows at once.
    touch(part('image'), 'touchstart', [100, 100], 3000);
    touch(part('image'), 'touchmove', [110, 100], 3010);
    touch(part('image'), 'touchend', [110, 100], 3020);
    tap(3050);
    expect(zoom()).toBe(1);
    touch(part('image'), 'touchstart', [100, 100], 5000);
    touch(part('image'), 'touchstart', [200, 100], 5010, [[100, 100], [200, 100]]);
    touch(part('image'), 'touchend', [100, 100], 5020);
    tap(5050);
    expect(zoom()).toBe(1);
  });

  it('does not take the end of a pan for a tap', async () => {
    await mount();
    press('zoom-in');
    const slide = (at: number) => {
      touch(part('image'), 'touchstart', [100, 100], at);
      touch(part('image'), 'touchmove', [110, 100], at + 10);
      touch(part('image'), 'touchend', [110, 100], at + 20);
    };
    slide(1000);
    tap(1050);
    expect(zoom()).toBe(1.2);
    slide(1150);
    expect(zoom()).toBe(1.2);
  });

  it('keeps the zoom at an end of the gallery, and drops it for a thumbnail', async () => {
    const { ref } = await mount({ thumbnails: true });
    press('zoom-in');
    act(() => ref().prev());
    expect([shown(), zoom()]).toEqual(['a', 1.2]);
    press('thumbnail-1');
    expect([shown(), zoom()]).toEqual(['b', 1]);
  });

  it('neither pages nor closes while zoomed in, and does again at 1x', async () => {
    const { onClose } = await mount();
    press('zoom-in');
    pan(-150, 0);
    pan(0, 150);
    expect(shown()).toBe('a');
    expect(onClose).not.toHaveBeenCalled();
    press('zoom-reset');
    // Steps in and as many out land on 1x again.
    for (const step of ['zoom-in', 'zoom-in', 'zoom-in', 'zoom-out', 'zoom-out', 'zoom-out']) press(step);
    pan(-150, 0);
    expect(shown()).toBe('b');
  });

  it('pages when it is zoomed out below 1x', async () => {
    await mount();
    press('zoom-out');
    pan(-150, 0);
    expect(shown()).toBe('b');
  });

  it('pans the zoomed photo as far as its own edge, and not where it still fits', async () => {
    await mount();
    boxMeasures(300, 600);
    // Fitted at 300 by 150, so at 1.44x it is 432 wide and 216 high.
    photoArrives(800, 400);
    pan(20, 20);
    expect(placed()).toEqual({ x: 0, y: 0, scale: 1 });
    press('zoom-in');
    press('zoom-in');
    pan(40, 40);
    expect(placed()).toMatchObject({ x: 40, y: 0 });
    pan(20, 0);
    expect(placed().x).toBe(60);
    pan(200, 0);
    expect(placed().x).toBeCloseTo(66);
    pan(-400, 0);
    expect(placed().x).toBeCloseTo(-66);
    press('zoom-out');
    expect(placed().x).toBeCloseTo(-30);
    press('zoom-reset');
    expect(placed().x).toBeCloseTo(0);
  });

  it('holds the panned photo inside again after a rotation', async () => {
    await mount();
    boxMeasures(300, 600);
    photoArrives(400, 800);
    press('zoom-in');
    pan(0, 400);
    expect(placed().y).toBeCloseTo(60);
    boxMeasures(600, 300);
    expect(placed()).toMatchObject({ x: 0 });
    expect(placed().y).toBeCloseTo(30);
  });

  it.each([
    ['a browser', { target: { naturalWidth: 800, naturalHeight: 400 } }, 0],
    ['nobody', {}, 60],
  ])('takes the size of the photo from %s', async (_name, nativeEvent, y) => {
    await mount();
    boxMeasures(300, 600);
    act(() => photoProps().onLoad?.({ nativeEvent }));
    press('zoom-in');
    pan(0, 400);
    expect(placed().y).toBeCloseTo(y);
  });
});

describe('Lightbox on React Native: autoplay', () => {
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('advances every 4 s, pauses and resumes from its button', async () => {
    vi.useFakeTimers();
    await mount({ autoplay: true, loop: true });
    expect(part('autoplay')).toHaveAttribute('aria-label', copy.pause);
    advance(3999);
    expect(shown()).toBe('a');
    advance(1);
    expect(shown()).toBe('b');
    press('autoplay');
    expect(part('autoplay')).toHaveAttribute('aria-label', copy.play);
    advance(20000);
    expect(shown()).toBe('b');
    press('autoplay');
    advance(4000);
    expect(shown()).toBe('c');
    advance(4000);
    expect(shown()).toBe('a');
  });

  it('keeps its own interval, and its pause, over a new object of the same options', async () => {
    vi.useFakeTimers();
    const { update } = await mount({ autoplay: { interval: 1000 } });
    advance(600);
    update({ autoplay: { interval: 1000 } });
    advance(400);
    expect(shown()).toBe('b');
    press('autoplay');
    update({ autoplay: { interval: 1000 } });
    advance(5000);
    expect(shown()).toBe('b');
  });

  it('waits for nothing with one photo', async () => {
    vi.useFakeTimers();
    await mount({ autoplay: true, items: photos(1) });
    advance(1);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('starts the wait again on a page turn', async () => {
    vi.useFakeTimers();
    await mount({ autoplay: true });
    advance(3000);
    press('next');
    advance(3000);
    expect(shown()).toBe('b');
    advance(1000);
    expect(shown()).toBe('c');
  });

  it('stops when it closes, when it is hidden, and when it goes away', async () => {
    vi.useFakeTimers();
    const { update, unmount } = await mount({ autoplay: true });
    press('close');
    advance(9000);
    // The host has not hidden it yet, and it no longer advances.
    expect(shown()).toBe('a');
    update({ autoplay: true, isOpen: false });
    update({ autoplay: true, isOpen: true });
    advance(4000);
    expect(shown()).toBe('b');
    update({ autoplay: true, isOpen: false });
    advance(9000);
    update({ autoplay: true, isOpen: true });
    expect(shown()).toBe('b');
    // Lets the test tools' own zero timers go, and leaves the slideshow's.
    advance(1);
    expect(vi.getTimerCount()).toBe(1);
    unmount();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe('Lightbox on React Native: the photos a step away', () => {
  const fetchedBy = (prefetch: { mock: { calls: unknown[][] } }) => prefetch.mock.calls.map(([src]) => String(src).slice(-5, -4)).sort();

  it('fetches both once, and only while open', async () => {
    const prefetch = vi.spyOn(Image, 'prefetch').mockResolvedValue(true);
    const { update } = await mount({ items: photos(5), startIndex: 2, isOpen: false });
    expect(prefetch).not.toHaveBeenCalled();
    update({ isOpen: true });
    expect(fetchedBy(prefetch)).toEqual(['b', 'd']);
    press('next');
    press('prev');
    expect(fetchedBy(prefetch)).toEqual(['b', 'c', 'd', 'e']);
  });

  it('goes round the ends only with `loop`, and leaves videos alone', async () => {
    const prefetch = vi.spyOn(Image, 'prefetch').mockResolvedValue(true);
    const items: LightboxItem[] = [...photos(1), { src: 'https://x.test/v.mp4', type: 'video' }, ...photos(3).slice(2)];
    const { unmount } = await mount({ items });
    expect(prefetch).not.toHaveBeenCalled();
    unmount();
    await mount({ items, loop: true });
    expect(fetchedBy(prefetch)).toEqual(['c']);
  });

  it('never fetches the photo it is showing', async () => {
    const prefetch = vi.spyOn(Image, 'prefetch').mockResolvedValue(true);
    await mount({ items: photos(1), loop: true });
    expect(prefetch).not.toHaveBeenCalled();
  });

  it('asks again for one that failed, and says nothing after unmount', async () => {
    const complain = vi.spyOn(console, 'error');
    const prefetch = vi.spyOn(Image, 'prefetch').mockRejectedValue(new Error('offline'));
    const { unmount } = await mount();
    expect(fetchedBy(prefetch)).toEqual(['b']);
    press('next');
    await act(async () => {});
    press('prev');
    expect(fetchedBy(prefetch)).toEqual(['a', 'b', 'b', 'c']);
    unmount();
    await act(async () => {});
    expect(complain).not.toHaveBeenCalled();
  });
});
