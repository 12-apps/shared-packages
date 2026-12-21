import { act, fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import type { LayoutRectangle, PressableProps, View } from 'react-native';
import { beforeEach, describe, expect, it, vi } from 'vitest';

import { COMPACT_TAB, DISABLED_STRIP_OPACITY } from './Tabs.metrics';
import { Tabs } from './Tabs.native';
import type { TabItem, TabsProps } from './Tabs.types.native';

/** What each `Pressable` was last given: react-native-web drops the accessibility actions. */
const pressables = vi.hoisted(() => new Map<string, Record<string, unknown>>());

vi.mock('react-native', async (importOriginal) => {
  const native = await importOriginal<typeof import('react-native')>();
  const { createElement, forwardRef } = await import('react');
  const Pressable = forwardRef<View, PressableProps>(function Pressable(props, ref) {
    const name = props.testID ?? props['aria-label'];
    if (name) pressables.set(name, props as Record<string, unknown>);
    return createElement(native.Pressable, { ...props, ref });
  });
  return { ...native, Pressable };
});

beforeEach(() => pressables.clear());

const items: TabItem[] = [
  { id: 'a', label: 'Itens', content: null },
  { id: 'b', label: 'Pagamento', content: null },
  { id: 'z', label: 'Notas', content: null },
];

const strip = (props: Partial<TabsProps> = {}): React.JSX.Element => (
  <Tabs closeTabLabel="Fechar" value="a" onChange={() => {}} items={items} dataTestId="strip" {...props} />
);

/** Hands a node the layout a device would: jsdom measures nothing. */
type LaidOut = HTMLElement & { __reactLayoutHandler?: (event: { nativeEvent: { layout: LayoutRectangle } }) => void };
const layOut = (node: HTMLElement, x: number, width: number): void => {
  const handler = (node as LaidOut).__reactLayoutHandler;
  act(() => handler?.({ nativeEvent: { layout: { x, y: 0, width, height: 48 } } }));
};

describe('Tabs (native): a scrollable strip is wired to the reveal', () => {
  const setup = (value: string) => {
    const view = render(strip({ value, scrollable: true }));
    const scroller = screen.getByTestId('strip-list').firstElementChild as HTMLElement;
    const scroll = vi.fn();
    scroller.scroll = scroll;
    items.forEach((_, index) => layOut(screen.getByTestId(`strip-tab-${index}`), index * 300, 100));
    layOut(scroller, 0, 320);
    return { ...view, scroller, scroll };
  };

  it('brings the selected tab into view once the strip and its tabs are laid out', () => {
    expect(setup('z').scroll).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ left: 380 }));
  });

  it('counts from where a swipe left the strip', () => {
    const { rerender, scroller, scroll } = setup('a');
    expect(scroll).not.toHaveBeenCalled();
    scroller.scrollLeft = 380;
    fireEvent.scroll(scroller);
    // In view at the offset the swipe left; out of it had the swipe gone unheard.
    rerender(strip({ value: 'z', scrollable: true }));
    expect(scroll).not.toHaveBeenCalled();
  });
});

describe('Tabs (native): props reach what they draw', () => {
  it('density', () => {
    render(strip({ density: 'compact' }));
    expect(screen.getByTestId('strip-tab-0')).toHaveStyle({ minHeight: `${COMPACT_TAB.minHeight}px`, paddingTop: '2px', paddingBottom: '2px' });
  });

  it('indicatorColor', () => {
    render(strip({ indicatorColor: 'rgb(1, 2, 3)' }));
    expect(screen.getByTestId('strip-tab-0').lastElementChild).toHaveStyle({ backgroundColor: 'rgb(1, 2, 3)' });
  });

  it('fullWidth', () => {
    const { rerender } = render(strip());
    expect(screen.getByTestId('strip-list')).not.toHaveStyle({ width: '100%' });
    rerender(strip({ fullWidth: true }));
    expect(screen.getByTestId('strip-list')).toHaveStyle({ width: '100%' });
  });

  it('disabled dims the whole strip', () => {
    render(strip({ disabled: true }));
    expect(screen.getByTestId('strip-list')).toHaveStyle({ opacity: String(DISABLED_STRIP_OPACITY) });
  });

  it('icon', () => {
    render(strip({ items: [{ id: 'a', label: 'Itens', icon: '*', content: null }] }));
    expect(screen.getByTestId('strip-tab-0')).toHaveTextContent('*Itens');
  });

  it('ref is the root', () => {
    const ref = React.createRef<View>();
    render(<Tabs ref={ref} closeTabLabel="Fechar" value="a" onChange={() => {}} items={items} dataTestId="strip" />);
    expect(ref.current).toBe(screen.getByTestId('strip'));
  });
});

describe('Tabs (native): acting', () => {
  it('selects nothing by key on a tab switched off while it had the focus', () => {
    const onChange = vi.fn();
    const { rerender } = render(strip({ onChange }));
    act(() => screen.getByTestId('strip-tab-1').focus());
    rerender(strip({ onChange, items: items.map((item) => ({ ...item, disabled: item.id === 'b' })) }));
    fireEvent.keyDown(screen.getByTestId('strip-tab-1'), { key: ' ' });
    expect(onChange).not.toHaveBeenCalled();
  });

  it('gives the small close button a 40dp touch target', () => {
    render(strip({ items: [{ id: 'a', label: 'Itens', content: null, closable: true }] }));
    expect((pressables.get('Fechar') as PressableProps).hitSlop).toBe(10);
  });

  it('closes through the accessibility action a screen reader offers', () => {
    const onTabClose = vi.fn();
    const closable = items.map((item) => ({ ...item, closable: item.id === 'b' }));
    const { rerender } = render(strip({ items: closable, onTabClose }));
    const props = pressables.get('strip-tab-1') as PressableProps;
    expect(props.accessibilityActions).toEqual([{ name: 'close', label: 'Fechar' }]);
    type ActionEvent = Parameters<NonNullable<PressableProps['onAccessibilityAction']>>[0];
    props.onAccessibilityAction?.({ nativeEvent: { actionName: 'activate' } } as ActionEvent);
    expect(onTabClose).not.toHaveBeenCalled();
    props.onAccessibilityAction?.({ nativeEvent: { actionName: 'close' } } as ActionEvent);
    expect(onTabClose).toHaveBeenCalledExactlyOnceWith('b');
    expect((pressables.get('strip-tab-0') as PressableProps).accessibilityActions).toBeUndefined();

    rerender(strip({ items: closable, onTabClose, disabled: true }));
    expect((pressables.get('strip-tab-1') as PressableProps).accessibilityActions).toBeUndefined();
  });
});
