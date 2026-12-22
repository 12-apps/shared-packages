import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Carousel, type CarouselProps } from './index.native';
import { arrowPaint, indicatorGround, markPaint, thumbnailPaint } from './Carousel.paint.native';
import { enteringStyle } from './Carousel.transition.native';
import { drag, touch } from '../../../platform/__tests__/touch.fixture';
import { PT_BR_CAROUSEL_COPY } from '../../../pt-BR';
import { createUiTheme } from '../../../tokens/theme';

const photos = (count = 4) =>
  ['a', 'b', 'c', 'd'].slice(0, count).map((id) => ({ id, content: null, image: `https://x.test/${id}.jpg`, alt: `Foto ${id}` }));

const mount = async (props: Partial<CarouselProps> = {}) => {
  const all = { items: photos(), copy: PT_BR_CAROUSEL_COPY, ...props };
  const view = render(<Carousel {...all} />);
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});
  return { ...view, update: (next: Partial<CarouselProps>) => view.rerender(<Carousel {...all} {...next} />) };
};

const frame = () => screen.getByTestId('carousel-container');
const slide = (index: number) => screen.getByTestId(`carousel-slide-${index}`);
const shown = () => screen.getAllByTestId(/^carousel-slide-/).findIndex((el) => el.dataset.active === 'true');
const swipe = (from: number, to: number) => drag(slide(shown()), [from, 100], [to, 100]);

const reduceMotion = (reduced: boolean) =>
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);

beforeEach(() => {
  reduceMotion(true);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Carousel on React Native', () => {
  it('pages with a swipe, wraps, and reports each change', async () => {
    const onChange = vi.fn();
    await mount({ onChange });
    swipe(300, 100);
    expect(shown()).toBe(1);
    swipe(100, 300);
    swipe(100, 300);
    expect(shown()).toBe(3);
    expect(onChange.mock.calls).toEqual([[1], [0], [3]]);
  });

  it('stops at both ends without `loop`, and ignores a vertical drag', async () => {
    await mount({ loop: false });
    swipe(100, 300);
    expect(shown()).toBe(0);
    drag(slide(0), [100, 300], [100, 100]);
    expect(shown()).toBe(0);
    expect(screen.getByRole('button', { name: PT_BR_CAROUSEL_COPY.previous })).toHaveAttribute('aria-disabled', 'true');
    for (let i = 0; i < 5; i += 1) swipe(300, 100);
    expect(shown()).toBe(3);
    expect(screen.getByTestId('carousel-next-button')).toHaveAttribute('aria-disabled', 'true');
  });

  it('does not page when it is disabled under the finger', async () => {
    const onChange = vi.fn();
    const { update } = await mount({ onChange });
    touch(slide(0), 'touchstart', [300, 100], 1000);
    touch(slide(0), 'touchmove', [200, 100], 1100);
    update({ onChange, disabled: true });
    touch(slide(0), 'touchend', [100, 100], 1200);
    expect(onChange).not.toHaveBeenCalled();
    expect(shown()).toBe(0);
  });

  it.each<[string, string, Partial<CarouselProps>]>([
    ['an arrow, gone once it is disabled', 'carousel-next-button', { disabled: true }],
    ['a slide, gone once one is left', 'carousel-slide-1', { items: photos(1) }],
  ])('reads the next swipe after one that began on %s', async (_name, id, without) => {
    const onChange = vi.fn();
    const { update } = await mount({ onChange, startIndex: 1 });
    const gone = screen.getByTestId(id);
    touch(gone, 'touchstart', [300, 100], 1000);
    touch(gone, 'touchmove', [200, 100], 1100);
    update({ onChange, ...without });
    expect(gone.isConnected).toBe(false);
    // A browser still sends the lift to the element that left.
    touch(gone, 'touchend', [100, 100], 1200);
    update({ onChange });
    onChange.mockClear();
    const before = shown();
    swipe(300, 100);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(before + 1);
  });

  it.each<[string, boolean, () => HTMLElement]>([
    ['the padding of the frame', false, () => frame()],
    ['a slide', false, () => slide(0)],
    ['a slide, the padding touched before', true, () => slide(0)],
  ])('reads the next swipe after `loading` came and went under a finger on %s', async (_name, touchedBefore, target) => {
    const onChange = vi.fn();
    const props = { onChange, variant: 'cards' } as const;
    const { update } = await mount(props);
    const left = frame();
    if (touchedBefore) {
      touch(left, 'touchstart', [5, 100], 100);
      touch(left, 'touchend', [5, 100], 150);
    }
    const gone = target();
    touch(gone, 'touchstart', [300, 100], 1000);
    touch(gone, 'touchmove', [200, 100], 1100);
    update({ ...props, loading: true });
    expect(left.isConnected).toBe(false);
    // Counted, because an error thrown inside a listener reaches no `expect`.
    const ends = vi.fn();
    left.addEventListener('touchend', ends);
    touch(gone, 'touchend', [100, 100], 1200);
    expect(ends).toHaveBeenCalledOnce();
    expect(onChange).not.toHaveBeenCalled();

    update({ ...props, loading: false });
    swipe(300, 100);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(1);
  });

  it('pages from the arrows, the indicators and the thumbnails', async () => {
    await mount({ showThumbnails: true });
    fireEvent.click(screen.getByTestId('carousel-next-button'));
    expect(shown()).toBe(1);
    fireEvent.click(screen.getByTestId('carousel-prev-button'));
    expect(shown()).toBe(0);
    fireEvent.click(screen.getByRole('button', { name: PT_BR_CAROUSEL_COPY.goToSlide?.(3) }));
    expect(shown()).toBe(2);
    expect(screen.getByTestId('carousel-indicator-2')).toHaveAttribute('data-active', 'true');
    fireEvent.click(within(screen.getByTestId('carousel-thumbnails')).getByRole('button', { name: 'Foto d' }));
    expect(shown()).toBe(3);
  });

  it('reports a tap on the slide, and never the end of a swipe or a scroll', async () => {
    const onClick = vi.fn();
    await mount({ onClick });
    const photo = () => within(slide(shown())).getByRole('img');
    drag(photo(), [300, 100], [100, 100]);
    drag(photo(), [100, 300], [100, 100]);
    expect(onClick).not.toHaveBeenCalled();
    drag(photo(), [100, 100], [102, 100]);
    expect(onClick).toHaveBeenCalledExactlyOnceWith(photos()[1], 1);
  });

  it('answers the arrow keys and Enter in a browser', async () => {
    const onClick = vi.fn();
    await mount({ onClick });
    expect(frame()).toHaveAttribute('tabindex', '0');
    fireEvent.keyDown(frame(), { key: 'ArrowRight' });
    expect(shown()).toBe(1);
    fireEvent.keyDown(frame(), { key: 'Enter' });
    expect(onClick).toHaveBeenCalledExactlyOnceWith(photos()[1], 1);
  });

  it('takes a key it acts on from the page, and no arrow key while disabled or alone', async () => {
    const onChange = vi.fn();
    const { update } = await mount({ onChange });
    // `fireEvent` answers false once the event's default was prevented.
    expect(fireEvent.keyDown(frame(), { key: 'ArrowRight' })).toBe(false);
    expect(fireEvent.keyDown(frame(), { key: 'ArrowDown' })).toBe(true);
    expect(onChange).toHaveBeenCalledExactlyOnceWith(1);
    update({ onChange, disabled: true });
    expect(fireEvent.keyDown(frame(), { key: 'ArrowRight' })).toBe(true);
    update({ onChange, items: photos(1) });
    expect(fireEvent.keyDown(frame(), { key: 'ArrowRight' })).toBe(true);
    expect(onChange).toHaveBeenCalledOnce();
  });

  it('does not swipe while disabled', async () => {
    const onChange = vi.fn();
    await mount({ onChange, disabled: true });
    swipe(300, 100);
    expect(onChange).not.toHaveBeenCalled();
    expect(shown()).toBe(0);
  });

  it.each<[string, Partial<CarouselProps>, string]>([
    ['showArrows', {}, 'carousel-navigation'],
    ['showIndicators', {}, 'carousel-indicators'],
    ['showIndicators', { indicatorPosition: 'below' }, 'carousel-indicators'],
    ['showCounter', {}, 'carousel-counter'],
    ['showThumbnails', {}, 'carousel-thumbnails'],
  ])('draws what `%s` asks for, and not when it is off (%o)', async (flag, props, id) => {
    const { update } = await mount({ ...props, [flag]: true });
    expect(screen.getByTestId(id)).toBeInTheDocument();
    update({ ...props, [flag]: false });
    await waitFor(() => expect(screen.queryByTestId(id)).toBeNull());
  });

  it('writes the counter in white on the photo scrim', async () => {
    await mount({ showCounter: true });
    const counter = screen.getByTestId('carousel-counter');
    expect(counter).toHaveStyle({ color: 'rgb(255, 255, 255)' });
    expect(counter.parentElement).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.6)' });
  });

  it('reports focus and blur', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    await mount({ onFocus, onBlur });
    fireEvent.focusIn(frame());
    fireEvent.focusOut(frame());
    expect(onFocus).toHaveBeenCalledOnce();
    expect(onBlur).toHaveBeenCalledOnce();
  });

  const part = (id: string) => screen.getByTestId(id);
  it.each<[string, Partial<CarouselProps>, () => HTMLElement | null]>([
    ['color to the arrows', { color: 'danger' }, () => part('carousel-next-button')],
    ['color to the indicators', { color: 'danger' }, () => part('carousel-indicator-0')],
    ['arrowVariant', { arrowVariant: 'surface' }, () => part('carousel-next-button')],
    ['arrowPosition', { arrowPosition: 'outside' }, () => part('carousel-next-button')],
    ['indicatorVariant', { indicatorVariant: 'numbers' }, () => part('carousel-indicator-0')],
    ['indicatorPosition', { indicatorPosition: 'top' }, () => part('carousel-indicators')],
    ['counterPosition', { counterPosition: 'bottom-end' }, () => part('carousel-counter').parentElement],
    ['size to the thumbnails', { size: 'xl' }, () => part('carousel-thumbnail-0')],
    ['variant to the slides', { variant: 'cards' }, () => slide(0)],
    ['onClick, which makes the slide pressable', { onClick: () => {} }, () => slide(0)],
  ])('passes %s', async (_name, props, element) => {
    const { update } = await mount({ showCounter: true, showThumbnails: true });
    const before = element()?.outerHTML;
    update(props);
    expect(element()?.outerHTML).not.toBe(before);
  });

  it('says what it is: the region, the slide, the photo and the live track', async () => {
    const { update } = await mount();
    const region = screen.getByRole('region', { name: PT_BR_CAROUSEL_COPY.region });
    expect(region).toHaveAttribute('aria-roledescription', PT_BR_CAROUSEL_COPY.roleDescription);
    expect(slide(0)).toHaveAttribute('aria-label', PT_BR_CAROUSEL_COPY.slideLabel?.(1, 4));
    expect(slide(0)).toHaveAttribute('aria-roledescription', PT_BR_CAROUSEL_COPY.slideRoleDescription);
    expect(screen.getByRole('img', { name: 'Foto a' })).toBeInTheDocument();
    await waitFor(() => expect(screen.queryByRole('img', { name: 'Foto b' })).toBeNull());
    expect(screen.getByTestId('carousel-track')).toHaveAttribute('aria-live', 'polite');
    update({ autoPlay: true });
    expect(screen.getByTestId('carousel-track')).toHaveAttribute('aria-live', 'off');
  });

  it('starts at `startIndex`, clamps it, and words the counter from it', async () => {
    const { update } = await mount({ startIndex: 9, showCounter: true });
    expect(shown()).toBe(3);
    expect(screen.getByTestId('carousel-counter')).toHaveTextContent(PT_BR_CAROUSEL_COPY.position?.(4, 4) ?? '');
    update({ items: photos(2) });
    expect(shown()).toBe(1);
  });

  it('plays by itself, pauses under a pointer, and is still while disabled', async () => {
    const { update } = await mount({ autoPlay: true, autoPlayInterval: 1000 });
    vi.useFakeTimers();
    update({ autoPlay: true, autoPlayInterval: 500 });
    act(() => void vi.advanceTimersByTime(500));
    expect(shown()).toBe(1);
    fireEvent.mouseOver(frame());
    act(() => void vi.advanceTimersByTime(500));
    expect(shown()).toBe(1);
    fireEvent.mouseOut(frame());
    update({ autoPlay: true, disabled: true });
    act(() => void vi.advanceTimersByTime(9000));
    expect(shown()).toBe(1);
  });

  it('draws no chrome for one slide, no arrows while disabled or for touch, and the row below outside the frame', async () => {
    const { update } = await mount({ items: photos(1), showCounter: true, showThumbnails: true });
    for (const id of ['carousel-navigation', 'carousel-indicators', 'carousel-counter', 'carousel-thumbnails']) {
      await waitFor(() => expect(screen.queryByTestId(id)).toBeNull());
    }
    expect(frame()).not.toHaveAttribute('tabindex');
    update({ items: photos(), disabled: true });
    await waitFor(() => expect(screen.queryByTestId('carousel-navigation')).toBeNull());
    update({ items: photos(), hideArrowsOnTouch: true, indicatorPosition: 'below' });
    await waitFor(() => expect(screen.queryByTestId('carousel-navigation')).toBeNull());
    expect(frame()).not.toContainElement(screen.getByTestId('carousel-indicators'));
  });

  it('takes its height from the number, the size preset, or the proportion in `style`', async () => {
    const { update } = await mount();
    expect(frame()).toHaveStyle({ height: '400px' });
    update({ height: 220 });
    expect(frame()).toHaveStyle({ height: '220px' });
    update({ height: '100%', size: 'sm' });
    expect(frame()).toHaveStyle({ height: '300px' });
    update({ style: { height: 'auto', aspectRatio: 4 / 3 } });
    expect(frame()).toHaveStyle({ height: 'auto' });
    expect(Number.parseFloat(frame().style.aspectRatio)).toBeCloseTo(4 / 3);
  });

  it('wraps bare words in a Text and draws an element as given', async () => {
    await mount({
      items: [
        { id: 'w', title: 'Promoção', description: 'Só hoje', content: 'Leve dois' },
        { id: 'e', content: <Text testID="own">Meu slide</Text> },
      ],
    });
    expect(screen.getByRole('heading', { name: 'Promoção', level: 5 })).toBeInTheDocument();
    expect(slide(0)).toHaveTextContent('Leve dois');
    expect(slide(1)).toContainElement(screen.getByTestId('own'));
  });

  it('puts its words over a photo on a scrim, and a host element beside it', async () => {
    const [photo] = photos(1);
    const { update } = await mount({ items: [{ ...photo!, title: 'Promoção', content: 'Leve dois' }] });
    const caption = () => screen.getByTestId('carousel-caption');
    expect(caption()).toHaveTextContent('PromoçãoLeve dois');
    expect(caption()).toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.6)' });
    expect(screen.getByText('Leve dois')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
    update({ items: [{ ...photo!, title: 'Promoção', content: <Text testID="own">Meu slide</Text> }] });
    expect(caption()).not.toContainElement(screen.getByTestId('own'));
    update({ items: [{ ...photo!, content: <>Leve {2}</> }] });
    expect(caption()).toHaveTextContent('Leve 2');
    update({ items: [{ ...photo!, title: 'Promoção', description: 'Só hoje', content: null }] });
    expect(screen.getByText('Só hoje')).toHaveStyle({ color: 'rgb(255, 255, 255)' });
    expect(screen.getByText('Promoção')).not.toHaveStyle({ marginBottom: '0px' });
    update({ items: [{ ...photo!, title: 'Promoção', content: null }] });
    expect(screen.getByText('Promoção')).toHaveStyle({ marginBottom: '0px' });
    update({ items: [{ id: 'w', title: 'Promoção', content: null }] });
    expect(caption()).not.toHaveStyle({ backgroundColor: 'rgba(0, 0, 0, 0.6)' });
  });

  it('draws the painted colours: a chip only over the photo, and a number never dimmed', async () => {
    const theme = createUiTheme();
    const words = [{ id: 'a', content: 'um' }, { id: 'b', content: 'dois' }];
    const { update } = await mount({ items: words, showThumbnails: true, indicatorVariant: 'numbers' });
    expect(part('carousel-indicators')).toHaveStyle({ backgroundColor: indicatorGround(theme, 'numbers') });
    expect(part('carousel-thumbnail-1')).toHaveStyle({ opacity: '1' });
    expect(part('carousel-next-button')).toHaveStyle({ backgroundColor: arrowPaint(theme, 'primary', false).ground, opacity: '1' });
    update({ indicatorPosition: 'below' });
    expect(part('carousel-indicators')).not.toHaveStyle({ backgroundColor: indicatorGround(theme, 'numbers') });
  });

  it('inks a number for the ground it is on, and borders the current thumbnail', async () => {
    const theme = createUiTheme();
    const ink = (onPhoto: boolean) => markPaint(theme, { variant: 'numbers', color: 'warning', onPhoto, isActive: false }).ink;
    const words = [{ id: 'a', content: 'um' }, { id: 'b', content: 'dois' }];
    const { update } = await mount({ items: words, showThumbnails: true, indicatorVariant: 'numbers', color: 'warning' });
    expect(ink(true)).not.toBe(ink(false));
    const number = (id: string) => within(part(id)).getByText('2');
    expect(number('carousel-indicator-1')).toHaveStyle({ color: ink(true) });
    const { edge, ink: tileInk } = thumbnailPaint(theme);
    expect(number('carousel-thumbnail-1')).toHaveStyle({ color: tileInk });
    expect(part('carousel-thumbnail-0')).toHaveStyle({ borderTopColor: edge });
    expect(part('carousel-thumbnail-1')).not.toHaveStyle({ borderTopColor: edge });
    update({ indicatorPosition: 'below' });
    expect(number('carousel-indicator-1')).toHaveStyle({ color: ink(false) });
  });

  it('tints an arrow while it is pressed', async () => {
    await mount();
    const { ground, pressedGround } = arrowPaint(createUiTheme(), 'primary', false);
    const next = part('carousel-next-button');
    expect(next).toHaveStyle({ backgroundColor: ground });
    fireEvent.mouseDown(next);
    await waitFor(() => expect(next).toHaveStyle({ backgroundColor: pressedGround }));
    fireEvent.mouseUp(next);
    await waitFor(() => expect(next).toHaveStyle({ backgroundColor: ground }));
  });

  it('shows only a spinner while loading, and swipes once it is done', async () => {
    const { update } = await mount({ loading: true });
    const spinner = screen.getByRole('progressbar').outerHTML;
    update({ loading: true, color: 'danger' });
    expect(screen.getByRole('progressbar').outerHTML).not.toBe(spinner);
    await waitFor(() => expect(screen.queryByTestId('carousel-container')).toBeNull());
    update({ loading: false });
    swipe(300, 100);
    expect(shown()).toBe(1);
  });
});

describe('the page turn', () => {
  const visible = () => photos().flatMap((_, i) => (getComputedStyle(slide(i)).display === 'none' ? [] : [i]));

  it('keeps the photo it leaves under the new one until the turn ends', async () => {
    reduceMotion(false);
    // react-native-web ends every animation at once under a test runner, so the end is ours to call.
    const start = vi.fn<(end: Animated.EndCallback) => void>();
    const timing = vi.spyOn(Animated, 'timing').mockReturnValue({ start, stop: () => {} } as unknown as Animated.CompositeAnimation);
    await mount({ animation: 'fade' });
    expect(timing).not.toHaveBeenCalled();

    fireEvent.click(screen.getByTestId('carousel-next-button'));
    expect(visible()).toEqual([0, 1]);
    expect(slide(0)).toHaveAttribute('aria-hidden', 'true');
    expect(slide(1)).toHaveStyle({ opacity: '0' });
    expect(timing).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: 600 }));
    act(() => start.mock.calls[0]?.[0]({ finished: true }));
    expect(visible()).toEqual([1]);
  });

  it.each([
    ['zoom', 'scale(0)'],
    ['flip', 'translateX(300px)'],
    ['slide', 'translateY(-200px)'],
  ] as const)('starts a `%s` turn at %s', (animation, transform) => {
    const style = enteringStyle(animation, new Animated.Value(0), { width: 300, height: 200 });
    render(<Animated.View testID="entering" style={style} />);
    expect(screen.getByTestId('entering').style.transform).toBe(transform);
  });

  it('turns at once under reduced motion', async () => {
    const timing = vi.spyOn(Animated, 'timing');
    await mount({ animation: 'fade' });
    fireEvent.click(screen.getByTestId('carousel-next-button'));
    expect(visible()).toEqual([1]);
    expect(slide(1)).toHaveStyle({ opacity: '1' });
    expect(timing).not.toHaveBeenCalled();
  });
});
