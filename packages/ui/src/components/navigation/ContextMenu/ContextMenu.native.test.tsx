/** The native `ContextMenu`: what opens it and where, what its rows do, and what its trigger keeps. */
import { act, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { Platform, Pressable, StyleSheet, TextInput, View } from 'react-native';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ContextMenu } from './ContextMenu.native';
import type { ContextMenuItem, ContextMenuProps } from './ContextMenu.types.native';
import { pressWithMouse, tap } from '../../../__tests__/press.native';
import { Icon } from '../../../icons/Icon.native';
import { fieldOf } from '../../../platform/focused-field.native';
import { drawnAt, layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { touch } from '../../../platform/__tests__/touch.fixture';
import { UiProvider } from '../../../provider/index.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';
import { Text } from '../../typography/Text/Text.native';

const items: ContextMenuItem[] = [
  { id: 'edit', label: 'Edit', shortcut: 'Ctrl+E' },
  { id: 'line', label: '', type: 'divider' },
  { id: 'more', label: 'More', type: 'header' },
  { id: 'delete', label: 'Delete', dangerous: true, color: 'success' },
];
const HOLD = 500;
const backdrop = (): HTMLElement => screen.getByTestId('context-menu-backdrop');
/** Focus through the prototype: the flakiness lint flags `.focus()`. */
const focusOn = (element: HTMLElement): void => act(() => HTMLElement.prototype.focus.call(element));
/** A colour as `getComputedStyle` answers one. */
const css = (color: string): string => {
  const probe = document.createElement('i');
  probe.style.color = color;
  return probe.style.color;
};

let layout: LaidOut;
beforeEach(() => {
  layout = layOut({ width: 320, height: 500 }, { width: 200, height: 160 });
});
afterEach(() => {
  vi.useRealTimers();
  layout.undo();
  vi.restoreAllMocks();
});

const draw = (props: Partial<ContextMenuProps> = {}) => (
  <ContextMenu items={items} {...props}>
    {props.children ?? <Button>Row</Button>}
  </ContextMenu>
);
const row = (): HTMLElement => screen.getByRole('button', { name: 'Row', hidden: true });
const menus = (): HTMLElement[] => screen.queryAllByRole('menu');
const advance = (ms: number): void => {
  act(() => {
    vi.advanceTimersByTime(ms);
  });
};
/** A finger that rests at this point until the menu opens, and is still down. */
const hold = (target: Element, x = 40, y = 100): void => {
  touch(target, 'touchstart', [x, y], 1000);
  advance(HOLD);
};
/** The finger lifts, and the browser's click follows unless it was refused. */
const lift = (target: Element, x = 40, y = 100): void => {
  touch(target, 'touchend', [x, y], 1600);
};
const rightClick = (target: Element, x = 40, y = 100): boolean =>
  fireEvent.contextMenu(target, { clientX: x, clientY: y });

describe('ContextMenu (native), a finger', () => {
  beforeEach(() => {
    vi.useFakeTimers();
  });

  it('opens at the finger once it has rested, and says where', () => {
    const onOpen = vi.fn();
    render(draw({ onOpen }));
    touch(row(), 'touchstart', [40, 100], 1000);
    advance(HOLD - 1);
    expect(menus()).toHaveLength(0);
    advance(1);
    expect(drawnAt(screen.getByRole('menu'))).toMatchObject({ left: 42, top: 94 });
    expect(onOpen.mock.calls).toEqual([[{ x: 40, y: 100 }]]);
  });

  it.each([
    ['right and bottom', 310, 490, { right: 312, bottom: 492 }],
    ['left and top', 0, 0, { left: 8, top: 8 }],
  ])('stays inside the window at its %s edges', (_name, x, y, at) => {
    render(draw());
    hold(row(), x, y);
    advance(1);
    expect(drawnAt(screen.getByRole('menu'))).toMatchObject(at);
  });

  it('leaves a short press to its trigger', () => {
    const onPress = vi.fn();
    render(draw({ children: <Button onPress={onPress}>Row</Button> }));
    touch(row(), 'touchstart', [40, 100], 1000);
    advance(100);
    lift(row());
    fireEvent.click(row());
    advance(HOLD);
    expect(onPress).toHaveBeenCalledTimes(1);
    expect(menus()).toHaveLength(0);
  });

  it('presses nothing with the press that opened it, and leaves the next one alone', () => {
    const onPress = vi.fn();
    const { rerender } = render(draw({ children: <Button onPress={onPress}>Row</Button> }));
    const pressed = row();
    hold(pressed);
    fireEvent.click(pressed);
    expect(onPress).not.toHaveBeenCalled();
    lift(pressed);
    advance(1);
    rerender(draw({ children: <Button onPress={onPress}>Row</Button> }));
    fireEvent.click(pressed);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('presses again after a menu that closed, though its finger was never seen to lift', () => {
    const onPress = vi.fn();
    render(draw({ children: <Button onPress={onPress}>Row</Button> }));
    const pressed = row();
    hold(pressed);
    fireEvent.click(backdrop());
    fireEvent.click(pressed);
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('closes at a tap outside on a device, which sends no click', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios' as 'web');
    const onClose = vi.fn();
    render(draw({ onClose }));
    const pressed = row();
    hold(pressed);
    lift(pressed);
    tap(backdrop());
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(menus()).toHaveLength(0);
  });

  it('holds back an `onClick` as it does an `onPress`', () => {
    const onClick = vi.fn();
    render(draw({ children: <View testID="own" {...{ onClick }} /> }));
    const own = screen.getByTestId('own');
    fireEvent.click(own);
    expect(onClick).toHaveBeenCalledTimes(1);
    hold(own);
    fireEvent.click(own);
    expect(onClick).toHaveBeenCalledTimes(1);
  });

  it('refuses the click a browser sends when that finger lifts, and only then', () => {
    render(draw());
    const refused: boolean[] = [];
    const listen = (event: Event): void => void refused.push(event.defaultPrevented);
    document.addEventListener('touchend', listen);
    touch(row(), 'touchstart', [40, 100], 1000);
    lift(row());
    hold(row());
    lift(row());
    document.removeEventListener('touchend', listen);
    expect(refused).toEqual([false, true]);
  });

  it('is not opened by a finger that scrolls, and is by one that only trembles', () => {
    render(draw());
    touch(row(), 'touchstart', [40, 100], 1000);
    touch(row(), 'touchmove', [40, 111], 1100);
    advance(HOLD);
    expect(menus()).toHaveLength(0);
    touch(row(), 'touchstart', [40, 100], 2000);
    touch(row(), 'touchmove', [40, 109], 2100);
    advance(HOLD);
    expect(menus()).toHaveLength(1);
  });

  it.each([
    ['a second finger', () => touch(row(), 'touchstart', [90, 100], 1100, [[40, 100], [90, 100]])],
    ['a scroller that takes the touch', () => touch(row(), 'touchcancel', [40, 100], 1100)],
  ])('is not opened after %s', (_name, interrupt) => {
    render(draw());
    touch(row(), 'touchstart', [40, 100], 1000);
    interrupt();
    advance(HOLD);
    expect(menus()).toHaveLength(0);
  });

  it('opens nothing once it is disabled or gone, even under a resting finger', () => {
    const onOpen = vi.fn();
    const { rerender, unmount } = render(draw({ onOpen }));
    touch(row(), 'touchstart', [40, 100], 1000);
    rerender(draw({ onOpen, disabled: true }));
    hold(row());
    rightClick(row());
    rerender(draw({ onOpen }));
    touch(row(), 'touchstart', [40, 100], 3000);
    unmount();
    advance(HOLD);
    expect(onOpen).not.toHaveBeenCalled();
  });

  it('stays open when the browser says its own long press too', () => {
    render(draw());
    hold(row());
    expect(rightClick(row())).toBe(false);
    expect(menus()).toHaveLength(1);
  });

  it('stays open when that long press lands on its backdrop, and closes at a right click once the finger lifts', () => {
    const onClose = vi.fn();
    render(draw({ onClose }));
    const pressed = row();
    hold(pressed);
    expect(rightClick(backdrop())).toBe(false);
    expect(menus()).toHaveLength(1);
    expect(onClose).not.toHaveBeenCalled();
    lift(pressed);
    advance(1);
    expect(rightClick(backdrop())).toBe(false);
    expect(menus()).toHaveLength(0);
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it('closes at a right click after the browser took its finger away', () => {
    render(draw());
    const pressed = row();
    hold(pressed);
    touch(pressed, 'touchcancel', [40, 100], 1700);
    rightClick(backdrop());
    expect(menus()).toHaveLength(1);
    advance(1);
    rightClick(backdrop());
    expect(menus()).toHaveLength(0);
  });

  it.each([
    ['disabled', draw({ disabled: true })],
    ['given another child', draw({ children: <View testID="other" /> })],
  ])('closes at a new right click when its trigger was %s under the finger, whose lift never came', (_name, after) => {
    const { rerender } = render(draw());
    hold(row());
    rerender(after);
    rightClick(backdrop());
    expect(menus()).toHaveLength(1);
    fireEvent.pointerDown(backdrop());
    rightClick(backdrop());
    expect(menus()).toHaveLength(0);
  });

  it('opens the innermost of two', () => {
    const outer = vi.fn();
    const inner = vi.fn();
    render(
      <ContextMenu items={items} onOpen={outer}>
        <View>
          <ContextMenu items={items} onOpen={inner}>
            <Button>Row</Button>
          </ContextMenu>
        </View>
      </ContextMenu>,
    );
    hold(row());
    lift(row());
    hold(screen.getByRole('menuitem', { name: /Edit/ }));
    rightClick(screen.getByRole('menuitem', { name: /Edit/ }));
    expect([outer.mock.calls.length, inner.mock.calls.length]).toEqual([0, 1]);
  });
});

describe('ContextMenu (native), a browser', () => {
  it('opens at a right click in place of the browser menu, on the first row', async () => {
    const onOpen = vi.fn();
    render(draw({ onOpen }));
    expect(rightClick(row(), 50, 80)).toBe(false);
    expect(drawnAt(await screen.findByRole('menu'))).toMatchObject({ left: 52, top: 74 });
    expect(onOpen).toHaveBeenCalledWith({ x: 50, y: 80 });
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: /Edit/ })));
  });

  it('opens at the mouse in the window, whatever the page has scrolled', async () => {
    const onOpen = vi.fn();
    render(draw({ onOpen }));
    const event = createEvent.contextMenu(row(), { clientX: 50, clientY: 80 });
    Object.defineProperties(event, { pageX: { value: 350 }, pageY: { value: 980 } });
    fireEvent(row(), event);
    expect(onOpen).toHaveBeenCalledWith({ x: 50, y: 80 });
    expect(await screen.findByRole('menu')).toBeTruthy();
  });

  it('covers the page with a backdrop that a reader and the keyboard pass over', async () => {
    render(draw());
    rightClick(row());
    await screen.findByRole('menu');
    expect(backdrop().getAttribute('aria-hidden')).toBe('true');
    const trap = screen.getByRole('dialog').parentElement;
    const rows = screen.getAllByRole('menuitem');
    await waitFor(() => expect(document.activeElement).toBe(rows[0]));
    // react-native-web's brackets, where Shift+Tab lands before the first row and Tab past the last.
    focusOn(trap?.previousElementSibling as HTMLElement);
    await waitFor(() => expect(document.activeElement).toBe(rows.at(-1)));
    focusOn(trap?.nextElementSibling as HTMLElement);
    await waitFor(() => expect(document.activeElement).toBe(rows[0]));
  });

  it('keeps the focus of its own fields from what is drawn around its trigger', async () => {
    const heard: unknown[] = [];
    const field = { id: 'note', label: '', component: <TextInput aria-label="Note" /> };
    render(
      <View onFocus={(event) => heard.push(fieldOf(event))}>
        {draw({ items: [...items, field] })}
      </View>,
    );
    rightClick(row());
    const note = await screen.findByRole('textbox', { name: 'Note' });
    focusOn(note);
    await waitFor(() => expect(note).toHaveFocus());
    expect(heard.filter((found) => found === note)).toEqual([]);
  });

  it.each([
    ['a second right click', () => expect(rightClick(row())).toBe(false)],
    ['a right click outside', () => expect(rightClick(backdrop())).toBe(false)],
    ['a press outside', () => pressWithMouse(backdrop())],
    ['Escape', () => fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Escape' })],
    ['Escape heard by the window, or the Back button', () => fireEvent.keyUp(document, { key: 'Escape' })],
  ])('closes with %s, once', async (_name, leave) => {
    const onClose = vi.fn();
    render(draw({ onClose }));
    rightClick(row());
    await screen.findByRole('menuitem', { name: /Edit/ });
    leave();
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(menus()).toHaveLength(0));
  });

  it('takes the Escape pressed on a row itself, once, before the page hears it', async () => {
    const onClose = vi.fn();
    const behind = vi.fn();
    document.addEventListener('keyup', behind);
    render(draw({ onClose }));
    rightClick(row());
    const edit = await screen.findByRole('menuitem', { name: /Edit/ });
    fireEvent.keyUp(edit, { key: 'a' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyUp(edit, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(behind).toHaveBeenCalledTimes(1);
    document.removeEventListener('keyup', behind);
  });

  it('draws the rows it is given while it is open, down to none, and still closes', async () => {
    const onClick = vi.fn();
    const onClose = vi.fn();
    const { rerender } = render(draw({ onClose }));
    rightClick(row());
    await screen.findByRole('menuitem', { name: /Edit/ });
    rerender(draw({ onClose, items: [] }));
    expect(menus()).toHaveLength(1);
    expect(screen.queryAllByRole('menuitem')).toHaveLength(0);
    rerender(draw({ onClose, items: [{ id: 'copy', label: 'Copy', onClick }] }));
    expect(screen.getAllByRole('menuitem')).toHaveLength(1);
    pressWithMouse(screen.getByRole('menuitem', { name: 'Copy' }));
    expect(onClick).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(menus()).toHaveLength(0));
  });

  it('gives the focus back to its trigger', async () => {
    render(draw());
    rightClick(row());
    await screen.findByRole('menu');
    fireEvent.keyUp(document.activeElement ?? document.body, { key: 'Escape' });
    await waitFor(() => expect(document.activeElement).toBe(row()));
  });

  it('gives the focus back to its trigger, not to a page that had it', async () => {
    render(draw());
    vi.spyOn(FocusEvent.prototype, 'relatedTarget', 'get').mockReturnValue(document.body);
    rightClick(row());
    const edit = await screen.findByRole('menuitem', { name: /Edit/ });
    fireEvent.keyUp(edit, { key: 'Escape' });
    await waitFor(() => expect(row()).toHaveFocus());
  });

  it('gives the focus back to its trigger when the field that had it is gone', async () => {
    const field = <TextInput key="field" aria-label="Note" />;
    const button = (children: React.ReactNode) => draw({ children: <Pressable role="button" aria-label="Row">{children}</Pressable> });
    const { rerender } = render(button(field));
    const note = screen.getByRole('textbox', { name: 'Note' });
    focusOn(note);
    rightClick(note);
    const edit = await screen.findByRole('menuitem', { name: /Edit/ });
    rerender(button(null));
    fireEvent.keyUp(edit, { key: 'Escape' });
    await waitFor(() => expect(row()).toHaveFocus());
  });

  it('gives the focus back to the field inside its trigger that had it, each time it opens', async () => {
    render(draw({ children: <View><TextInput aria-label="Note" /><TextInput aria-label="Name" /></View> }));
    for (const name of ['Note', 'Name']) {
      const field = screen.getByRole('textbox', { name });
      focusOn(field);
      rightClick(field);
      const edit = await screen.findByRole('menuitem', { name: /Edit/ });
      await waitFor(() => expect(edit).toHaveFocus());
      const last = screen.getByRole('menuitem', { name: 'Delete' });
      focusOn(last);
      fireEvent.keyUp(last, { key: 'Escape' });
      await waitFor(() => expect(field).toHaveFocus());
    }
  });
});

describe('ContextMenu (native), its trigger', () => {
  it('keeps the element, its handlers, its ref and its style', () => {
    const own = { start: vi.fn(), move: vi.fn(), end: vi.fn(), context: vi.fn() };
    const ref = React.createRef<View>();
    render(
      draw({
        triggerStyle: { opacity: 0.5 },
        children: (
          <View
            ref={ref}
            testID="own"
            style={{ width: 77 }}
            onTouchStart={own.start}
            onTouchMove={own.move}
            onTouchEnd={own.end}
            {...{ onContextMenu: own.context }}
          />
        ),
      }),
    );
    const element = screen.getByTestId('own');
    touch(element, 'touchstart', [1, 1], 1);
    touch(element, 'touchmove', [1, 1], 2);
    touch(element, 'touchend', [1, 1], 3);
    rightClick(element);
    expect(Object.values(own).map((handler) => handler.mock.calls.length)).toEqual([1, 1, 1, 1]);
    expect(ref.current).toBe(element);
    expect(getComputedStyle(element)).toMatchObject({ width: '77px', opacity: '0.5' });
  });

  it('keeps a style that follows the press', () => {
    const style = vi.fn(() => ({ width: 77 }));
    render(draw({ triggerStyle: { opacity: 0.5 }, children: <Pressable testID="own" style={style} /> }));
    expect(getComputedStyle(screen.getByTestId('own'))).toMatchObject({ width: '77px', opacity: '0.5' });
  });

  it('keeps a callback ref, told of the node and of its leaving', () => {
    const ref = vi.fn();
    const { unmount } = render(draw({ children: <View ref={ref} testID="own" /> }));
    expect(ref).toHaveBeenLastCalledWith(screen.getByTestId('own'));
    unmount();
    expect(ref).toHaveBeenLastCalledWith(null);
  });

  it.each([
    ['text', 'Hold here'],
    ['two elements', [<Text key="a">Hold here</Text>, <Text key="b">B</Text>]],
    ['a fragment', <React.Fragment key="f"><Text>Hold here</Text></React.Fragment>],
  ])('puts %s in a box of its own', async (_name, children) => {
    render(draw({ children, triggerStyle: { width: 77 } }));
    const text = screen.getByText('Hold here');
    expect(getComputedStyle(text.parentElement as HTMLElement).width).toBe('77px');
    rightClick(text);
    expect(await screen.findByRole('menu')).toBeTruthy();
  });

  describe('for a screen reader', () => {
    interface Spoken {
      accessibilityActions?: { name: string; label?: string }[];
      onAccessibilityAction?: (event: { nativeEvent: { actionName: string } }) => void;
      onMoveShouldSetResponderCapture?: () => boolean;
    }
    /** What the trigger is given on this system: jsdom's own host drops it. */
    const givenOn = (system: 'ios' | 'android' | 'web', props: Partial<ContextMenuProps>, own: Spoken = {}): Spoken => {
      vi.spyOn(Platform, 'OS', 'get').mockReturnValue(system as 'web');
      const given = vi.fn();
      const Host = React.forwardRef<View, Spoken>((spoken, ref) => {
        given(spoken);
        return <View ref={ref} testID="host" />;
      });
      Host.displayName = 'Host';
      render(draw({ ...props, children: <Host {...own} /> }));
      return given.mock.lastCall?.[0] as Spoken;
    };
    const say = (spoken: Spoken, actionName: string): void =>
      act(() => spoken.onAccessibilityAction?.({ nativeEvent: { actionName } }));

    it.each([
      ['android', 'Open menu', { name: 'longpress', label: 'Open menu' }],
      ['ios', 'Open menu', { name: 'Open menu', label: 'Open menu' }],
      ['android', undefined, { name: 'longpress' }],
      ['ios', undefined, { name: 'longpress' }],
    ] as const)('on %s called %s, it is an action that opens under the trigger', async (system, openLabel, action) => {
      vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockReturnValue(new DOMRect(40, 100, 60, 30));
      const onOpen = vi.fn();
      const spoken = givenOn(system, { onOpen, ...(openLabel && { openLabel }) });
      expect(spoken.accessibilityActions).toEqual([action]);
      say(spoken, action.name);
      await waitFor(() => expect(onOpen).toHaveBeenCalledWith({ x: 40, y: 130 }));
    });

    it("keeps the trigger's own actions", () => {
      const own = { accessibilityActions: [{ name: 'archive' }], onAccessibilityAction: vi.fn() };
      const spoken = givenOn('android', {}, own);
      expect(spoken.accessibilityActions?.map(({ name }) => name)).toEqual(['archive', 'longpress']);
      say(spoken, 'archive');
      expect(own.onAccessibilityAction).toHaveBeenCalledTimes(1);
      say(spoken, 'longpress');
      expect(own.onAccessibilityAction).toHaveBeenCalledTimes(1);
    });

    it('has none in a browser or while disabled', () => {
      expect(givenOn('web', {})).not.toHaveProperty('accessibilityActions');
      expect(givenOn('ios', { disabled: true })).not.toHaveProperty('accessibilityActions');
    });

    it('takes the press from a button inside once the menu is open', () => {
      vi.useFakeTimers();
      const pressed = givenOn('ios', {}) as Spoken & { onTouchStart: (event: object) => void };
      expect(pressed.onMoveShouldSetResponderCapture?.()).toBe(false);
      pressed.onTouchStart({ nativeEvent: { pageX: 5, pageY: 6, touches: [{ pageX: 5, pageY: 6 }] } });
      advance(HOLD);
      expect(pressed.onMoveShouldSetResponderCapture?.()).toBe(true);
    });
  });
});

describe('ContextMenu (native), its rows', () => {
  const opened = async (props: Partial<ContextMenuProps> = {}, mode: 'light' | 'dark' = 'light'): Promise<HTMLElement> => {
    render(<UiProvider theme={{ mode }}>{draw(props)}</UiProvider>);
    rightClick(row());
    return screen.findByRole('menu');
  };
  const inkOf = (text: string): string => getComputedStyle(screen.getByText(text)).color;

  it('runs a row, then closes, then says it closed', async () => {
    const order: string[] = [];
    await opened({
      items: [{ id: 'a', label: 'A', onClick: () => order.push('onClick') }],
      onClose: () => order.push('onClose'),
    });
    pressWithMouse(screen.getByRole('menuitem', { name: 'A' }));
    expect(order).toEqual(['onClick', 'onClose']);
    await waitFor(() => expect(menus()).toHaveLength(0));
  });

  it('draws a header, a divider and a shortcut, which are no rows to press', async () => {
    await opened();
    expect(screen.getAllByRole('menuitem').map((item) => item.textContent)).toEqual(['EditCtrl+E', 'Delete']);
    expect(screen.getAllByRole('separator')).toHaveLength(1);
    expect(getComputedStyle(screen.getByText('More')).letterSpacing).toBe('0.5px');
  });

  it('skips a disabled row: no press, no focus', async () => {
    const onClick = vi.fn();
    await opened({ items: [{ id: 'a', label: 'A', disabled: true, dangerous: true, onClick }, { id: 'b', label: 'B' }] });
    const off = screen.getByRole('menuitem', { name: 'A' });
    pressWithMouse(off);
    expect(onClick).not.toHaveBeenCalled();
    expect(off.getAttribute('aria-disabled')).toBe('true');
    await waitFor(() => expect(document.activeElement).toBe(screen.getByRole('menuitem', { name: 'B' })));
  });

  it('takes a colour, which danger wins over, icon and all', async () => {
    await opened({
      items: [
        { id: 'a', label: 'Plain' },
        { id: 'b', label: 'Green', color: 'success' },
        { id: 'c', label: 'Red', color: 'success', dangerous: true, icon: <Icon name="Close" testID="bin" /> },
        { id: 'd', label: 'Alone', dangerous: true },
        { id: 'e', label: 'Off', dangerous: true, disabled: true, icon: <Icon name="Close" testID="off-bin" /> },
      ],
    });
    expect(new Set(['Plain', 'Green', 'Red'].map(inkOf)).size).toBe(3);
    expect(inkOf('Red')).toBe(inkOf('Alone'));
    const fillOf = (id: string): string => css(screen.getByTestId(id).querySelector('path')?.getAttribute('fill') ?? '');
    expect(fillOf('bin')).toBe(inkOf('Red'));
    expect(fillOf('off-bin')).toBe(inkOf('Off'));
    expect(inkOf('Off')).toBe(css(createUiTheme().palette.text.disabled));
  });

  it.each([['sm', 32], ['md', 40], ['lg', 48], ['xs', 40], ['xl', 40]] as const)('has %s rows', async (size, height) => {
    await opened({ size });
    const { minHeight, marginTop, marginBottom } = getComputedStyle(screen.getByRole('menuitem', { name: /Edit/ }));
    // 2 px between two rows, as on the web, where their margins collapse.
    expect([minHeight, marginTop, marginBottom]).toEqual([`${height}px`, '1px', '1px']);
  });

  it.each([['sm', '6px'], ['md', '6px'], ['lg', '12px']] as const)('keeps room above and under a label that wraps, at %s', async (size, room) => {
    await opened({ size });
    const { paddingTop, paddingBottom } = getComputedStyle(screen.getByRole('menuitem', { name: /Edit/ }));
    expect([paddingTop, paddingBottom]).toEqual([room, room]);
  });

  it('gives a shortcut that does not fit a line of its own under the label, at the end of the row, and never cuts it', async () => {
    await opened();
    const shortcut = screen.getByText('Ctrl+E');
    expect(getComputedStyle(shortcut)).toMatchObject({ maxWidth: '100%', marginLeft: 'auto' });
    const words = shortcut.parentElement as Element;
    expect(words).toBe(screen.getByText('Edit').parentElement);
    // No basis of 0: a menu is as wide as its widest row, and that would count the words as nothing.
    expect(getComputedStyle(words)).toMatchObject({ flexWrap: 'wrap', flexGrow: '1', flexShrink: '1', flexBasis: 'auto', columnGap: '16px' });
    expect(getComputedStyle(screen.getByText('Edit'))).toMatchObject({ flexGrow: '1', flexShrink: '1', maxWidth: '100%' });
  });

  it.each(['light', 'dark'] as const)('draws each variant on its own paper in %s', async (mode) => {
    const papers: string[] = [];
    for (const variant of ['default', 'glass', 'dark'] as const) {
      const { unmount } = render(<UiProvider theme={{ mode }}>{draw({ variant })}</UiProvider>);
      rightClick(row());
      const { backgroundColor, borderTopWidth, boxShadow } = getComputedStyle(await screen.findByRole('menu'));
      papers.push([backgroundColor, borderTopWidth, boxShadow].join(' '));
      if (variant === 'dark') expect([inkOf('Edit'), inkOf('Delete')]).toEqual(['rgb(255, 255, 255)', 'rgb(255, 255, 255)']);
      unmount();
    }
    expect(new Set(papers).size).toBe(3);
    expect(papers[0]).toContain(css(createUiTheme({ mode }).palette.background.paper));
  });

  it('draws a disabled row, a shortcut, a divider and a press in white on the dark paper of a light screen', async () => {
    const menu = await opened({ variant: 'dark', items: [...items, { id: 'off', label: 'Off', disabled: true }] });
    expect(inkOf('Off')).toBe(css(alpha('#ffffff', 0.5)));
    expect(inkOf('Ctrl+E')).toBe(css(alpha('#ffffff', 0.7)));
    expect(getComputedStyle(within(menu).getByRole('separator')).backgroundColor).toBe(css(alpha('#ffffff', 0.12)));
    const edit = screen.getByRole('menuitem', { name: /Edit/ });
    fireEvent.mouseDown(edit);
    await waitFor(() => expect(getComputedStyle(edit).backgroundColor).toBe(css(alpha('#ffffff', 0.08))));
  });

  it('is never narrower than its floor nor larger than the window, and scrolls inside', async () => {
    const menu = await opened();
    expect(getComputedStyle(menu)).toMatchObject({ minWidth: '160px', maxWidth: '304px', maxHeight: '484px' });
  });

  it('gives its node to `ref` and its test id to the menu', async () => {
    const ref = React.createRef<View>();
    render(
      <ContextMenu ref={ref} items={items} testID="mine">
        <Button>Row</Button>
      </ContextMenu>,
    );
    rightClick(row());
    expect(await screen.findByTestId('mine')).toBe(ref.current);
  });
});

it('keeps `StyleSheet` styles of a trigger with no style of the menu’s own', () => {
  const styles = StyleSheet.create({ own: { width: 77 } });
  render(draw({ children: <View testID="own" style={styles.own} /> }));
  expect(getComputedStyle(screen.getByTestId('own')).width).toBe('77px');
});
