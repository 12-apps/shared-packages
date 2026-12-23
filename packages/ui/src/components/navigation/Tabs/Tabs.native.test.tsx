import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Animated, Text, type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollView } from 'react-native';
import { describe, expect, it, vi } from 'vitest';

import { TAB_SIZES } from './Tabs.metrics';
import { Tabs } from './Tabs.native';
import { closeLook, countLook, tabsPaint, type TabsPaintArgs } from './Tabs.paint.native';
import type { TabItem, TabsProps } from './Tabs.types.native';
import { revealOffset, useRevealSelected } from './use-reveal-selected.native';
import { alpha } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Text as UiText } from '../../typography/Text/Text.native';
import { tintOf } from '../../../tokens/declared-role';

const items: TabItem[] = [
  { id: 'a', label: 'Itens', content: <Text>corpo a</Text>, count: { value: 2 } },
  { id: 'b', label: 'Pagamento', content: 'corpo b' },
  { id: 'c', label: 'Conversa', content: <Text>corpo c</Text>, disabled: true },
  { id: 'd', label: 'Notas', content: <Text>corpo d</Text> },
];

const renderTabs = (props: Partial<TabsProps> = {}) => {
  const onChange = vi.fn();
  const view = render(<Tabs closeTabLabel="Fechar" value="a" onChange={onChange} items={items} {...props} />);
  return { onChange, ...view };
};

/** A strip that holds its own selection, as a host does. */
function Controlled({ start = 'a', onChange, ...props }: Partial<TabsProps> & { start?: string | false }) {
  const [value, setValue] = React.useState<string | false>(start);
  return (
    <Tabs
      closeTabLabel="Fechar"
      items={items}
      {...props}
      value={value}
      onChange={(event, id) => {
        onChange?.(event, id);
        setValue(id);
      }}
    />
  );
}

const tab = (name: string | RegExp): HTMLElement => screen.getByRole('tab', { name });

/** Focus through the prototype inside `act`: the flakiness lint flags `.focus()` (as SectionNav's tests do). */
async function focusOn(element: HTMLElement): Promise<void> {
  await act(async () => {
    HTMLElement.prototype.focus.call(element);
  });
}

describe('Tabs (native): semantics and test ids', () => {
  it('draws a tablist of tabs, the selected one said, and its panel', () => {
    renderTabs({ dataTestId: 'strip' });
    expect(screen.getByRole('tablist')).toBe(screen.getByTestId('strip-list'));
    expect(screen.getAllByRole('tab').map((el) => el.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false', 'false']);
    expect(tab('Itens 2')).toBe(screen.getByTestId('strip-tab-0'));
    expect(tab('Itens 2')).toHaveAttribute('aria-controls', 'tabpanel-a');
    const panel = screen.getByRole('tabpanel');
    expect(panel).toBe(screen.getByTestId('strip-panel-0'));
    expect(panel).toHaveAttribute('id', 'tabpanel-a');
    expect(panel).toHaveAttribute('aria-labelledby', 'tab-a');
    expect(panel).toHaveTextContent('corpo a');
  });

  it('answers to tabs when it is given no test id, and to testID', () => {
    const { unmount } = renderTabs();
    expect(screen.getByTestId('tabs-tab-1')).toBeTruthy();
    unmount();
    renderTabs({ testID: 'rn' });
    expect(screen.getByTestId('rn')).toBeTruthy();
  });

  it('puts style on the root', () => {
    renderTabs({ dataTestId: 'strip', style: { marginTop: 7 } });
    expect(getComputedStyle(screen.getByTestId('strip')).marginTop).toBe('7px');
  });

  it('draws an empty strip for no items', async () => {
    renderTabs({ items: [] });
    expect(screen.queryAllByRole('tab')).toHaveLength(0);
    await waitFor(() => expect(screen.queryByRole('tabpanel')).toBeNull());
  });
});

describe('Tabs (native): selecting', () => {
  it('reports a press on another tab with its event and id, and shows its panel', () => {
    const onChange = vi.fn();
    render(<Controlled onChange={onChange} />);
    fireEvent.click(tab('Pagamento'));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange.mock.calls[0]![0]).toBeTruthy();
    expect(onChange.mock.calls[0]![1]).toBe('b');
    expect(tab('Pagamento')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveTextContent('corpo b');
  });

  it('says nothing for the tab already selected', () => {
    const { onChange } = renderTabs();
    fireEvent.click(tab('Itens 2'));
    expect(onChange).not.toHaveBeenCalled();
  });

  it.each([false, 'gone'] as const)('selects none for value=%s, and any tab can then be pressed', async (value) => {
    const { onChange } = renderTabs({ value });
    expect(screen.queryAllByRole('tab', { selected: true })).toHaveLength(0);
    expect(screen.getAllByRole('tab', { selected: false })).toHaveLength(4);
    await waitFor(() => expect(screen.queryByRole('tabpanel')).toBeNull());
    fireEvent.click(tab('Itens 2'));
    expect(onChange).toHaveBeenCalledWith(expect.anything(), 'a');
  });

  it('does not report a disabled tab, nor any tab of a disabled strip', () => {
    const { onChange, unmount } = renderTabs();
    expect(tab('Conversa')).toHaveAttribute('aria-disabled', 'true');
    fireEvent.click(tab('Conversa'));
    expect(onChange).not.toHaveBeenCalled();
    unmount();
    const strip = renderTabs({ disabled: true });
    fireEvent.click(tab('Pagamento'));
    expect(strip.onChange).not.toHaveBeenCalled();
    expect(tab('Pagamento')).toHaveAttribute('aria-disabled', 'true');
  });
});

describe('Tabs (native): keyboard under react-native-web', () => {
  const press = (key: string): void => {
    fireEvent.keyDown(document.activeElement!, { key });
  };

  it('has one tab stop: the selected tab, else the first that is on', () => {
    const { unmount } = renderTabs({ value: 'b' });
    expect(screen.getAllByRole('tab').map((el) => el.getAttribute('tabindex'))).toEqual(['-1', '0', '-1', '-1']);
    unmount();
    renderTabs({ value: false });
    expect(tab('Itens 2')).toHaveAttribute('tabindex', '0');
  });

  it('moves the focus with the arrows, Home and End, over a disabled tab and round the ends', async () => {
    renderTabs();
    await focusOn(tab('Itens 2'));
    press('ArrowRight');
    await waitFor(() => expect(tab('Pagamento')).toHaveFocus());
    press('ArrowRight');
    await waitFor(() => expect(tab('Notas')).toHaveFocus());
    press('ArrowRight');
    await waitFor(() => expect(tab('Itens 2')).toHaveFocus());
    press('ArrowLeft');
    await waitFor(() => expect(tab('Notas')).toHaveFocus());
    press('Home');
    await waitFor(() => expect(tab('Itens 2')).toHaveFocus());
    press('End');
    await waitFor(() => expect(tab('Notas')).toHaveFocus());
  });

  it('uses the up and down arrows on a vertical strip', async () => {
    renderTabs({ orientation: 'vertical' });
    await focusOn(tab('Itens 2'));
    press('ArrowRight');
    await waitFor(() => expect(tab('Itens 2')).toHaveFocus());
    press('ArrowDown');
    await waitFor(() => expect(tab('Pagamento')).toHaveFocus());
  });

  it.each([' ', 'Enter'])('selects the focused tab once with "%s"', async (key) => {
    const { onChange } = renderTabs();
    await focusOn(tab('Pagamento'));
    press(key);
    fireEvent.keyUp(document.activeElement!, { key });
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith(expect.anything(), 'b');
  });

  it('reports the focus entering and leaving the strip', async () => {
    const onFocus = vi.fn();
    const onBlur = vi.fn();
    renderTabs({ onFocus, onBlur });
    await focusOn(tab('Pagamento'));
    expect(onFocus).toHaveBeenCalledTimes(1);
    act(() => tab('Pagamento').blur());
    expect(onBlur).toHaveBeenCalledTimes(1);
  });
});

describe('Tabs (native): closing', () => {
  const closable: TabItem[] = [items[0]!, { ...items[1]!, closable: true }];

  it('closes a tab without selecting it', () => {
    const onTabClose = vi.fn();
    const { onChange } = renderTabs({ items: closable, onTabClose });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onTabClose).toHaveBeenCalledTimes(1);
    expect(onTabClose).toHaveBeenCalledWith('b');
    expect(onChange).not.toHaveBeenCalled();
  });

  // The close itself is the browser's click on a real `<button>`; the native story presses it.
  it.each([' ', 'Enter'])('does not select the tab with "%s" on its close button', async (key) => {
    const { onChange } = renderTabs({ items: closable });
    const button = screen.getByRole('button', { name: 'Fechar' });
    await focusOn(button);
    fireEvent.keyDown(button, { key });
    fireEvent.keyUp(button, { key });
    expect(button.tagName).toBe('BUTTON');
    expect(onChange).not.toHaveBeenCalled();
  });

  it('closes nothing in a disabled strip', () => {
    const onTabClose = vi.fn();
    renderTabs({ items: closable, onTabClose, disabled: true });
    fireEvent.click(screen.getByRole('button', { name: 'Fechar' }));
    expect(onTabClose).not.toHaveBeenCalled();
  });
});

describe('Tabs (native): badges', () => {
  it.each([
    [5, '5'],
    [120, '99+'],
    ['novo', 'novo'],
  ])('draws the badge %s as %s', (badge, text) => {
    renderTabs({ items: [{ id: 'a', label: 'Itens', content: null, badge }] });
    expect(screen.getByText(text)).toBeTruthy();
  });

  it('draws no badge for zero', () => {
    renderTabs({ items: [{ id: 'a', label: 'Itens', content: null, badge: 0 }] });
    expect(tab('Itens')).toHaveTextContent(/^Itens$/);
  });
});

describe('Tabs (native): panels', () => {
  it('keeps the other panels mounted and hidden with persistContent', () => {
    renderTabs({ persistContent: true, dataTestId: 'strip' });
    expect(getComputedStyle(screen.getByTestId('strip-panel-1')).display).toBe('none');
    expect(getComputedStyle(screen.getByTestId('strip-panel-0')).display).not.toBe('none');
  });

  it('shows a spinner while loading, or the placeholder it is given', async () => {
    const { unmount } = renderTabs({ loading: true });
    expect(screen.getByRole('progressbar')).toBeTruthy();
    await waitFor(() => expect(screen.queryByText('corpo a')).toBeNull());
    unmount();
    renderTabs({ loading: true, loadingComponent: <Text>carregando</Text> });
    expect(screen.getByText('carregando')).toBeTruthy();
    await waitFor(() => expect(screen.queryByRole('progressbar')).toBeNull());
  });

  // A device throws on text that is not in a `Text`; react-native-web only logs it.
  it.each([
    ['content', { items: [{ id: 'a', label: 'Itens', content: 'texto solto' }] }],
    ['a loading placeholder', { loading: true, loadingComponent: 'texto solto' }],
  ] as const)('puts bare text given as %s in its own text element', (_name, props) => {
    renderTabs(props as Partial<TabsProps>);
    const panel = screen.getByRole('tabpanel');
    const text = screen.getByText('texto solto');
    expect(text).not.toBe(panel);
    expect(text.parentElement).toBe(panel);
  });

  it('gives every panel tabPanelProps.style', () => {
    renderTabs({ tabPanelProps: { style: { paddingTop: 9 } } });
    expect(getComputedStyle(screen.getByRole('tabpanel')).paddingTop).toBe('9px');
  });

  // react-native-web writes `opacity: 1` on an `Animated.View` in jsdom, so the
  // fade is read where it is asked for, and the panel at its end.
  it('fades the content in over animationDuration, and only when it is asked to', async () => {
    const timing = vi.spyOn(Animated, 'timing');
    const { unmount } = renderTabs();
    expect(timing).not.toHaveBeenCalled();
    unmount();
    renderTabs({ animateContent: true, animationDuration: 20 });
    expect(timing).toHaveBeenCalledExactlyOnceWith(expect.anything(), expect.objectContaining({ toValue: 1, duration: 20 }));
    await vi.waitFor(() => expect(getComputedStyle(screen.getByRole('tabpanel')).opacity).toBe('1'));
    timing.mockRestore();
  });

  it('compact with no content draws no panel, and names none', async () => {
    renderTabs({ density: 'compact', items: [{ id: 'a', label: 'Itens', content: null }] });
    await waitFor(() => expect(screen.queryByRole('tabpanel')).toBeNull());
    expect(tab('Itens')).not.toHaveAttribute('aria-controls');
  });
});

describe('tabsPaint', () => {
  const theme = createUiTheme({ mode: 'light' });
  const paint = (over: Partial<TabsPaintArgs> = {}) =>
    tabsPaint(theme, {
      variant: 'default',
      size: 'md',
      density: 'normal',
      color: 'primary',
      orientation: 'horizontal',
      scrollable: false,
      centered: false,
      viewportWidth: undefined,
      ...over,
    });
  const off = { selected: false, disabled: false, pressed: false };
  const on = { ...off, selected: true };

  it.each(['default', 'pills', 'underline', 'enclosed'] as const)('compact %s: 30 tall, 2 above and below, whatever the size', (variant) => {
    expect(paint({ variant, density: 'compact', size: 'lg' }).tab(off)).toMatchObject({ minHeight: 30, paddingVertical: 2 });
  });

  it('sizes the tab and its label', () => {
    expect(paint({ size: 'lg' }).tab(off).minHeight).toBe(TAB_SIZES.lg.minHeight);
    expect(paint({ size: 'sm' }).label(off).fontSize).toBe(TAB_SIZES.sm.fontSize);
    expect(paint().tab(off).minHeight).toBe(48);
  });

  it('inks the label by state and variant', () => {
    const { palette } = theme;
    expect(paint().label(off).color).toBe(palette.text.secondary);
    expect(paint({ color: 'secondary' }).label(on).color).toBe(palette.secondary.main);
    expect(paint().label({ ...off, disabled: true }).color).toBe(palette.text.disabled);
    expect(paint({ variant: 'pills' }).label(on).color).toBe(palette.primary.contrastText);
    expect(paint({ variant: 'underline', color: 'secondary' }).label(on)).toMatchObject({ color: palette.primary.main, fontWeight: 600 });
  });

  it('grounds the selected pill, and washes a pressed one', () => {
    const pills = paint({ variant: 'pills' });
    expect(pills.tab(on).backgroundColor).toBe(theme.palette.primary.main);
    expect(pills.tab({ ...on, pressed: true }).backgroundColor).toBe(theme.palette.primary.dark);
    expect(pills.tab({ ...off, pressed: true }).backgroundColor).toBe(alpha(tintOf(theme.palette.primary), 0.08));
    expect(pills.indicator).toBeNull();
  });

  it('puts the bar under a horizontal tab, beside a vertical one, in the colour it is given', () => {
    expect(paint({ variant: 'underline', indicatorColor: '#123456' }).indicator).toMatchObject({ height: 2, left: 0, backgroundColor: '#123456' });
    expect(paint({ orientation: 'vertical' }).indicator).toMatchObject({ width: 2, top: 0 });
  });

  it('rules only the variants the web rules', () => {
    expect(paint({ showDividers: true }).divider).not.toBeNull();
    expect(paint({ showDividers: true, variant: 'pills' }).divider).toBeNull();
    expect(paint().divider).toBeNull();
  });

  it('keeps a scrolling tab inside a narrow strip, and lets a fixed one shrink', () => {
    expect(paint({ scrollable: true, viewportWidth: 288 }).tab(off)).toMatchObject({ maxWidth: 288, flexShrink: 0 });
    expect(paint().tab(off)).toMatchObject({ maxWidth: 360, flexShrink: 1 });
  });

  it('tones each count', () => {
    const { palette } = theme;
    expect(countLook(theme, 'neutral').ink).toBe(palette.text.secondary);
    expect(countLook(theme, 'neutral').ground).not.toBe(countLook(theme, 'warning').ground);
    expect(countLook(theme, 'danger')).toEqual({ ground: palette.danger.main, ink: palette.danger.contrastText });
  });

  it('keeps the close glyph grey, red when pressed, and in the ink of a selected pill', () => {
    const { palette } = theme;
    expect(closeLook(theme, false, false)).toEqual({ ground: 'transparent', ink: palette.action.active });
    expect(closeLook(theme, false, true)).toEqual({ ground: alpha(palette.danger.main, 0.1), ink: palette.danger.main });
    expect(closeLook(theme, true, true).ink).toBe(palette.primary.contrastText);
  });
});

describe('revealing the selected tab', () => {
  it.each([
    ['already in view', { start: 40, length: 50 }, 0, 200, null],
    ['past the right edge', { start: 300, length: 80 }, 0, 200, 180],
    ['past the left edge', { start: 40, length: 80 }, 100, 200, 40],
    ['wider than the strip', { start: 60, length: 400 }, 0, 200, 60],
  ])('%s', (_name, span, offset, viewport, expected) => {
    expect(revealOffset(span, offset, viewport)).toBe(expected);
  });

  const layout = (x: number, width: number) => ({ nativeEvent: { layout: { x, y: 0, width, height: 48 } } }) as LayoutChangeEvent;
  const setup = (value: string | false, enabled = true) => {
    const scrollTo = vi.fn();
    const hook = renderHook((props: { value: string | false }) => useRevealSelected({ enabled, vertical: false, ...props }), {
      initialProps: { value },
    });
    hook.result.current.scrollRef.current = { scrollTo } as unknown as ScrollView;
    act(() => {
      hook.result.current.onTabLayout('a', layout(0, 100));
      hook.result.current.onTabLayout('b', layout(100, 100));
      hook.result.current.onTabLayout('z', layout(600, 100));
      hook.result.current.onViewportLayout(layout(0, 300));
    });
    return { scrollTo, ...hook };
  };

  it('scrolls at once on the first layout, then animates when the selection moves', () => {
    const { scrollTo, rerender } = setup('z');
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ x: 400, animated: false });
    rerender({ value: 'a' });
    expect(scrollTo).toHaveBeenLastCalledWith({ x: 0, animated: true });
  });

  it('stays put when nothing is selected, when the tab is in view, and when it does not scroll', () => {
    expect(setup(false).scrollTo).not.toHaveBeenCalled();
    expect(setup('gone').scrollTo).not.toHaveBeenCalled();
    expect(setup('b').scrollTo).not.toHaveBeenCalled();
    expect(setup('z', false).scrollTo).not.toHaveBeenCalled();
  });

  it('never pulls a swiped strip back, but reveals a tab the swipe left behind', () => {
    const { scrollTo, result, rerender } = setup('a');
    act(() => result.current.onScroll({ nativeEvent: { contentOffset: { x: 400, y: 0 } } } as NativeSyntheticEvent<NativeScrollEvent>));
    rerender({ value: 'a' });
    expect(scrollTo).not.toHaveBeenCalled();
    rerender({ value: 'b' });
    expect(scrollTo).toHaveBeenCalledExactlyOnceWith({ x: 100, animated: true });
  });
});

/** As a chip's slot (FUT-8028): on the web the icon inherits the pill's ink. */
describe('an icon in a tab', () => {
  const { primary, text } = createUiTheme().palette;
  const dom = (color: string): string => {
    const probe = document.createElement('i');
    probe.style.color = color;
    return probe.style.color;
  };
  const icon = <UiText testID="tab-icon">*</UiText>;

  it.each([
    ['a', primary.contrastText],
    ['b', text.primary],
  ])('on the pill strip with %s selected writes in the ink of its own ground', (value, ink) => {
    renderTabs({ variant: 'pills', value, items: [{ id: 'a', label: 'Itens', icon, content: 'a' }, { id: 'b', label: 'Notas', content: 'b' }] });
    expect(screen.getByTestId('tab-icon').style.color).toBe(dom(ink));
  });
});
