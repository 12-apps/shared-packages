import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Platform, ScrollView, StyleSheet, View, type AccessibilityActionEvent, type ViewProps } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { Resizable, RESIZABLE_LABELS, type ResizableProps, type ResizeHandle } from './index.native';
import { touch } from '../../../platform/__tests__/touch.fixture';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** What each `View` was last given: react-native-web drops the accessibility actions. */
const views = vi.hoisted(() => new Map<string, Record<string, unknown>>());

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Spied = forwardRef<View, ViewProps>(function View(props, ref) {
    if (props.testID) views.set(props.testID, props as Record<string, unknown>);
    return createElement(native.View, { ...props, ref });
  });
  return { ...native, View: Spied };
});

beforeEach(() => views.clear());

const ALL: ResizeHandle[] = ['top', 'right', 'bottom', 'left', 'topRight', 'bottomRight', 'bottomLeft', 'topLeft'];

const box = () => screen.getByTestId('box');
const handle = (name: ResizeHandle) => screen.getByTestId(`box-handle-${name}`);
const mark = (name: ResizeHandle) => screen.getByTestId(`box-handle-${name}-mark`);
const sizeOf = () => [getComputedStyle(box()).width, getComputedStyle(box()).height];

/** The style a handle was given, before react-native-web reads it. */
const givenStyle = (name: ResizeHandle) =>
  StyleSheet.flatten((views.get(`box-handle-${name}`) as ViewProps).style) as Record<string, unknown>;

/** `Platform.OS` for one render: the package's tests run on react-native-web. */
function onAndroid(run: () => void): void {
  const before = Platform.OS;
  Platform.OS = 'android';
  try {
    run();
  } finally {
    Platform.OS = before;
  }
}

const resizable = (props: Partial<ResizableProps> = {}) => (
  <Resizable testID="box" width={200} height={100} {...props}>
    conteúdo
  </Resizable>
);

/** One finger on a handle, moved by `x` and `y` and lifted. */
function pull(name: ResizeHandle, x: number, y: number): void {
  const node = handle(name);
  touch(node, 'touchstart', [500, 500], 1000);
  touch(node, 'touchmove', [500 + x, 500 + y], 1100);
  touch(node, 'touchend', [500 + x, 500 + y], 1200);
}

function act11y(name: ResizeHandle, actionName: string): void {
  const { onAccessibilityAction } = views.get(`box-handle-${name}`) as ViewProps;
  act(() => onAccessibilityAction?.({ nativeEvent: { actionName } } as AccessibilityActionEvent));
}

describe('Resizable (native) drag', () => {
  it.each<[ResizeHandle, string, string]>([
    ['right', '230px', '100px'],
    ['left', '170px', '100px'],
    ['bottom', '200px', '120px'],
    ['top', '200px', '80px'],
    ['bottomRight', '230px', '120px'],
    ['topRight', '230px', '80px'],
    ['bottomLeft', '170px', '120px'],
    ['topLeft', '170px', '80px'],
  ])('%s moves its own edges and reports the size', (name, width, height) => {
    const onResize = vi.fn();
    render(resizable({ handles: ALL, onResize }));
    pull(name, 30, 20);
    expect(sizeOf()).toEqual([width, height]);
    expect(onResize).toHaveBeenLastCalledWith(Number.parseInt(width, 10), Number.parseInt(height, 10));
  });

  it('starts at 200 by 200 and stops at 50 and at 1000', () => {
    render(<Resizable testID="box">conteúdo</Resizable>);
    expect(sizeOf()).toEqual(['200px', '200px']);
    pull('bottomRight', 5000, 5000);
    expect(sizeOf()).toEqual(['1000px', '1000px']);
    pull('bottomRight', -5000, -5000);
    expect(sizeOf()).toEqual(['50px', '50px']);
  });

  it('stops at the given limits, and comes back only once the finger is back over the edge', () => {
    render(resizable({ minWidth: 150, maxWidth: 250, minHeight: 90, maxHeight: 130 }));
    const node = handle('bottomRight');
    touch(node, 'touchstart', [0, 0], 1000);
    touch(node, 'touchmove', [300, 300], 1100);
    expect(sizeOf()).toEqual(['250px', '130px']);
    touch(node, 'touchmove', [80, 40], 1200);
    expect(sizeOf()).toEqual(['250px', '130px']);
    touch(node, 'touchmove', [40, 20], 1300);
    expect(sizeOf()).toEqual(['240px', '120px']);
    touch(node, 'touchmove', [-300, -300], 1400);
    expect(sizeOf()).toEqual(['150px', '90px']);
    touch(node, 'touchend', [-300, -300], 1500);
  });

  it('starts a second drag from where the first one ended', () => {
    render(resizable());
    pull('right', 30, 0);
    pull('right', 30, 0);
    expect(sizeOf()).toEqual(['260px', '100px']);
  });

  it('keeps the size and lets go when the system cancels the touch', () => {
    render(resizable());
    const node = handle('right');
    touch(node, 'touchstart', [500, 500], 1000);
    touch(node, 'touchmove', [540, 500], 1100);
    expect(mark('right')).toHaveStyle({ opacity: '0.5' });
    touch(node, 'touchcancel', [540, 500], 1200);
    expect(mark('right')).toHaveStyle({ opacity: '0.3' });
    expect(sizeOf()).toEqual(['240px', '100px']);
    pull('right', 10, 0);
    expect(sizeOf()).toEqual(['250px', '100px']);
  });

  it('holds the drag against a parent that asks for it, as a scroller does', () => {
    const taken = vi.fn();
    render(
      <ScrollView>
        <View onMoveShouldSetResponder={() => true} onResponderGrant={taken}>
          {resizable()}
        </View>
      </ScrollView>,
    );
    pull('bottom', 0, 60);
    expect(taken).not.toHaveBeenCalled();
    expect(sizeOf()).toEqual(['200px', '160px']);
    touch(screen.getByText('conteúdo'), 'touchstart', [10, 10], 2000);
    touch(screen.getByText('conteúdo'), 'touchmove', [10, 60], 2100);
    expect(taken).toHaveBeenCalledTimes(1);
  });

  it('uses the limits and the callback of the last render, in the middle of a drag too', () => {
    const [before, after] = [vi.fn(), vi.fn()];
    const { rerender } = render(resizable({ onResize: before }));
    const node = handle('right');
    touch(node, 'touchstart', [0, 0], 1000);
    touch(node, 'touchmove', [20, 0], 1100);
    rerender(resizable({ onResize: after, maxWidth: 230 }));
    touch(node, 'touchmove', [90, 0], 1200);
    touch(node, 'touchend', [90, 0], 1300);
    expect(before).toHaveBeenCalledExactlyOnceWith(220, 100);
    expect(after).toHaveBeenCalledExactlyOnceWith(230, 100);
  });

  it('follows a new size from the caller, and keeps the dragged one through any other render', () => {
    const { rerender } = render(resizable());
    pull('right', 30, 0);
    rerender(resizable({ maxWidth: 900 }));
    expect(sizeOf()).toEqual(['230px', '100px']);
    rerender(resizable({ width: 300 }));
    expect(sizeOf()).toEqual(['300px', '100px']);
    rerender(resizable({ width: 300, height: 140 }));
    expect(sizeOf()).toEqual(['300px', '140px']);
    rerender(resizable({ width: 300 }));
    pull('right', 10, 0);
    expect(sizeOf()).toEqual(['310px', '100px']);
  });
});

describe('Resizable (native) handles', () => {
  it.each<[ResizableProps['variant'], ResizeHandle[]]>([
    ['horizontal', ['right']],
    ['vertical', ['bottom']],
    ['both', ['right', 'bottom', 'bottomRight']],
    [undefined, ['right', 'bottom', 'bottomRight']],
  ])('variant %s has %j', (variant, names) => {
    render(resizable({ variant }));
    expect(ALL.filter((name) => screen.queryByTestId(`box-handle-${name}`))).toEqual(ALL.filter((name) => names.includes(name)));
  });

  it('gives each a 44dp area outside the box, and the room for it', () => {
    const { container } = render(resizable({ handles: ['right', 'bottomRight', 'topLeft'] }));
    expect(handle('right')).toHaveStyle({ position: 'absolute', width: '44px', right: '-44px', top: '0px', bottom: '0px' });
    expect(handle('bottomRight')).toHaveStyle({ width: '44px', height: '44px', right: '-44px', bottom: '-44px' });
    expect(handle('topLeft')).toHaveStyle({ width: '44px', height: '44px', left: '-44px', top: '-44px' });
    expect(container.firstElementChild).toHaveStyle({ paddingTop: '44px', paddingRight: '44px', paddingBottom: '44px', paddingLeft: '44px' });
  });

  it('lays each along its whole edge of the box, with the mark a finger-width off it', () => {
    render(resizable({ handles: ['right', 'bottom', 'topLeft'] }));
    expect(box().parentElement).toHaveStyle({ width: '200px', height: '100px' });
    expect(handle('bottom')).toHaveStyle({ height: '44px', bottom: '-44px', left: '0px', right: '0px' });
    expect(mark('right')).toHaveStyle({ left: '8px', top: '0px', bottom: '0px' });
    expect(mark('bottom')).toHaveStyle({ top: '8px', left: '0px', right: '0px' });
    expect(mark('topLeft')).toHaveStyle({ right: '6px', bottom: '6px', borderTopLeftRadius: '4px' });
  });

  it.each<[ResizeHandle, string]>([
    ['top', 'ns-resize'],
    ['right', 'ew-resize'],
    ['bottom', 'ns-resize'],
    ['left', 'ew-resize'],
    ['topRight', 'nesw-resize'],
    ['bottomRight', 'nwse-resize'],
    ['bottomLeft', 'nesw-resize'],
    ['topLeft', 'nwse-resize'],
  ])('%s shows a browser which way it drags, and keeps the page still under it', (name, cursor) => {
    render(resizable({ handles: [name] }));
    expect(givenStyle(name)).toMatchObject({ cursor, touchAction: 'none', userSelect: 'none' });
  });

  it('asks a device for none of that', () => {
    onAndroid(() => {
      render(resizable());
    });
    expect(givenStyle('right')).not.toHaveProperty('cursor');
    expect(givenStyle('right')).not.toHaveProperty('touchAction');
  });

  it('keeps no room on a side with no handle, and shows none when disabled', async () => {
    const { container, rerender } = render(resizable({ variant: 'horizontal' }));
    expect(container.firstElementChild).toHaveStyle({ paddingRight: '44px', paddingBottom: '0px', paddingLeft: '0px', paddingTop: '0px' });
    expect(screen.getByTestId('box-handle-right')).toBeInTheDocument();
    rerender(resizable({ variant: 'horizontal', disabled: true }));
    await waitFor(() => expect(screen.queryByTestId('box-handle-right')).toBeNull());
    expect(container.firstElementChild).toHaveStyle({ paddingRight: '0px' });
    expect(sizeOf()).toEqual(['200px', '100px']);
  });

  it('draws the web mark in the brand colour, stronger only on the handle being dragged', () => {
    const theme = createUiTheme({ mode: 'dark' });
    render(<UiProvider theme={theme}>{resizable()}</UiProvider>);
    expect(mark('right')).toHaveStyle({ width: '4px', opacity: '0.3', backgroundColor: theme.palette.primary.main });
    expect(mark('bottom')).toHaveStyle({ height: '4px', opacity: '0.3' });
    expect(mark('bottomRight')).toHaveStyle({ width: '8px', height: '8px', opacity: '0.3' });
    touch(handle('right'), 'touchstart', [0, 0], 1000);
    expect(mark('right')).toHaveStyle({ opacity: '0.5' });
    expect(mark('bottom')).toHaveStyle({ opacity: '0.3' });
    touch(handle('right'), 'touchend', [0, 0], 1100);
    expect(mark('right')).toHaveStyle({ opacity: '0.3' });
  });

  it('resizes two boxes side by side each by its own handle', () => {
    render(
      <View style={{ flexDirection: 'row' }}>
        {resizable({ variant: 'horizontal' })}
        <Resizable testID="next" variant="horizontal" width={80} height={100}>outro</Resizable>
      </View>,
    );
    pull('right', 30, 0);
    expect(sizeOf()).toEqual(['230px', '100px']);
    expect(screen.getByTestId('next')).toHaveStyle({ width: '80px' });
  });
});

describe('Resizable (native) for a screen reader', () => {
  it('names each handle and reads the size it moves', () => {
    render(resizable({ minWidth: 60, maxWidth: 400 }));
    const right = screen.getByRole('slider', { name: 'Resize from the right edge' });
    expect(right).toHaveAttribute('aria-valuenow', '200');
    expect(right).toHaveAttribute('aria-valuemin', '60');
    expect(right).toHaveAttribute('aria-valuemax', '400');
    expect(right).not.toHaveAttribute('aria-valuetext');
    expect(handle('bottom')).toHaveAttribute('aria-valuenow', '100');
    expect(handle('bottomRight')).toHaveAttribute('aria-valuetext', '200 × 100');
  });

  it('reads whole numbers', () => {
    render(resizable({ width: 200.4, height: 99.6 }));
    expect(handle('right')).toHaveAttribute('aria-valuenow', '200');
    expect(handle('bottomRight')).toHaveAttribute('aria-valuetext', '200 × 100');
  });

  it('steps by at least 1 when the limits are close', () => {
    render(resizable({ minWidth: 195, maxWidth: 203 }));
    act11y('right', 'increment');
    expect(sizeOf()).toEqual(['201px', '100px']);
  });

  it('takes the names in the host language, one or all', () => {
    const { rerender } = render(resizable({ labels: RESIZABLE_LABELS['pt-BR'] }));
    expect(screen.getByRole('slider', { name: 'Redimensionar pela borda direita' })).toBe(handle('right'));
    rerender(resizable({ labels: { right: 'Largura' } }));
    expect(handle('right')).toHaveAccessibleName('Largura');
    expect(handle('bottom')).toHaveAccessibleName('Resize from the bottom edge');
  });

  it('is adjustable by the role iOS reads, never by `role`', () => {
    render(resizable());
    const given = views.get('box-handle-right') as ViewProps;
    expect(given).toMatchObject({ accessible: true, accessibilityRole: 'adjustable' });
    expect(given.role).toBeUndefined();
    expect(given.accessibilityActions).toEqual([{ name: 'increment' }, { name: 'decrement' }]);
  });

  it.each<[ResizeHandle, string[], string[]]>([
    ['right', ['220px', '100px'], ['180px', '100px']],
    ['left', ['220px', '100px'], ['180px', '100px']],
    ['top', ['200px', '110px'], ['200px', '90px']],
    ['bottomRight', ['220px', '110px'], ['180px', '90px']],
  ])('%s: increment grows the box and decrement shrinks it', (name, larger, smaller) => {
    const onResize = vi.fn();
    const limits = { minWidth: 100, maxWidth: 500, minHeight: 50, maxHeight: 250 };
    render(resizable({ handles: ALL, onResize, ...limits }));
    act11y(name, 'increment');
    expect(sizeOf()).toEqual(larger);
    act11y(name, 'decrement');
    act11y(name, 'decrement');
    expect(sizeOf()).toEqual(smaller);
    act11y(name, 'activate');
    expect(onResize).toHaveBeenCalledTimes(3);
  });

  it('counts two steps that arrive before a render, and stops at the limit', () => {
    render(resizable({ minWidth: 100, maxWidth: 230 }));
    const { onAccessibilityAction } = views.get('box-handle-right') as ViewProps;
    const increment = { nativeEvent: { actionName: 'increment' } } as AccessibilityActionEvent;
    act(() => {
      onAccessibilityAction?.(increment);
      onAccessibilityAction?.(increment);
    });
    expect(sizeOf()).toEqual(['214px', '100px']);
    for (let steps = 0; steps < 5; steps += 1) act11y('right', 'increment');
    expect(sizeOf()).toEqual(['230px', '100px']);
  });
});

describe('Resizable (native) from a keyboard, in a browser', () => {
  const limits = { minWidth: 100, maxWidth: 500, minHeight: 50, maxHeight: 250 };
  /** jsdom does not work out `:focus-visible`: the browser's verdict is supplied. */
  const focusBy = (name: ResizeHandle, how: 'key' | 'mouse'): void => {
    const target = handle(name);
    vi.spyOn(target, 'matches').mockImplementation((selector) => how === 'key' && selector === ':focus-visible');
    // Through the prototype, as in Tabs' tests: the flakiness lint crashes on `act(() => x.focus())`.
    act(() => HTMLElement.prototype.focus.call(target));
  };
  /** Whether the browser was left to act on the key itself. */
  const press = (name: ResizeHandle, key: string, held: object = {}): boolean => fireEvent.keyDown(handle(name), { key, ...held });

  afterEach(() => vi.restoreAllMocks());

  it('makes each handle a tab stop, and none when disabled', () => {
    const { rerender, container } = render(resizable({ handles: ALL }));
    const stops = (): (string | null)[] => [...container.querySelectorAll('[tabindex]')].map((node) => node.getAttribute('tabindex'));
    expect(stops()).toEqual(Array(8).fill('0'));
    rerender(resizable({ handles: ALL, disabled: true }));
    expect(stops()).toEqual([]);
  });

  it('draws a ring on the handle a key focused, until the focus leaves', async () => {
    const theme = createUiTheme({ mode: 'dark' });
    render(<UiProvider theme={theme}>{resizable()}</UiProvider>);
    focusBy('right', 'key');
    await waitFor(() => expect(handle('right')).toHaveFocus());
    expect(handle('right')).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '2px', outlineColor: theme.palette.primary.main });
    expect(handle('bottom').style.outlineStyle).toBe('');
    act(() => handle('right').blur());
    expect(givenStyle('right')).not.toHaveProperty('outlineWidth');
  });

  it('draws none on the handle a mouse focused', async () => {
    render(resizable());
    focusBy('right', 'mouse');
    await waitFor(() => expect(handle('right')).toHaveFocus());
    expect(givenStyle('right')).not.toHaveProperty('outlineWidth');
  });

  it.each<[ResizeHandle, string, number, number]>([
    ['right', 'ArrowRight', 220, 100],
    ['right', 'ArrowLeft', 180, 100],
    ['left', 'ArrowRight', 180, 100],
    ['left', 'ArrowLeft', 220, 100],
    ['bottom', 'ArrowDown', 200, 110],
    ['bottom', 'ArrowUp', 200, 90],
    ['top', 'ArrowDown', 200, 90],
    ['top', 'ArrowUp', 200, 110],
    ['bottomRight', 'ArrowRight', 220, 100],
    ['bottomRight', 'ArrowDown', 200, 110],
    ['topLeft', 'ArrowLeft', 220, 100],
    ['topLeft', 'ArrowDown', 200, 90],
    ['topRight', 'ArrowUp', 200, 110],
    ['bottomLeft', 'ArrowRight', 180, 100],
  ])('%s goes the way %s points, on that axis alone', (name, key, width, height) => {
    const onResize = vi.fn();
    render(resizable({ handles: ALL, onResize, ...limits }));
    expect(press(name, key)).toBe(false);
    expect(sizeOf()).toEqual([`${width}px`, `${height}px`]);
    expect(onResize).toHaveBeenCalledExactlyOnceWith(width, height);
  });

  it('stops at the limits, and counts two arrows that arrive before a render', () => {
    render(resizable({ minWidth: 100, maxWidth: 230 }));
    act(() => {
      press('right', 'ArrowRight');
      press('right', 'ArrowRight');
    });
    expect(sizeOf()).toEqual(['214px', '100px']);
    for (let presses = 0; presses < 5; presses += 1) press('right', 'ArrowRight');
    expect(sizeOf()).toEqual(['230px', '100px']);
    // The handle still owns the key there: the page does not start to scroll.
    expect(press('right', 'ArrowRight')).toBe(false);
    for (let presses = 0; presses < 30; presses += 1) press('right', 'ArrowLeft');
    expect(sizeOf()).toEqual(['100px', '100px']);
  });

  it.each<[ResizeHandle, string, object]>([
    ['right', 'ArrowDown', {}],
    ['bottom', 'ArrowRight', {}],
    ['right', 'Enter', {}],
    ['right', ' ', {}],
    ['right', 'Escape', {}],
    ['right', 'ArrowRight', { shiftKey: true }],
    ['right', 'ArrowRight', { altKey: true }],
    ['right', 'ArrowRight', { ctrlKey: true }],
    ['right', 'ArrowRight', { metaKey: true }],
  ])('%s leaves %s %j to the browser', (name, key, held) => {
    const onResize = vi.fn();
    render(resizable({ onResize }));
    expect(press(name, key, held)).toBe(true);
    expect(onResize).not.toHaveBeenCalled();
    expect(sizeOf()).toEqual(['200px', '100px']);
  });
});

describe('Resizable (native) box', () => {
  it('is drawn like the web: a 1px divider line, a small corner, clipped', () => {
    const theme = createUiTheme({ mode: 'dark' });
    render(<UiProvider theme={theme}>{resizable({ style: { marginTop: 7 }, nativeID: 'panel' })}</UiProvider>);
    expect(box()).toHaveStyle({ overflowX: 'hidden', overflowY: 'hidden', borderTopWidth: '1px', borderTopLeftRadius: '4px', borderTopColor: theme.palette.divider });
    const text = screen.getByText('conteúdo');
    expect(text).toHaveStyle({ color: theme.palette.text.primary });
    expect(text.style.fontSize).toBe('16px');
    expect(document.getElementById('panel')).toHaveStyle({ marginTop: '7px', paddingRight: '44px' });
    expect(document.getElementById('panel')).toContainElement(box());
  });
});
