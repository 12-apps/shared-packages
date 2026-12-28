import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Platform, type ScrollViewProps } from 'react-native';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { ToastCard, ToastFrame, ToastLane, ToastLayer, ToastSlot, ToastSlotContent } from './index.native';
import type { ToastSlotHandle } from './ToastLayer.types.native';

/** Recorded: react-native-web has no keyboard for `keyboardShouldPersistTaps` to act on. */
const scrollView = vi.hoisted(() => vi.fn());
vi.mock('react-native', async (load) => {
  const real = await load<typeof import('react-native')>();
  const ReactActual = await import('react');
  const ScrollView = (props: ScrollViewProps) => {
    scrollView(props);
    return ReactActual.createElement(real.ScrollView, props);
  };
  return { ...real, ScrollView };
});

const noop = (): void => undefined;
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);

/** `onLayout` under react-native-web is one shared observer and the element's offset box; jsdom lays nothing out. */
const layout: { notify?: ResizeObserverCallback } = {};
class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: Element, width: number, height: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: width });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
}

/** Lays card `at` out: 288 wide, a text 300 tall, and `sentence` px left for it. */
function layCard(at: number, sentence: number): HTMLElement {
  const words = screen.getAllByTestId('toast-words')[at] as HTMLElement;
  const [box, text] = [words.parentElement as HTMLElement, screen.getAllByTestId('toast-message')[at] as HTMLElement];
  const buttons = screen.getAllByTestId('toast-close')[at]?.parentElement as HTMLElement;
  layOut(box.parentElement as HTMLElement, 288, 200);
  layOut(buttons, 84, 40);
  layOut(text.parentElement as HTMLElement, 250, 300);
  layOut(box, 288, sentence);
  return words;
}

const framed = (at: number): React.JSX.Element => (
  <ToastFrame key={at} role="status" onPause={noop} onResume={noop}>
    <ToastCard title="Erro" message="Sem internet" severity="error" actions={[]} dismissible dismissLabel="Fechar" onAction={noop} onClose={noop} />
  </ToastFrame>
);
const toasts = (count: number): React.JSX.Element => <ToastLane>{Array.from({ length: count }, (_, at) => framed(at))}</ToastLane>;

/** `count` toasts declared by screens, in the slot. */
function Declared({ count }: { count: number }): React.JSX.Element {
  const [slot, setSlot] = React.useState<ToastSlotHandle | null>(null);
  return (
    <>
      <ToastSlot onReady={setSlot} />
      {slot && Array.from({ length: count }, (_, at) => <ToastSlotContent key={at} into={slot}>{framed(at)}</ToastSlotContent>)}
    </>
  );
}

describe('a card on a screen too short for it (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => vi.restoreAllMocks());

  it('has its words named, scrolled and reached by a keyboard only while they do not fit', async () => {
    render(toasts(1));
    const words = screen.getByTestId('toast-words');
    expect(styleOf(words).overflowY).toBe('hidden');
    expect(words).not.toHaveAttribute('tabindex');

    layCard(0, 120);
    await waitFor(() => expect(words).toHaveAttribute('tabindex', '0'));
    expect(screen.getByRole('group', { name: 'Erro. Sem internet' })).toBe(words);
    expect(styleOf(words).overflowY).toBe('auto');

    layCard(0, 308);
    await waitFor(() => expect(words).not.toHaveAttribute('tabindex'));
    expect(screen.queryByRole('group')).toBeNull();
    expect(styleOf(words).overflowY).toBe('hidden');
  });

  // 16 of the card and 48 of the sentence, taller than the buttons beside it.
  it('gives way down to its buttons beside others, and all the way alone', async () => {
    const { rerender } = render(toasts(2));
    const looks = () => screen.getAllByRole('status').map((frame) => [styleOf(frame).flexShrink, styleOf(frame).minHeight]);
    expect(looks().map(([shrink]) => shrink)).toEqual(['0', '0']);
    layCard(0, 120);
    layCard(1, 120);
    await waitFor(() => expect(looks()).toEqual([['1', '64px'], ['1', '64px']]));
    rerender(toasts(1));
    expect(looks()).toEqual([['1', '0px']]);
  });

  it('gives its frame back when it leaves it', async () => {
    const { rerender } = render(<ToastLane>{framed(0)}</ToastLane>);
    layCard(0, 120);
    const shrink = () => styleOf(screen.getByRole('status')).flexShrink;
    await waitFor(() => expect(shrink()).toBe('1'));
    rerender(<ToastLane><ToastFrame key={0} role="status" onPause={noop} onResume={noop}>{null}</ToastFrame></ToastLane>);
    expect(shrink()).toBe('0');
  });

  it('is named on a device too, where a scroller reads no aria prop, and never keeps a tap', async () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(toasts(1));
    layCard(0, 120);
    await waitFor(() =>
      expect(scrollView).toHaveBeenLastCalledWith(
        expect.objectContaining({ accessibilityLabel: 'Erro. Sem internet', keyboardShouldPersistTaps: 'always' }),
      ),
    );
  });

  it('keeps its floor beside another in the slot too', async () => {
    const { rerender } = render(<Declared count={2} />);
    layCard(0, 120);
    layCard(1, 120);
    const floors = () => screen.getAllByRole('status').map((frame) => styleOf(frame).minHeight);
    await waitFor(() => expect(floors()).toEqual(['64px', '64px']));
    rerender(<Declared count={1} />);
    await waitFor(() => expect(floors()).toEqual(['0px']));
  });

  it('is in a lane over the bar no taller than the screen, whose oldest toasts leave first', () => {
    render(<ToastLayer edge="bottom" testId="lane">{toasts(2)}</ToastLayer>);
    const lane = screen.getByTestId('lane');
    expect(styleOf(lane.parentElement as HTMLElement).maxHeight).toBe('100%');
    expect(styleOf(lane.firstElementChild as HTMLElement).justifyContent).toBe('flex-end');
    render(<ToastLayer testId="top">{toasts(2)}</ToastLayer>);
    expect(styleOf(screen.getByTestId('top').firstElementChild as HTMLElement).justifyContent).not.toBe('flex-end');
  });
});
