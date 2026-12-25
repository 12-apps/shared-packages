import { fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import type { LayoutChangeEvent, ScrollView } from 'react-native';
import { beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';

import { DropdownMenu } from './DropdownMenu.native';
import { middleOffset, useOpensOnSelected } from './DropdownMenu.scroll.native';
import type { DropdownMenuItem } from './DropdownMenu.types.native';
import { layOut, type LaidOut } from '../../../platform/__tests__/laid-out';
import { Button } from '../../form/Button/Button.native';
import { pressWithMouse } from '../../../__tests__/press.native';

/** What a device is handed, by test id (react-native-web drops `accessibilityState` before the DOM), and the scrolls asked for. */
const { handed, scrollTo } = vi.hoisted(() => ({ handed: new Map<string, Record<string, unknown>>(), scrollTo: vi.fn() }));
vi.mock('react-native', async (original) => {
  const native = await original<typeof import('react-native')>();
  const { createElement, forwardRef, useImperativeHandle } = await import('react');
  type AnyComponent = React.ComponentType<Record<string, unknown>>;
  const Pressable = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    handed.set(String(props.testID), props);
    return createElement(native.Pressable as unknown as AnyComponent, { ...props, ref });
  });
  Pressable.displayName = 'Pressable';
  const ScrollView = forwardRef<unknown, Record<string, unknown>>((props, ref) => {
    useImperativeHandle(ref, () => ({ scrollTo }));
    return createElement(native.ScrollView as unknown as AnyComponent, props);
  });
  ScrollView.displayName = 'ScrollView';
  return { ...native, Pressable, ScrollView };
});

const items = (selected?: string): DropdownMenuItem[] =>
  ['ar', 'br', 'cl'].map((id) => ({ id, label: id.toUpperCase(), dataTestId: id, selected: id === selected }));

/** Opens a menu in a window of its own, and hands back what tells the renderer of its sizes. */
const open = async (list: DropdownMenuItem[]): Promise<LaidOut> => {
  const laid = layOut({ width: 390, height: 800 }, { width: 200, height: 40 });
  onTestFinished(() => laid.undo());
  render(<DropdownMenu items={list} trigger={<Button aria-label="More">⋮</Button>} />);
  fireEvent.click(screen.getByRole('button', { name: 'More' }));
  await waitFor(() => expect(screen.getByRole('menu')).toBeTruthy());
  return laid;
};

const wash = (id: string): string => getComputedStyle(screen.getByTestId(id)).backgroundColor;

beforeEach(() => {
  handed.clear();
  scrollTo.mockClear();
});

describe('DropdownMenu (native), the selected item', () => {
  it('is washed and announced as the current one, and the others are not', async () => {
    await open(items('br'));
    const br = screen.getByTestId('br');
    expect(br).toHaveAttribute('role', 'menuitem');
    expect(br).toHaveAttribute('aria-current', 'true');
    expect(handed.get('br')?.accessibilityState).toEqual({ selected: true });
    expect(wash('br')).not.toBe(wash('ar'));
    for (const id of ['ar', 'cl']) {
      expect(screen.getByTestId(id)).not.toHaveAttribute('aria-current');
      expect(handed.get(id)).not.toHaveProperty('accessibilityState');
    }
  });

  it('is drawn as any pressed row while it is pressed', async () => {
    await open(items('br'));
    const washed = wash('br');
    fireEvent.mouseDown(screen.getByTestId('ar'));
    await waitFor(() => expect(wash('ar')).not.toBe(wash('cl')));
    const pressedGround = wash('ar');
    fireEvent.mouseUp(screen.getByTestId('ar'));
    fireEvent.mouseDown(screen.getByTestId('br'));
    await waitFor(() => expect(wash('br')).toBe(pressedGround));
    expect(pressedGround).not.toBe(washed);
  });

  it('takes the focus as the menu opens', async () => {
    await open(items('br'));
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId('br')));
  });

  it.each([
    ['no item is selected', items(), 'ar'],
    ['the selected one is disabled', items('ar').map((item) => ({ ...item, disabled: item.selected })), 'br'],
  ])('leaves the focus on the first item that can be pressed when %s', async (_when, list, first) => {
    await open(list);
    await waitFor(() => expect(document.activeElement).toBe(screen.getByTestId(first)));
  });

  it('is scrolled to once, and the scroll is the person\'s after that', async () => {
    const layout = await open(items('br'));
    await layout.settle();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    await layout.settle();
    expect(scrollTo).toHaveBeenCalledTimes(1);
  });

  it('is scrolled to again the next time the menu opens', async () => {
    const layout = await open(items('br'));
    await layout.settle();
    pressWithMouse(screen.getByTestId('dropdown-menu-backdrop'));
    await waitFor(() => expect(screen.queryByRole('menu')).toBeNull());
    fireEvent.click(screen.getByRole('button', { name: 'More' }));
    await waitFor(() => expect(screen.getByRole('menu')).toBeTruthy());
    await layout.settle();
    expect(scrollTo).toHaveBeenCalledTimes(2);
  });

  it('is not looked for in a menu that has none', async () => {
    const layout = await open(items());
    await layout.settle();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('is not scrolled to in a submenu', async () => {
    const layout = await open([{ id: 'more', label: 'Países', dataTestId: 'more', children: items('cl') }]);
    await layout.settle();
    fireEvent.click(screen.getByTestId('more'));
    await waitFor(() => expect(screen.getByTestId('cl')).toHaveAttribute('aria-current', 'true'));
    await layout.settle();
    expect(scrollTo).not.toHaveBeenCalled();
  });

  it('is named by its accessibilityLabel when it has one, else by its label', async () => {
    await open([{ id: 'br', label: 'Brasil', shortcut: '+55', accessibilityLabel: 'Brasil +55' }, { id: 'cl', label: 'Chile' }]);
    expect(screen.getByRole('menuitem', { name: 'Brasil +55' })).toBeTruthy();
    expect(screen.getByRole('menuitem', { name: 'Chile' })).toBeTruthy();
  });
});

describe('useOpensOnSelected', () => {
  it('waits for the sizes of this opening, not those of the last one', () => {
    const laid = (y: number, height: number) => ({ nativeEvent: { layout: { x: 0, y, width: 200, height } } }) as LayoutChangeEvent;
    const { result, rerender } = renderHook(({ shown }) => useOpensOnSelected(shown), { initialProps: { shown: true } });
    result.current.scroll.current = { scrollTo } as unknown as ScrollView;
    const layList = (): void => {
      result.current.onView(laid(0, 400));
      result.current.onContent(200, 1000);
    };
    layList();
    result.current.onRow(laid(500, 40));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 320, animated: false });
    rerender({ shown: false });
    rerender({ shown: true });
    layList();
    expect(scrollTo).toHaveBeenCalledTimes(1);
    result.current.onRow(laid(960, 40));
    expect(scrollTo).toHaveBeenLastCalledWith({ y: 600, animated: false });
  });
});

describe('middleOffset', () => {
  const row = (y: number) => ({ y, height: 40 });
  it.each([
    ['the middle of the list', 500, 320],
    ['the top, for a row near it', 40, 0],
    ['the end, for the last row', 960, 600],
  ])('scrolls to %s', (_where, y, offset) => {
    expect(middleOffset(row(y), 400, 1000)).toBe(offset);
  });

  it('does not scroll a list that fits', () => {
    expect(middleOffset(row(80), 400, 120)).toBe(0);
  });
});
