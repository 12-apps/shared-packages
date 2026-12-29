import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { Platform, type ScrollViewProps } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ToastCard, ToastLayer } from './index.native';

/** Recorded: react-native-web lays nothing out in jsdom, and has no keyboard for `keyboardShouldPersistTaps` to act on. */
const scrollView = vi.hoisted(() => vi.fn<(props: ScrollViewProps) => void>());
const window = vi.hoisted(() => ({ width: 320, height: 480, scale: 1, fontScale: 1 }));
vi.mock('react-native', async (load) => {
  const real = await load<typeof import('react-native')>();
  const ReactActual = await import('react');
  const ScrollView = (props: ScrollViewProps) => {
    scrollView(props);
    return ReactActual.createElement(real.ScrollView, props);
  };
  return { ...real, ScrollView, useWindowDimensions: () => window };
});

const noop = (): void => undefined;
const card = (actions: string[] = [], dismissible = true): React.JSX.Element => (
  <ToastCard title="Erro" message="Sem internet" severity="error" actions={actions.map((label) => ({ label }))} dismissible={dismissible} dismissLabel="Fechar" onAction={noop} onClose={noop} />
);
const words = (): HTMLElement => screen.getByTestId('toast-words');
const room = (): string => getComputedStyle(words()).maxHeight;
const textOf = (height: number): void => act(() => scrollView.mock.lastCall?.[0].onContentSizeChange?.(250, height));

describe('a card on a screen too short for it (native)', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    Object.assign(window, { height: 480, fontScale: 1 });
  });

  // 24 of the layer's gaps, 28 of the card's, and 48 for each button; two lines are 40.
  it.each([
    [480, 1, [], false, 428],
    [480, 1, [], true, 380],
    [480, 1, ['Desfazer', 'Abrir'], true, 284],
    [480, 2, ['Desfazer', 'Abrir'], true, 140],
    [180, 2, ['Desfazer', 'Abrir'], true, 80],
  ])('in %i at text x%i with %j and a close: %s, its sentence has %i', (height, fontScale, actions, dismissible, left) => {
    Object.assign(window, { height, fontScale });
    render(card(actions, dismissible));
    expect(room()).toBe(`${left}px`);
  });

  it('counts out the bar the layer clears at the bottom, and nothing at the top', () => {
    const { unmount } = render(<ToastLayer edge="bottom" offset={56}>{card()}</ToastLayer>);
    expect(room()).toBe('324px');
    unmount();
    render(<ToastLayer offset={56}>{card()}</ToastLayer>);
    expect(room()).toBe('380px');
  });

  it('counts out the notch and the home bar', () => {
    render(
      <SafeAreaInsetsContext.Provider value={{ top: 47, right: 0, bottom: 34, left: 0 }}>
        <ToastLayer>{card()}</ToastLayer>
      </SafeAreaInsetsContext.Provider>,
    );
    expect(room()).toBe('299px');
  });

  it('has its sentence as wide as its words, scrolled in a page that scrolls too', () => {
    render(card());
    expect(getComputedStyle(words()).flexGrow).toBe('0');
    expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ nestedScrollEnabled: true }));
  });

  it('keeps room beside its text for a letter that leans out, and the text where it was', () => {
    render(card());
    const inside = getComputedStyle(words().firstElementChild as HTMLElement);
    const box = getComputedStyle(words());
    expect([inside.paddingLeft, inside.paddingRight, box.marginLeft, box.marginRight]).toEqual(['4px', '4px', '-4px', '-4px']);
  });

  it('has its sentence named, scrolled and reached by a keyboard only while it does not fit', () => {
    render(card());
    textOf(380);
    expect(words()).not.toHaveAttribute('tabindex');
    expect(screen.queryAllByRole('group')).toHaveLength(0);
    expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ scrollEnabled: false }));
    textOf(381);
    expect(screen.getByRole('group', { name: 'Erro. Sem internet' })).toBe(words());
    expect(words()).toHaveAttribute('tabindex', '0');
    expect(scrollView).toHaveBeenLastCalledWith(expect.objectContaining({ scrollEnabled: true }));
  });

  it('is named on a device too, where a scroller reads no aria prop, and never keeps a tap', () => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('android');
    render(card());
    textOf(381);
    expect(scrollView).toHaveBeenLastCalledWith(
      expect.objectContaining({ accessibilityLabel: 'Erro. Sem internet', keyboardShouldPersistTaps: 'always' }),
    );
  });
});
