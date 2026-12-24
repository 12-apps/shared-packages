/**
 * What the native viewer hands to React Native where jsdom shows no result: the
 * modal's own options, the picture's, the sizes and places, and the insets.
 */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Easing, StyleSheet } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { forgetProps, photoArrives, photoProps, propsOf } from './__tests__/native.fixture';
import { Lightbox, type LightboxProps } from './index.native';
import { BACKDROP, CONTROL_GROUND, DISABLED_INK, glyphInk, THUMBNAIL_TILE, WORDS_GROUND, wordsInk } from './Lightbox.paint.native';
import { createUiTheme } from '../../../tokens/theme';
import RestartAlt from '../../../icons/glyphs/RestartAlt';
import ZoomIn from '../../../icons/glyphs/ZoomIn';
import ZoomOut from '../../../icons/glyphs/ZoomOut';
import { ICON_PATHS, type IconName } from '../../../icons/paths.generated';
import { useSwipe } from '../../../platform/use-swipe.native';
import { PT_BR_LIGHTBOX_COPY } from '../../../pt-BR';
import { decomposeColor } from '../../../tokens/color';

const screenSize = vi.hoisted(() => ({ width: 390, height: 844, scale: 1, fontScale: 1 }));

vi.mock('react-native', async (importOriginal) => ({
  ...(await import('./__tests__/native.fixture')).recording(await importOriginal<typeof import('react-native')>()),
  useWindowDimensions: () => screenSize,
}));

vi.mock('../../../platform/use-swipe.native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../../platform/use-swipe.native')>();
  return { useSwipe: vi.fn(actual.useSwipe) };
});

const items = ['a', 'b', 'c'].map((id) => ({ src: `https://x.test/${id}.jpg`, alt: `Foto ${id}`, caption: `Legenda ${id}` }));
const video = { src: 'https://x.test/v.mp4', type: 'video' as const };

const element = (props: Partial<LightboxProps> = {}) => (
  <Lightbox copy={PT_BR_LIGHTBOX_COPY} isOpen onClose={() => {}} items={items} {...props} />
);
const GLYPH_INK = glyphInk(createUiTheme());
const WORDS_INK = wordsInk(createUiTheme());

const mount = async (props: Partial<LightboxProps> = {}, wrapper?: React.ComponentType<{ children: React.ReactNode }>) => {
  const view = render(element(props), { wrapper });
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});
  return { update: (next: Partial<LightboxProps>) => view.rerender(element({ ...props, ...next })) };
};

const reduceMotion = (reduced: boolean) => vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);

type Part = Parameters<typeof propsOf>[0];
const byId = (part: Part, suffix: string) => propsOf(part, (props) => props.testID === `lightbox-${suffix}`);
/** The flat style of a part, with a pressable's own function answered. */
const styleOf = (part: Part, suffix: string, pressed = false): Record<string, unknown> => {
  const { style } = byId(part, suffix);
  return StyleSheet.flatten((typeof style === 'function' ? style({ pressed }) : style) as object) as Record<string, unknown>;
};
const LOOK = [
  'position', 'top', 'right', 'bottom', 'left', 'width', 'height', 'maxWidth', 'flexGrow', 'alignItems', 'justifyContent', 'overflow',
  'paddingTop', 'paddingLeft', 'borderTopLeftRadius', 'backgroundColor', 'color', 'fontSize', 'textAlign', 'pointerEvents',
] as const;
const lookOf = (node: Element) => {
  const computed = getComputedStyle(node);
  return Object.fromEntries(LOOK.map((name) => [name, computed[name]]));
};
/** What the eye finds at the place of `suffix`: its element's computed style, or that of the element around it. */
const css = (suffix: string, up?: 1) => {
  const own = screen.getByTestId(`lightbox-${suffix}`);
  return lookOf(up ? own.parentElement! : own);
};
/** jsdom writes every colour in full; so does this. */
const asCss = (color: string): string => {
  const { type, values } = decomposeColor(color);
  return `${type}(${values.join(', ')})`;
};

const drawn = (name: IconName): string => ICON_PATHS[name][0]!;

beforeEach(() => {
  forgetProps();
  reduceMotion(true);
});

afterEach(() => {
  vi.restoreAllMocks();
});

describe('the modal', () => {
  it('lies over the whole screen, bars included, clear, in both orientations', async () => {
    await mount();
    expect(propsOf('Modal')).toMatchObject({
      visible: true,
      transparent: true,
      statusBarTranslucent: true,
      navigationBarTranslucent: true,
      supportedOrientations: ['portrait', 'landscape'],
    });
  });

  it('just appears when it is mounted open, and does not start to fade when the answer comes', async () => {
    reduceMotion(false);
    await mount();
    expect(propsOf('Modal').animationType).toBe('none');
  });

  it('does not fade before the system answered', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockReturnValue(new Promise(() => {}));
    const { update } = await mount({ isOpen: false });
    update({ isOpen: true });
    expect(propsOf('Modal').animationType).toBe('none');
  });

  it.each([
    ['fades', false, 'fade'],
    ['does not fade', true, 'none'],
  ])('%s once the system answered that reduced motion is %s', async (_name, reduced, animation) => {
    reduceMotion(reduced);
    const { update } = await mount({ isOpen: false });
    update({ isOpen: true });
    expect(propsOf('Modal').animationType).toBe(animation);
    update({ isOpen: false });
    expect(propsOf('Modal')).toMatchObject({ visible: false, animationType: animation });
  });
});

describe('the photo', () => {
  it('is fitted whole, named, and never fades in on Android', async () => {
    await mount();
    expect(photoProps()).toMatchObject({
      source: { uri: items[0]!.src },
      resizeMode: 'contain',
      fadeDuration: 0,
      role: 'img',
      accessible: true,
      'aria-label': 'Foto a',
    });
    expect(StyleSheet.flatten(photoProps().style as object)).toMatchObject({ width: '100%', height: '100%' });
    expect(css('image')).toMatchObject({ width: '100%', height: '100%' });
    expect(css('image', 1)).toMatchObject({ width: '90%', height: '80%' });
    // In a browser the page would take the drag that pans it.
    const box = propsOf('View', (props) => 'onLayout' in props);
    expect(StyleSheet.flatten(box.style as object)).toMatchObject({ touchAction: 'pinch-zoom', userSelect: 'none' });
  });

  it('keeps the same load handlers, so nothing loads twice', async () => {
    const { update } = await mount();
    const { onLoad, onError } = photoProps();
    update({ showCaptions: false });
    fireEvent.click(screen.getByTestId('lightbox-zoom-in'));
    photoArrives(800, 600);
    expect(photoProps().onLoad).toBe(onLoad);
    expect(photoProps().onError).toBe(onError);
  });

  it.each([
    [false, 200],
    [true, 0],
  ])('steps the zoom, with reduced motion %s, over %s ms', async (reduced, duration) => {
    reduceMotion(reduced);
    const timing = vi.spyOn(Animated, 'timing');
    await mount();
    timing.mockClear();
    fireEvent.click(screen.getByTestId('lightbox-zoom-in'));
    expect(timing.mock.calls.map(([, config]) => config)).toEqual([
      expect.objectContaining({ toValue: 1.2, duration, easing: Easing.ease, useNativeDriver: false }),
      expect.objectContaining({ toValue: { x: 0, y: 0 }, duration, useNativeDriver: false }),
    ]);
  });

  it('drops a zoom step that a new one, or an unmount, cuts short', async () => {
    const stop = vi.fn();
    vi.spyOn(Animated, 'parallel').mockReturnValue({ start: vi.fn(), stop, reset: vi.fn() });
    await mount();
    stop.mockClear();
    fireEvent.click(screen.getByTestId('lightbox-zoom-in'));
    expect(stop).toHaveBeenCalledTimes(1);
    cleanup();
    expect(stop).toHaveBeenCalledTimes(2);
  });

  it('spins in the middle, out of the way of the finger and of the screen reader', async () => {
    await mount();
    expect(byId('ActivityIndicator', 'loading')).toMatchObject({ color: WORDS_INK, size: 40 });
    const veil = propsOf('View', (props) => props['aria-hidden'] === true);
    expect(veil.pointerEvents).toBe('none');
    expect(StyleSheet.flatten(veil.style as object)).toEqual({
      position: 'absolute', top: 0, right: 0, bottom: 0, left: 0, alignItems: 'center', justifyContent: 'center',
    });
  });

  it('is replaced by one named picture and its words, held to the width of a caption', async () => {
    await mount({ items: [video] });
    expect(byId('View', 'video')).toMatchObject({ role: 'img', accessible: true });
    expect(styleOf('View', 'video')).toEqual({ maxWidth: '80%', alignItems: 'center', gap: 8 });
    const words = screen.getByText(PT_BR_LIGHTBOX_COPY.videoFallback(1, 1));
    expect(lookOf(words)).toMatchObject({ color: asCss(WORDS_INK), textAlign: 'center' });
    const glyph = screen.getByTestId('lightbox-video').querySelector('svg')!;
    expect(glyph.getAttribute('width')).toBe('64');
    expect(glyph.outerHTML).toContain(WORDS_INK);
    expect(glyph.innerHTML).toContain(drawn('PlayArrow'));
  });
});

it('draws a broken picture where the photo did not come', async () => {
  await mount();
  act(() => photoProps().onError?.());
  expect(screen.getByTestId('lightbox-image').innerHTML).toContain(drawn('BrokenImage'));
});

it.each([
  ['zoom-in', PT_BR_LIGHTBOX_COPY.zoomIn, ZoomIn],
  ['zoom-out', PT_BR_LIGHTBOX_COPY.zoomOut, ZoomOut],
  ['zoom-reset', PT_BR_LIGHTBOX_COPY.resetZoom, RestartAlt],
])('draws on %s its own glyph and no other', async (suffix, label, { paths }) => {
  await mount();
  const button = screen.getByRole('button', { name: label });
  expect(button).toBe(screen.getByTestId(`lightbox-${suffix}`));
  const lines = [...button.querySelectorAll('path')];
  expect(lines.map((line) => line.getAttribute('d'))).toEqual(paths);
  expect(lines.map((line) => line.getAttribute('fill'))).toEqual(paths.map(() => GLYPH_INK));
});

describe('the swipe', () => {
  const given = () => vi.mocked(useSwipe).mock.lastCall![0];

  it('answers both axes past the shared distance, while open and not zoomed in', async () => {
    const { update } = await mount();
    expect(given()).toMatchObject({ axis: 'both', slop: 8, distance: 50, enabled: true });
    fireEvent.click(screen.getByTestId('lightbox-zoom-in'));
    expect(given().enabled).toBe(false);
    fireEvent.click(screen.getByTestId('lightbox-zoom-reset'));
    expect(given().enabled).toBe(true);
    update({ isOpen: false });
    expect(given().enabled).toBe(false);
  });

  it('is heard on the whole screen, and never on the filmstrip', async () => {
    await mount({ thumbnails: true });
    expect(css('content')).toMatchObject({
      flexGrow: '1', alignItems: 'center', justifyContent: 'center',
    });
    expect(styleOf('View', 'content')).toMatchObject({ overflow: 'hidden', touchAction: 'pinch-zoom' });
    expect(screen.getByTestId('lightbox-content')).not.toContainElement(screen.getByTestId('lightbox-thumbnails'));
  });
});

describe('the controls', () => {
  const all = () => ['close', 'prev', 'next', 'zoom-in', 'zoom-out', 'zoom-reset', 'autoplay'];
  const INSETS = { top: 40, right: 10, bottom: 30, left: 20 };
  const Notch = ({ children }: { children: React.ReactNode }) => (
    <SafeAreaInsetsContext.Provider value={INSETS}>{children}</SafeAreaInsetsContext.Provider>
  );

  it('are round, 40 across, reached a little outside, and darker while pressed', async () => {
    await mount({ autoplay: true });
    for (const suffix of all()) {
      expect(byId('Pressable', suffix)).toMatchObject({ role: 'button', hitSlop: 4 });
      expect(styleOf('Pressable', suffix)).toMatchObject({
        width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: CONTROL_GROUND,
      });
      expect(styleOf('Pressable', suffix, true).backgroundColor).toBe(WORDS_GROUND);
      expect(screen.getByTestId(`lightbox-${suffix}`).querySelector('svg')!.getAttribute('width')).toBe('24');
    }
    expect(screen.getByTestId('lightbox-next').innerHTML).toContain(GLYPH_INK);
    expect(screen.getByTestId('lightbox-prev').innerHTML).toContain(DISABLED_INK);
    expect(byId('Pressable', 'prev').disabled).toBe(true);
  });

  it('are named in the host\'s words, each with its own glyph', async () => {
    await mount({ autoplay: true });
    const copy = PT_BR_LIGHTBOX_COPY;
    expect(all().map((suffix) => byId('Pressable', suffix)['aria-label'])).toEqual([
      copy.close, copy.previous, copy.next, copy.zoomIn, copy.zoomOut, copy.resetZoom, copy.pause,
    ]);
    const glyphOf = (suffix: string) => screen.getByTestId(`lightbox-${suffix}`).querySelector('path')!.getAttribute('d');
    expect(all().map(glyphOf)).toEqual([
      drawn('Close'), drawn('ChevronLeft'), drawn('ChevronRight'), ZoomIn.paths[0], ZoomOut.paths[0], RestartAlt.paths[0], drawn('Pause'),
    ]);
    fireEvent.click(screen.getByTestId('lightbox-autoplay'));
    expect(glyphOf('autoplay')).toBe(drawn('PlayArrow'));
  });

  it.each([
    ['no insets', undefined, { top: 0, right: 0, bottom: 0, left: 0 }],
    ['the insets of a notch', Notch, INSETS],
  ])('keep 16 from every edge, with %s', async (_name, wrapper, { top, right, bottom, left }) => {
    await mount({ autoplay: true, thumbnails: true }, wrapper);
    expect(styleOf('Pressable', 'close')).toMatchObject({ position: 'absolute', top: 16 + top, right: 16 + right });
    expect(styleOf('View', 'zoom-controls')).toMatchObject({ position: 'absolute', top: 16 + top, left: 16 + left, gap: 8 });
    expect(css('prev', 1)).toMatchObject({ position: 'absolute', left: `${16 + left}px`, top: '0px', bottom: '0px', justifyContent: 'center' });
    expect(css('next', 1)).toMatchObject({ position: 'absolute', right: `${16 + right}px`, top: '0px', bottom: '0px', justifyContent: 'center' });
    expect(css('autoplay', 1)).toMatchObject({ position: 'absolute', top: `${16 + top}px`, left: '0px', right: '0px', alignItems: 'center' });
    expect(css('thumbnails', 1)).toMatchObject({ position: 'absolute', bottom: `${16 + bottom}px`, left: '0px', right: '0px', alignItems: 'center' });
    expect(css('counter', 1)).toMatchObject({ position: 'absolute', top: `${70 + top}px`, right: `${16 + right}px` });
    expect(css('caption', 1)).toMatchObject({ position: 'absolute', bottom: `${120 + bottom}px`, left: '0px', right: '0px', alignItems: 'center' });
  });

  it('let a touch beside them through to the photo', async () => {
    await mount({ autoplay: true, thumbnails: true });
    // react-native-web writes `box-none` as a class of its own on the view around.
    for (const suffix of ['prev', 'next', 'autoplay', 'thumbnails'])
      expect(css(suffix, 1).pointerEvents).toBe('none');
  });

  it.each([
    [390, 844, 'column'],
    [844, 390, 'row'],
  ])('put the zoom buttons, at %s by %s, in a %s', async (width, height, flexDirection) => {
    Object.assign(screenSize, { width, height });
    await mount();
    Object.assign(screenSize, { width: 390, height: 844 });
    expect(styleOf('View', 'zoom-controls').flexDirection).toBe(flexDirection);
  });
});

describe('the words and the filmstrip', () => {
  it('draws the caption centred and held in, on its own ground, over the edge or the filmstrip', async () => {
    const { update } = await mount();
    expect(css('caption')).toMatchObject({ maxWidth: '80%', paddingTop: '16px', paddingLeft: '16px', borderTopLeftRadius: '8px' });
    expect(css('caption').backgroundColor).toBe(asCss(WORDS_GROUND));
    expect(lookOf(screen.getByText('Legenda a'))).toMatchObject({ color: asCss(WORDS_INK), textAlign: 'center' });
    expect(css('caption', 1)).toMatchObject({ bottom: '16px', pointerEvents: 'none' });
    update({ thumbnails: true });
    expect(css('caption', 1).bottom).toBe('120px');
  });

  it('draws the counter small, on its own ground', async () => {
    await mount();
    expect(css('counter')).toMatchObject({ color: asCss(WORDS_INK), fontSize: '14px' });
    expect(css('counter', 1)).toMatchObject({ paddingTop: '4px', paddingLeft: '8px', borderTopLeftRadius: '8px', pointerEvents: 'none' });
    expect(css('counter', 1).backgroundColor).toBe(asCss(WORDS_GROUND));
  });

  it('draws a filmstrip that scrolls in one line, and says which photo is current', async () => {
    await mount({ thumbnails: true, items: [...items, video] });
    expect(byId('ScrollView', 'thumbnails')).toMatchObject({ horizontal: true, showsHorizontalScrollIndicator: false });
    expect(styleOf('ScrollView', 'thumbnails')).toEqual({ flexGrow: 0, maxWidth: '90%', borderRadius: 8, backgroundColor: CONTROL_GROUND });
    expect(StyleSheet.flatten(byId('ScrollView', 'thumbnails').contentContainerStyle as object)).toEqual({ gap: 8, padding: 8 });

    const frame = { width: 60, height: 40, borderWidth: 2, borderRadius: 4, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', backgroundColor: THUMBNAIL_TILE };
    const current = () => [0, 1].map((index) => [byId('Pressable', `thumbnail-${index}`).accessibilityState, styleOf('Pressable', `thumbnail-${index}`)]);
    const on = [{ selected: true }, { ...frame, borderColor: GLYPH_INK }];
    const off = [{ selected: false }, { ...frame, borderColor: 'transparent' }];
    expect(current()).toEqual([on, off]);
    fireEvent.click(screen.getByTestId('lightbox-thumbnail-1'));
    expect(current()).toEqual([off, on]);
    expect(byId('Pressable', 'thumbnail-0')).toMatchObject({ role: 'button', hitSlop: 4 });

    const picture = propsOf('Image', (props) => props.resizeMode === 'cover');
    expect(picture).toMatchObject({ source: { uri: items[2]!.src }, fadeDuration: 0, accessible: false, 'aria-label': items[2]!.alt });
    expect(StyleSheet.flatten(picture.style as object)).toEqual({ width: '100%', height: '100%' });
    const glyph = screen.getByTestId('lightbox-thumbnail-3').querySelector('svg')!;
    expect([glyph.getAttribute('width'), glyph.outerHTML.includes(GLYPH_INK)]).toEqual(['16', true]);
  });
});

it('fills the screen with the backdrop, and lets the host\'s style have the last word', async () => {
  const { update } = await mount();
  const ground = () => lookOf(screen.getByTestId('lightbox'));
  expect(ground()).toMatchObject({ flexGrow: '1', backgroundColor: asCss(BACKDROP) });
  update({ style: { backgroundColor: 'rgb(1, 2, 3)' } });
  expect(ground().backgroundColor).toBe('rgb(1, 2, 3)');
});
