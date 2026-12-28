/**
 * The zoom step while it still shows. In the other files a step is over as it
 * starts: react-native-web leaves its animations out when `NODE_ENV` is `test`.
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { AccessibilityInfo } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { boxMeasures, forgetProps, photoProps } from './__tests__/native.fixture';
import { Lightbox, type LightboxItem } from './index.native';
import { ZOOM_MS } from './Lightbox.metrics';
import { drag, touch } from '../../../platform/__tests__/touch.fixture';
import { PT_BR_LIGHTBOX_COPY as copy } from '../../../pt-BR';

vi.hoisted(() => vi.stubEnv('NODE_ENV', 'development'));
vi.mock('react-native', async (importOriginal) =>
  (await import('./__tests__/native.fixture')).recording(await importOriginal<typeof import('react-native')>()),
);

const photo = (id: string): LightboxItem => ({ src: `https://x.test/${id}.jpg` });

/** The viewer on photo `a` of `a` and `b`, measured. The returned function gives it other photos. */
const mount = async (): Promise<(...ids: string[]) => void> => {
  const viewer = (ids: string[]) => <Lightbox copy={copy} isOpen onClose={vi.fn()} items={ids.map(photo)} />;
  const { rerender } = render(viewer(['a', 'b']));
  // The reduced-motion answer arrives a tick after mount.
  await act(async () => {});
  boxMeasures(300, 600);
  return (...ids) => {
    rerender(viewer(ids));
    boxMeasures(300, 600);
  };
};

const part = (suffix: string) => screen.getByTestId(`lightbox-${suffix}`);
const press = (suffix: string) => fireEvent.click(part(suffix));
const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const settle = () => advance(ZOOM_MS * 2);
const shown = () => (photoProps().source as { uri: string }).uri.slice(-5, -4);
/** `translateX(10px) translateY(0px) scale(1.2)` */
const placed = () => {
  const [x, , scale] = part('image').style.transform.match(/-?[\d.]+/g)!.map(Number);
  return { x, scale };
};
const partWay = () => {
  advance(ZOOM_MS / 3);
  expect(placed().scale).toBeGreaterThan(1);
  expect(placed().scale).toBeLessThan(1.2);
};
const pan = (dx: number) => drag(part('image'), [200, 200], [200 + dx, 200]);

beforeEach(() => {
  forgetProps();
  vi.useFakeTimers();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('Lightbox on React Native: while a zoom step still shows', () => {
  it('starts at 1x, and pages, when a new address replaces a photo that failed zoomed in', async () => {
    const give = await mount();
    press('zoom-in');
    settle();
    act(() => photoProps().onError?.());
    give('z', 'b');
    settle();
    expect([shown(), placed().scale]).toEqual(['z', 1]);
    // The swipe is the photo's to pan while the viewer takes it for zoomed in.
    pan(-150);
    expect(shown()).toBe('b');
  });

  it('keeps the zoom, and pans, when a new address replaces a photo still coming', async () => {
    const give = await mount();
    press('zoom-in');
    partWay();
    give('z', 'b');
    settle();
    expect([shown(), placed().scale]).toEqual(['z', 1.2]);
    pan(-150);
    expect([shown(), placed().x]).toEqual(['z', -30]);
  });

  it('ends a double tap at the full step when the photo is dragged at once', async () => {
    await mount();
    for (const at of [1000, 1150]) {
      touch(part('image'), 'touchstart', [100, 100], at);
      touch(part('image'), 'touchend', [100, 100], at + 50);
    }
    partWay();
    pan(-20);
    settle();
    expect(placed()).toEqual({ x: -20, scale: 1.2 });
  });

  it('ends at the full step when the photo is measured again on the way', async () => {
    await mount();
    press('zoom-in');
    partWay();
    boxMeasures(600, 300);
    settle();
    expect(placed().scale).toBe(1.2);
  });

  it('starts the next photo at 1x when the page turns on the way', async () => {
    await mount();
    press('zoom-in');
    partWay();
    press('next');
    boxMeasures(300, 600);
    settle();
    expect([shown(), placed().scale]).toEqual(['b', 1]);
  });
});
