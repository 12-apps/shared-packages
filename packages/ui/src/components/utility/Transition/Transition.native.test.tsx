import { act, cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Dimensions, Easing, Text } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { GROW_SCALE_X, GROW_SCALE_Y, TRANSITION_DURATIONS } from './Transition.metrics';
import { Transition } from './Transition.native';
import type { TransitionProps } from './Transition.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';

const moveLess = (asked: boolean): void => void vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(asked);

type Run = [value: Animated.Value, config: Animated.TimingAnimationConfig];
const runs = (): Run[] => vi.mocked(Animated.timing).mock.calls as unknown as Run[];
const lastRun = (): Run => runs().at(-1) as Run;

function Shown(props: Partial<TransitionProps>): React.JSX.Element {
  return (
    <UiProvider theme={{ mode: 'light' }}>
      <Transition {...props}>
        <Text>Pedido pronto</Text>
      </Transition>
    </UiProvider>
  );
}

/** Draws it, lets the device answer about motion, and hands back a way to change props. */
async function draw(props: Partial<TransitionProps>) {
  const view = render(<Shown {...props} />);
  await act(async () => {});
  return {
    set: async (next: Partial<TransitionProps>) => {
      view.rerender(<Shown {...props} {...next} />);
      await act(async () => {});
    },
  };
}

const wrapper = (): HTMLElement => screen.getByTestId('transition-wrapper');

/** Runs that never end on their own, as a real one mid-way: each hands back the stop it was given. */
function holdRuns(): Array<ReturnType<typeof vi.fn>> {
  const stops: Array<ReturnType<typeof vi.fn>> = [];
  vi.mocked(Animated.timing).mockImplementation(() => {
    const stop = vi.fn();
    stops.push(stop);
    return { start: vi.fn(), stop, reset: vi.fn() } as unknown as Animated.CompositeAnimation;
  });
  return stops;
}

/** react-native-web measures with a `ResizeObserver`, which jsdom has not: this one is told by hand. */
const layout: { notify?: ResizeObserverCallback } = {};
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

/** Tells it the element is this tall; react-native-web measures on the next tick. */
async function layOut(element: HTMLElement, height: number): Promise<void> {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: 320 });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  await act(async () => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
    await new Promise((resolve) => setTimeout(resolve, 0));
  });
}

describe('Transition (native)', () => {
  beforeEach(() => {
    moveLess(false);
    vi.spyOn(Animated, 'timing');
  });

  afterEach(() => {
    cleanup();
    vi.restoreAllMocks();
  });

  it('draws the content in the three views the web draws while in', async () => {
    await draw({ in: true });
    expect(screen.getByText('Pedido pronto')).toBeTruthy();
    expect(screen.getByTestId('transition-element').contains(screen.getByTestId('transition-content'))).toBe(true);
  });

  it('draws nothing while out, and nothing after leaving', async () => {
    const { set } = await draw({ in: false });
    expect(screen.queryAllByText('Pedido pronto')).toHaveLength(0);
    await set({ in: true });
    expect(screen.getByText('Pedido pronto')).toBeTruthy();
    await set({ in: false });
    expect(screen.queryAllByText('Pedido pronto')).toHaveLength(0);
  });

  it('keeps the content, hidden from touch and the screen reader, when unmountOnExit is false', async () => {
    const { set } = await draw({ in: true, unmountOnExit: false });
    await set({ in: false });
    expect(wrapper().getAttribute('aria-hidden')).toBe('true');
    expect(wrapper().style.opacity).toBe('0');
  });

  it('waits for the first entrance with mountOnEnter', async () => {
    const { set } = await draw({ in: false, unmountOnExit: false, mountOnEnter: true });
    expect(screen.queryAllByText('Pedido pronto')).toHaveLength(0);
    await set({ in: true });
    await set({ in: false });
    expect(screen.getByText('Pedido pronto')).toBeTruthy();
  });

  it.each([
    ['fade', TRANSITION_DURATIONS.shorter],
    ['slide', TRANSITION_DURATIONS.enteringScreen],
    ['grow', TRANSITION_DURATIONS.shorter],
    ['scale', TRANSITION_DURATIONS.shorter],
    ['zoom', TRANSITION_DURATIONS.shorter],
    ['collapse', TRANSITION_DURATIONS.standard],
  ] as const)('runs %s over MUI default of %i ms', async (variant, ms) => {
    const { set } = await draw({ in: false, variant });
    await set({ in: true });
    expect(lastRun()[1]).toMatchObject({ toValue: 1, duration: ms, delay: 0 });
  });

  it('takes a duration and an easing for each way, and the delay for both', async () => {
    const { set } = await draw({
      in: false,
      duration: { enter: 400, exit: 100 },
      easing: { enter: 'linear', exit: 'cubic-bezier(0.4, 0, 1, 1)' },
      delay: 50,
    });
    await set({ in: true });
    const [, enter] = lastRun();
    expect([enter.duration, enter.delay, enter.easing?.(0.3)]).toEqual([400, 50, 0.3]);
    await set({ in: false });
    const [, exit] = lastRun();
    expect([exit.toValue, exit.duration, exit.delay]).toEqual([0, 100, 50]);
    expect(exit.easing?.(0.5)).toBeLessThan(0.5);
  });

  it('runs an unreadable easing as easeInOut rather than throwing', async () => {
    const { set } = await draw({ in: false, easing: 'steps(4)' });
    await set({ in: true });
    expect(lastRun()[1].easing?.(0.5)).toBe(Easing.bezier(0.4, 0, 0.2, 1)(0.5));
  });

  it('fades, grows and zooms on the progress mid-way', async () => {
    const { set } = await draw({ in: true, variant: 'grow', unmountOnExit: false });
    await set({ in: false });
    act(() => lastRun()[0].setValue(0));
    expect(wrapper().style.opacity).toBe('0');
    expect(wrapper().style.transform).toBe(`scaleX(${GROW_SCALE_X}) scaleY(${GROW_SCALE_Y})`);
    await set({ variant: 'zoom', in: false, unmountOnExit: false });
    expect(wrapper().style.transform).toBe('scale(0)');
  });

  it.each([
    ['up', 'translateY(844px)'],
    ['down', 'translateY(-844px)'],
    ['left', 'translateX(390px)'],
    ['right', 'translateX(-390px)'],
  ] as const)('slides %s in from off screen', async (direction, start) => {
    vi.spyOn(Dimensions, 'get').mockReturnValue({ width: 390, height: 844, scale: 1, fontScale: 1 });
    const { set } = await draw({ in: true, variant: 'slide', direction, unmountOnExit: false });
    await set({ in: false });
    expect(wrapper().style.transform).toBe(start);
  });

  it('calls onEnter, onEntered, onExit and onExited in order', async () => {
    const said: string[] = [];
    const on = (moment: string) => () => said.push(moment);
    const { set } = await draw({ in: false, onEnter: on('enter'), onEntered: on('entered'), onExit: on('exit'), onExited: on('exited') });
    await set({ in: true });
    await set({ in: false });
    expect(said).toEqual(['enter', 'entered', 'exit', 'exited']);
  });

  it('changes at once, with no animation, for a person who asked for less motion', async () => {
    moveLess(true);
    const said: string[] = [];
    const { set } = await draw({ in: false, onEntered: () => said.push('entered'), onExited: () => said.push('exited') });
    await set({ in: true });
    expect(screen.getByText('Pedido pronto')).toBeTruthy();
    await set({ in: false });
    expect(screen.queryAllByText('Pedido pronto')).toHaveLength(0);
    expect([runs().length, said]).toEqual([0, ['entered', 'exited']]);
  });

  it('stops a run still under way when it leaves the screen', async () => {
    const stops = holdRuns();
    const { set } = await draw({ in: false });
    await set({ in: true });
    expect(stops).toHaveLength(1);
    cleanup();
    expect(stops[0]).toHaveBeenCalled();
  });

  it('collapses from the height it measured, on the progress', async () => {
    vi.stubGlobal('ResizeObserver', LayoutObserver);
    try {
      holdRuns();
      const { set } = await draw({ in: true, variant: 'collapse', unmountOnExit: false });
      await set({ in: false });
      await layOut(screen.getByTestId('transition-element'), 120);
      expect(wrapper().style.height).toBe('120px');
      act(() => lastRun()[0].setValue(0.25));
      expect(wrapper().style.height).toBe('30px');
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('takes a test id under any of its three names', async () => {
    await draw({ in: true, dataTestId: 'aviso' });
    expect(screen.getByTestId('aviso')).toBeTruthy();
  });
});
