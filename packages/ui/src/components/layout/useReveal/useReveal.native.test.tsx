import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Keyboard, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useReveal, type UseReveal } from './useReveal.native';
import { FieldScrollView } from '../../../platform/scroll-scope.native';

/**
 * jsdom lays nothing out, so each test stands the boxes in the window itself:
 * a scroller 300 tall, over content 1000 tall, with the block 600 down it.
 */
const place = (node: Element, top: () => number, height: () => number): void => {
  Object.assign(node, { getBoundingClientRect: () => new DOMRect(0, top(), 320, height()) });
};

const seen: { acts: UseReveal | null; block: View | null } = { acts: null, block: null };

function Block(): React.JSX.Element {
  const ref = React.useRef<View>(null);
  const acts = useReveal();
  React.useEffect(() => {
    seen.acts = acts;
    seen.block = ref.current;
  });
  return <View ref={ref} testID="block" />;
}

/** Lets the frame waited for, the measures and any `ms` of following run. */
const settle = async (ms = 40): Promise<void> => {
  await act(async () => void (await vi.advanceTimersByTimeAsync(ms)));
};

interface Stood {
  sent: { y: number; animated: boolean }[];
  at: number;
  height: number;
}

function stand(scroller: HTMLElement, { height = 100, at = 0 } = {}): Stood {
  const page: Stood = { sent: [], at, height };
  place(scroller, () => 0, () => 300);
  place(scroller.firstElementChild as Element, () => -page.at, () => 1000);
  place(screen.getByTestId('block'), () => 600 - page.at, () => page.height);
  Object.assign(scroller, {
    scrollTo: (to: { y: number; animated: boolean }) => {
      page.sent.push(to);
      page.at = to.y;
    },
  });
  return page;
}

async function draw(from?: { height?: number; at?: number }): Promise<Stood> {
  render(<FieldScrollView testID="scroller"><Block /></FieldScrollView>);
  await settle();
  return stand(screen.getByTestId('scroller'), from);
}

const reveal = (...args: Parameters<UseReveal['revealBlock']>): void => seen.acts?.revealBlock(...args);
const follow = (...args: Parameters<UseReveal['followBlock']>): (() => void) => (seen.acts as UseReveal).followBlock(...args);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
});
afterEach(() => {
  Object.assign(Keyboard, { metrics: undefined });
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('revealBlock (native)', () => {
  it('scrolls until the end of the block is 12 above the end of the scroller, smoothly', async () => {
    const stood = await draw();
    reveal(seen.block);
    await settle();
    expect(stood.sent).toEqual([{ y: 412, animated: true }]);
  });

  it('leaves a block that is whole in view where it is', async () => {
    const stood = await draw({ at: 450 });
    reveal(seen.block);
    await settle();
    expect(stood.sent).toEqual([]);
  });

  it('shows the top of a block taller than the room', async () => {
    const stood = await draw({ height: 350 });
    reveal(seen.block, { topInset: 20 });
    await settle();
    expect(stood.sent.map(({ y }) => y)).toEqual([568]);
  });

  it('keeps clear of a pinned bar, read at the time, and of a keyboard', async () => {
    const stood = await draw();
    reveal(seen.block, { bottomInset: () => 50, gap: 0 });
    await settle();
    expect(stood.at).toBe(450);
    Object.assign(Keyboard, { metrics: () => ({ screenY: 200 }) });
    reveal(seen.block, { gap: 0 });
    await settle();
    expect(stood.at).toBe(500);
  });

  it('goes no further than the content does', async () => {
    const stood = await draw();
    place(screen.getByTestId('block'), () => 950 - stood.at, () => 50);
    reveal(seen.block);
    await settle();
    expect(stood.at).toBe(700);
  });

  it('moves at once for a reader who asked for less motion', async () => {
    vi.mocked(AccessibilityInfo.isReduceMotionEnabled).mockResolvedValue(true);
    const stood = await draw();
    reveal(seen.block);
    await settle();
    expect(stood.sent).toEqual([{ y: 412, animated: false }]);
  });

  it('moves the scroller around one whose content all shows', async () => {
    render(<FieldScrollView testID="outer"><FieldScrollView testID="inner"><Block /></FieldScrollView></FieldScrollView>);
    await settle();
    const stood = stand(screen.getByTestId('outer'));
    const inner = screen.getByTestId('inner');
    for (const node of [inner, inner.firstElementChild as Element]) place(node, () => -stood.at, () => 1000);
    reveal(seen.block);
    await settle();
    expect(stood.at).toBe(412);
  });

  it('does nothing with no block, or outside every scroller', async () => {
    render(<Block />);
    await settle();
    expect(() => {
      reveal(null);
      reveal(seen.block);
      follow(null)();
    }).not.toThrow();
    await settle();
  });
});

describe('followBlock (native)', () => {
  it('reveals now, and again as the block grows, and no more once it has settled', async () => {
    const stood = await draw();
    follow(seen.block, { settleMs: 500 });
    await settle();
    expect(stood.at).toBe(412);
    stood.height = 200;
    await settle(200);
    expect(stood.at).toBe(512);
    await settle(500);
    stood.height = 250;
    await settle(500);
    expect(stood.at).toBe(512);
  });

  it('leaves a reader who scrolls away while nothing changes', async () => {
    const stood = await draw();
    follow(seen.block);
    await settle();
    stood.at = 0;
    await settle(500);
    expect(stood.sent).toHaveLength(1);
  });

  it('reveals again when a watched bar changes height', async () => {
    const stood = await draw();
    const bar = { height: 40, measureInWindow: (say: (...box: number[]) => void) => say(0, 0, 320, bar.height) };
    follow(seen.block, { watch: [bar, null], bottomInset: () => bar.height, gap: 0 });
    await settle();
    expect(stood.at).toBe(440);
    bar.height = 90;
    await settle(200);
    expect(stood.at).toBe(490);
  });

  it('stops when told to, a reveal under way included', async () => {
    const stood = await draw();
    follow(seen.block)();
    await settle(300);
    expect(stood.sent).toEqual([]);
  });
});
