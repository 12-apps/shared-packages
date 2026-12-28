import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { Box } from './Box.native';
import { Button } from '../../form/Button/Button.native';

/**
 * `scroll="end"` on native (FUT-7072). react-native-web reads `onLayout` and
 * `onContentSizeChange` from one ResizeObserver and the element's offset box,
 * and `scrollToEnd` calls the node's `scroll`; jsdom has none of the three.
 */
const layout: { notify?: ResizeObserverCallback } = {};

class LayoutObserver {
  constructor(notify: ResizeObserverCallback) {
    layout.notify = notify;
  }
  observe(): void {}
  unobserve(): void {}
  disconnect(): void {}
}

function layOut(element: HTMLElement, height: number): void {
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: 320 });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

/** The viewport with a `scroll` that records each jump, and the content inside it. */
function scroller() {
  const viewport = screen.getByTestId('body-viewport');
  const content = viewport.firstElementChild as HTMLElement;
  const scroll = vi.fn();
  const contentIs = (value: number) => Object.defineProperty(viewport, 'scrollHeight', { configurable: true, value });
  Object.defineProperty(viewport, 'scroll', { configurable: true, value: scroll });
  const grow = async (next: number) => {
    contentIs(next);
    scroll.mockClear();
    layOut(content, next);
    await waitFor(() => expect(scroll).toHaveBeenLastCalledWith({ top: next, left: 0, behavior: 'auto' }));
  };
  return { viewport, scroll, contentIs, grow };
}

/** The props the native `Box` handed its `ScrollView`. */
function scrollProps(element: React.ReactElement): ReactNative.ScrollViewProps | undefined {
  const RealScrollView = ReactNative.ScrollView;
  const seen: ReactNative.ScrollViewProps[] = [];
  const Recording = React.forwardRef<ReactNative.ScrollView, ReactNative.ScrollViewProps>((props, ref) => {
    seen.push(props);
    return <RealScrollView ref={ref} {...props} />;
  });
  vi.spyOn(ReactNative, 'ScrollView', 'get').mockReturnValue(Recording as unknown as typeof ReactNative.ScrollView);
  render(element);
  return seen.at(-1);
}

beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
afterAll(() => vi.unstubAllGlobals());
afterEach(() => vi.restoreAllMocks());

describe('Box scroll="end" (native)', () => {
  it('jumps to the end after its content grows and after it shrinks', async () => {
    render(<Box scroll="end" dataTestId="body" />);
    const { grow } = scroller();
    await grow(500);
    await grow(900);
    await grow(300);
  });

  it.each<[string, Partial<React.ComponentProps<typeof Box>>]>([
    ['columns', { columns: 2 }],
    ['container', { container: 'k' }],
    ['columns and an uncountable padding', { columns: 2, style: { paddingInline: 16 } }],
    ['container and an uncountable padding', { container: 'k', style: { paddingInline: 16 } }],
  ])('keeps the end of a measured box, at mount and as it grows: %s', async (_name, props) => {
    render(<Box scroll="end" dataTestId="body" {...props} />);
    const { viewport, scroll, contentIs, grow } = scroller();
    contentIs(700);
    layOut(viewport, 150);
    await waitFor(() => expect(scroll).toHaveBeenLastCalledWith({ top: 700, left: 0, behavior: 'auto' }));
    await grow(900);
  });

  it('jumps to the end when the box itself is laid out, as with a keyboard opening', async () => {
    render(<Box scroll="end" dataTestId="body" />);
    const { viewport, scroll, contentIs } = scroller();
    contentIs(700);
    layOut(viewport, 150);
    await waitFor(() => expect(scroll).toHaveBeenLastCalledWith({ top: 700, left: 0, behavior: 'auto' }));
  });

  // Android runs a view's commands before it mounts the layout of the same frame (FUT-8906).
  describe('waits a frame, by when the new layout is mounted', () => {
    /** Holds every frame asked for until `next` runs them. */
    function heldFrames() {
      const held: FrameRequestCallback[] = [];
      vi.spyOn(globalThis, 'requestAnimationFrame').mockImplementation((run) => held.push(run));
      const next = async () => {
        await act(async () => held.splice(0).forEach((run) => run(0)));
      };
      return { held, next };
    }

    /** react-native-web hands a layout over in a timer of its own, set before this one. */
    const delivered = () => act(() => new Promise<void>((done) => setTimeout(done, 0)));

    it.each(['layout', 'content size'] as const)('after a change of %s', async (change) => {
      const { next } = heldFrames();
      render(<Box scroll="end" dataTestId="body" />);
      await delivered();
      await next();
      const { viewport, scroll, contentIs } = scroller();
      contentIs(500);
      layOut(change === 'layout' ? viewport : (viewport.firstElementChild as HTMLElement), 500);
      await delivered();
      expect(scroll).not.toHaveBeenCalled();
      // The end is the one of the layout mounted by then, not the one of the event.
      contentIs(700);
      await next();
      expect(scroll.mock.calls).toEqual([[{ top: 700, left: 0, behavior: 'auto' }]]);
      await next();
      expect(scroll).toHaveBeenCalledTimes(1);
    });

    it('and never scrolls a box that is gone by then', async () => {
      const { held, next } = heldFrames();
      const { unmount } = render(<Box scroll="end" dataTestId="body" />);
      await delivered();
      await next();
      const { viewport, scroll, contentIs } = scroller();
      contentIs(700);
      layOut(viewport, 150);
      await delivered();
      expect(held).toHaveLength(1);
      unmount();
      await next();
      expect(scroll).not.toHaveBeenCalled();
    });
  });

  it('lets a tap reach a control while the keyboard is open, only with the option', () => {
    expect(scrollProps(<Box scroll="end" />)?.keyboardShouldPersistTaps).toBe('handled');
    vi.restoreAllMocks();
    const plain = scrollProps(<Box scroll />);
    expect(plain).toBeDefined();
    expect(plain?.keyboardShouldPersistTaps).toBeUndefined();
    expect(plain?.onContentSizeChange).toBeUndefined();
  });

  it('never moves a plain scroller as it is laid out', async () => {
    render(<Box scroll dataTestId="body" />);
    const { viewport, scroll, contentIs } = scroller();
    contentIs(700);
    layOut(viewport, 150);
    await act(() => new Promise((done) => setTimeout(done, 20)));
    expect(scroll).not.toHaveBeenCalled();
  });

  it('fires one press for one tap on a button inside it', () => {
    const press = vi.fn();
    render(
      <Box scroll="end" dataTestId="body">
        <Button onPress={press}>Entrar</Button>
      </Box>,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Entrar' }));
    expect(press).toHaveBeenCalledTimes(1);
  });
});
