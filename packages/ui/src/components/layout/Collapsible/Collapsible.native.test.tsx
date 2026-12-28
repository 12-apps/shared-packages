import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { AccessibilityInfo, Animated, Pressable, Text } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Collapsible, CollapsibleContent } from './Collapsible.native';
import { createUiTheme } from '../../../tokens/theme';
import type { InlineLevel } from '../../../platform/inline-level';

const region = (): HTMLElement => screen.getByTestId('region');
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);

function Counter(): React.JSX.Element {
  const [count, setCount] = React.useState(0);
  return (
    <Pressable onPress={() => setCount((n) => n + 1)} testID="counter">
      <Text>{`contou ${count}`}</Text>
    </Pressable>
  );
}

const panel = (open: boolean, props: Partial<React.ComponentProps<typeof Collapsible>> = {}) => (
  <Collapsible open={open} testID="region" {...props}>
    <Counter />
  </Collapsible>
);

/** Lets the device's answer about motion land. */
const settle = async (): Promise<void> => {
  await act(async () => {});
};

const allowMotion = (): void => {
  vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
};

/** react-native-web finishes every animation at once under a test: hold them until told. */
const holdAnimations = (): (() => void) => {
  const start = vi.fn<(callback?: Animated.EndCallback) => void>();
  vi.spyOn(Animated, 'timing').mockReturnValue({ start, stop: () => undefined, reset: () => undefined });
  return () => act(() => start.mock.lastCall?.[0]?.({ finished: true }));
};

/** The window that slides over the content: the box's only child. */
const slider = (): HTMLElement => region().firstElementChild as HTMLElement;

/** Tells the view around the content how tall it now is, as the device's layout would. */
const layOut = (height: number): void => {
  const box = slider().firstElementChild as HTMLElement & { __reactLayoutHandler?: (event: object) => void };
  act(() => box.__reactLayoutHandler?.({ nativeEvent: { layout: { height } } }));
};

/** Where the held animation is: 0 closed, 1 open. */
const moveTo = (progress: number): void => {
  const value = vi.mocked(Animated.timing).mock.lastCall?.[0] as Animated.Value;
  act(() => value.setValue(progress));
};

afterEach(() => {
  vi.restoreAllMocks();
});

describe('Collapsible (native)', () => {
  it('shows its children in a region while open', () => {
    render(panel(true));

    expect(region().getAttribute('role')).toBe('region');
    expect(region().getAttribute('aria-expanded')).toBe('true');
    expect(region().hasAttribute('aria-hidden')).toBe(false);
    expect(screen.getByText('contou 0')).toBeTruthy();
  });

  it('follows `open` alone', () => {
    const { rerender } = render(panel(false));
    expect(screen.queryAllByText('contou 0')).toHaveLength(0);

    rerender(panel(true));
    expect(screen.getByText('contou 0')).toBeTruthy();
  });

  it('unmounts the children once closed, so they start over', () => {
    const { rerender } = render(panel(true));
    fireEvent.click(screen.getByTestId('counter'));

    rerender(panel(false));
    expect(screen.queryAllByTestId('counter')).toHaveLength(0);

    rerender(panel(true));
    expect(screen.getByText('contou 0')).toBeTruthy();
  });

  it('keeps the children and their state with `keepMounted`, hidden while closed', () => {
    const { rerender } = render(panel(true, { keepMounted: true }));
    fireEvent.click(screen.getByTestId('counter'));

    rerender(panel(false, { keepMounted: true }));
    expect(screen.getByText('contou 1')).toBeTruthy();
    expect(styleOf(region()).display).toBe('none');
    expect(region().getAttribute('aria-hidden')).toBe('true');
    expect(region().getAttribute('aria-expanded')).toBe('false');

    rerender(panel(true, { keepMounted: true }));
    expect(screen.getByText('contou 1')).toBeTruthy();
    expect(styleOf(region()).display).not.toBe('none');
    expect(region().hasAttribute('aria-hidden')).toBe(false);
  });

  it('has an element inside to point at while closed', () => {
    render(
      <Collapsible open={false} keepMounted id="bill-region">
        <Text nativeID="bill-rows">linhas</Text>
      </Collapsible>,
    );

    expect(document.getElementById('bill-rows')?.textContent).toBe('linhas');
    expect(document.getElementById('bill-region')?.getAttribute('role')).toBe('region');
  });

  it('is closed, dimmed and untouchable while disabled, and reports nothing', () => {
    const onToggle = vi.fn();
    render(panel(true, { disabled: true, keepMounted: true, onToggle }));

    expect(styleOf(region()).display).toBe('none');
    expect(styleOf(region()).opacity).toBe('0.6');
    expect(region().getAttribute('aria-expanded')).toBe('false');
    expect(onToggle).not.toHaveBeenCalled();
  });

  it('reports `open` on mount and on each change', () => {
    const onToggle = vi.fn();
    const { rerender } = render(panel(false, { onToggle }));
    rerender(panel(true, { onToggle }));

    expect(onToggle.mock.calls).toEqual([[false], [true]]);
  });

  it('caps at `maxHeight`: a fraction of the parent, or design px', () => {
    const { rerender } = render(panel(true, { maxHeight: 0.5 }));
    expect(styleOf(region()).maxHeight).toBe('50%');
    expect(styleOf(region()).overflowY).toBe('hidden');

    rerender(panel(true, { maxHeight: 200 }));
    expect(styleOf(region()).maxHeight).toBe('200px');
  });

  it('moves the height both ways, unreachable while it closes', async () => {
    allowMotion();
    const finish = holdAnimations();
    const { rerender } = render(panel(true, { duration: 40 }));
    await settle();

    rerender(panel(false, { duration: 40 }));
    expect(region().getAttribute('aria-hidden')).toBe('true');
    expect(styleOf(region()).pointerEvents).toBe('none');
    expect(styleOf(region()).display).not.toBe('none');
    expect(screen.getByTestId('counter')).toBeTruthy();
    finish();
    expect(screen.queryAllByTestId('counter')).toHaveLength(0);
    expect(styleOf(region()).display).toBe('none');

    rerender(panel(true, { duration: 40 }));
    expect(screen.getByTestId('counter')).toBeTruthy();
    expect(styleOf(slider()).overflowY).toBe('scroll');
    finish();
    expect(styleOf(slider()).overflowY).not.toBe('scroll');
  });

  // Inside a box that only hides, Yoga gives the content the box's height: a box at 0 measures 0,
  // and the slide never starts. A scroll container leaves it its own height.
  it('slides a window that does not squeeze its content, from the first report', async () => {
    allowMotion();
    holdAnimations();
    const { rerender } = render(panel(false, { duration: 40 }));
    await settle();

    rerender(panel(true, { duration: 40 }));
    expect(styleOf(slider()).overflowY).toBe('scroll');
    expect(styleOf(slider()).height).toBe('0px');
    expect(styleOf(region()).height).toBe('');

    // Halfway through, the first report: the slide is where the clock is.
    moveTo(0.5);
    layOut(54);
    expect(styleOf(slider()).height).toBe('27px');
    moveTo(1);
    expect(styleOf(slider()).height).toBe('54px');
  });

  it('closes from nothing when its content was emptied while open', async () => {
    allowMotion();
    holdAnimations();
    const { rerender } = render(panel(true, { duration: 40 }));
    await settle();
    layOut(200);
    layOut(0);

    rerender(panel(false, { duration: 40 }));
    expect(styleOf(slider()).height).toBe('0px');
  });

  /** Opens at 120px, closes, and leaves the box out of layout. Returns how to render it next. */
  const closedAfter120 = async (keepMounted: boolean) => {
    allowMotion();
    const finish = holdAnimations();
    const next = (open: boolean, children: React.ReactNode = <Counter />) => (
      <Collapsible open={open} testID="region" duration={40} keepMounted={keepMounted}>
        {children}
      </Collapsible>
    );
    const { rerender } = render(next(true));
    await settle();
    layOut(120);
    rerender(next(false));
    finish();
    return { rerender, next };
  };

  it.each([true, false])('opens to the height its content has now (keepMounted %s)', async (keepMounted) => {
    const { rerender, next } = await closedAfter120(keepMounted);
    layOut(0);

    rerender(next(true));
    layOut(80);
    moveTo(0.5);
    expect(styleOf(slider()).height).toBe('40px');
  });

  it.each([true, false])('stays at nothing when emptied while closed (keepMounted %s)', async (keepMounted) => {
    const { rerender, next } = await closedAfter120(keepMounted);
    layOut(0);

    // Empty content is 0 tall, as the hidden box was: the device reports nothing new.
    rerender(next(false, null));
    rerender(next(true, null));
    moveTo(0.5);
    expect(styleOf(slider()).height).toBe('0px');
  });

  it.each([true, false])('keeps its height where a hidden box reports nothing (keepMounted %s)', async (keepMounted) => {
    const { rerender, next } = await closedAfter120(keepMounted);

    rerender(next(true));
    moveTo(0.5);
    expect(styleOf(slider()).height).toBe('60px');
  });

  it.each([
    ['Collapsible', <Collapsible key="panel" open testID="box">Conta {3} fechada</Collapsible>],
    ['CollapsibleContent', <CollapsibleContent key="content" testID="box">Conta {3} fechada</CollapsibleContent>],
  ])('draws a bare string in %s as text', (_name, element) => {
    const errors = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(element);

    expect(screen.getByText('Conta 3 fechada')).not.toBe(screen.getByTestId('box'));
    expect(styleOf(screen.getByText('Conta 3 fechada')).color).not.toBe('');
    expect(errors).not.toHaveBeenCalled();
  });

  it('times the move by `duration`', async () => {
    allowMotion();
    const timing = vi.spyOn(Animated, 'timing');
    const { rerender } = render(panel(true, { duration: 120 }));
    await settle();

    rerender(panel(false, { duration: 120 }));
    expect(timing.mock.calls.at(-1)?.[1]).toMatchObject({ toValue: 0, duration: 120 });
  });

  it('changes at once for a person who asked for less motion', async () => {
    vi.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(true);
    holdAnimations();
    const { rerender } = render(panel(true));
    await settle();

    rerender(panel(false));
    expect(screen.queryAllByTestId('counter')).toHaveLength(0);
  });

  it('pads `CollapsibleContent` by two spacing units', () => {
    render(
      <CollapsibleContent testID="content">
        <Text>texto</Text>
      </CollapsibleContent>,
    );

    expect(styleOf(screen.getByTestId('content')).paddingTop).toBe(`${createUiTheme().spacing(2)}px`);
  });

  it('answers to `dataTestId`, as on the web', () => {
    render(
      <Collapsible open dataTestId="painel">
        <Text>texto</Text>
      </Collapsible>,
    );

    expect(screen.getByTestId('painel').getAttribute('role')).toBe('region');
  });

  it('breaks the line it is in', () => {
    expect((Collapsible as InlineLevel).inlineLevel).toBe(false);
    expect((CollapsibleContent as InlineLevel).inlineLevel).toBe(false);
  });
});

describe('Collapsible onToggle', () => {
  it('reports a change once, to the newest handler, however often the handler is replaced', () => {
    const calls: [number, boolean][] = [];
    const inline = (open: boolean, pass: number) =>
      panel(open, { onToggle: (value) => calls.push([pass, value]) });

    const view = render(inline(false, 1));
    view.rerender(inline(false, 2));
    view.rerender(inline(false, 3));
    expect(calls).toEqual([[1, false]]);

    view.rerender(inline(true, 4));
    expect(calls).toEqual([[1, false], [4, true]]);
  });
});
