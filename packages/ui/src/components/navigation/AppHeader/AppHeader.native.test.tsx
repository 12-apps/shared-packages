import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text, TextInput } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';

import { AppHeader } from './AppHeader.native';
import type { AppHeaderProps } from './AppHeader.types.native';
import { RefreshScopeProvider, useScrollerRefresh } from '../../../platform/refresh-scope.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { blend, getContrastRatio } from '../../../tokens/color';
import { createUiTheme } from '../../../tokens/theme';
import { Button } from '../../form/Button/Button.native';

const theme = createUiTheme();
const insets = { top: 47, right: 12, bottom: 34, left: 10 };

/** `onLayout` under react-native-web reads one shared ResizeObserver and the offset box; jsdom supplies neither. */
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
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: 390 });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  act(() => layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver));
}
function setWindow(width: number): void {
  Object.defineProperty(document.documentElement, 'clientWidth', { configurable: true, value: width });
  act(() => {
    window.dispatchEvent(new Event('resize'));
  });
}

const show = (props: AppHeaderProps = {}, safeArea = insets) =>
  render(
    <SafeAreaInsetsContext.Provider value={safeArea}>
      <AppHeader {...props} />
    </SafeAreaInsetsContext.Provider>,
  );
const bar = (): HTMLElement => screen.getByTestId('app-header');
const content = (): HTMLElement => bar().firstElementChild as HTMLElement;
const row = (): HTMLElement => content().firstElementChild as HTMLElement;
/** Says whether a list written here would take the page's pull. */
function PullProbe(): React.JSX.Element {
  return <Text testID="pull">{useScrollerRefresh().refreshControl?.props.enabled ? 'takes the pull' : 'no pull'}</Text>;
}
const styleOf = (element: Element): CSSStyleDeclaration => window.getComputedStyle(element);

describe('AppHeader (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());
  afterEach(() => setWindow(0));

  it('is the banner, on the paper surface, with a bottom border', () => {
    show();
    expect(screen.getByRole('banner')).toBe(bar());
    expect(styleOf(bar()).backgroundColor).toBe('rgb(255, 255, 255)');
    expect(styleOf(bar()).borderBottomWidth).toBe('1px');
  });

  it('takes the dark paper from the theme', () => {
    render(
      <UiProvider theme={{ mode: 'dark' }}>
        <AppHeader />
      </UiProvider>,
    );
    expect(styleOf(bar()).backgroundColor).toBe('rgb(18, 18, 18)');
  });

  it('draws no border with divider={false}', () => {
    show({ divider: false });
    expect(styleOf(bar()).borderBottomWidth).not.toBe('1px');
  });

  it('is 64 high, and 52 when dense', () => {
    const { unmount } = show();
    expect(styleOf(row()).minHeight).toBe('64px');
    unmount();
    show({ dense: true });
    expect(styleOf(row()).minHeight).toBe('52px');
  });

  describe('its position', () => {
    it('sits in the flow by default, over the page, and pads no inset: its Screen does', () => {
      show();
      const style = styleOf(bar());
      expect(style.position).not.toBe('absolute');
      expect(Number(style.zIndex)).toBe(theme.zIndex.appBar);
      expect(style.paddingTop).not.toBe('47px');
      expect(screen.queryAllByTestId('app-header-spacer')).toHaveLength(0);
    });

    it('claims no layer when static', () => {
      show({ position: 'static' });
      expect(Number(styleOf(bar()).zIndex)).toBe(0);
    });

    it('is drawn over the top of its view when fixed, padding the insets inside its surface', () => {
      show({ position: 'fixed' });
      const style = styleOf(bar());
      expect(style.position).toBe('absolute');
      expect(style.top).toBe('0px');
      expect(style.left).toBe('0px');
      expect(style.right).toBe('0px');
      expect(Number(style.zIndex)).toBe(theme.zIndex.appBar);
      expect(style.paddingTop).toBe('47px');
      expect(style.paddingLeft).toBe('10px');
      expect(style.paddingRight).toBe('12px');
    });

    it('pads only the part of the inset its offset leaves', () => {
      const { unmount } = show({ position: 'fixed', offsetTop: 40 });
      expect(styleOf(bar()).top).toBe('40px');
      expect(styleOf(bar()).paddingTop).toBe('7px');
      unmount();
      show({ position: 'fixed', offsetTop: 60 });
      expect(styleOf(bar()).paddingTop).toBe('0px');
    });

    it('works with no SafeAreaProvider above', () => {
      render(<AppHeader position="fixed" />);
      expect(styleOf(bar()).paddingTop).toBe('0px');
    });

    it('keeps the room a fixed bar takes, at its measured height', async () => {
      show({ position: 'fixed' });
      const spacer = screen.getByTestId('app-header-spacer');
      expect(spacer).toHaveAttribute('aria-hidden', 'true');
      layOut(bar(), 112);
      await waitFor(() => expect(styleOf(spacer).height).toBe('112px'));
      layOut(bar(), 150);
      await waitFor(() => expect(styleOf(spacer).height).toBe('150px'));
    });

    it('knows its height already when it turns fixed', async () => {
      const { rerender } = render(<AppHeader />);
      layOut(bar(), 88);
      rerender(<AppHeader position="fixed" />);
      await waitFor(() => expect(styleOf(screen.getByTestId('app-header-spacer')).height).toBe('88px'));
    });

    it('keeps no room with disableSpacer', () => {
      show({ position: 'fixed', disableSpacer: true });
      expect(screen.queryAllByTestId('app-header-spacer')).toHaveLength(0);
    });
  });

  it.each([
    ['fixed', 'no pull'],
    ['static', 'takes the pull'],
    ['sticky', 'takes the pull'],
  ] as const)("a list in a %s bar: %s", (position, said) => {
    render(
      <RefreshScopeProvider value={{ live: true, refreshing: false, offsetTop: 0 }}>
        <AppHeader position={position} below={<PullProbe />} />
      </RefreshScopeProvider>,
    );
    expect(screen.getByTestId('pull')).toHaveTextContent(said);
  });

  it.each([
    ['static', 'in a page that refreshes', true],
    ['sticky', 'in a page that refreshes', true],
    ['static', 'in a plain page', false],
  ] as const)('keeps its content, typed words and focus through %s to fixed and back, %s', async (from, _where, refreshes) => {
    const at = (position: AppHeaderProps['position']) => (
      <RefreshScopeProvider value={refreshes ? { live: true, refreshing: false, offsetTop: 0 } : null}>
        <AppHeader position={position} below={<TextInput testID="search" />} />
      </RefreshScopeProvider>
    );
    const { rerender } = render(at(from));
    const field = screen.getByTestId<HTMLInputElement>('search');
    // Through the prototype, as in Tabs' tests: the flakiness lint crashes on `act(() => x.focus())`.
    act(() => HTMLElement.prototype.focus.call(field));
    fireEvent.change(field, { target: { value: 'pizza' } });
    for (const position of ['fixed', from] as const) {
      rerender(at(position));
      expect(screen.getByTestId('search')).toBe(field);
      expect(field).toHaveValue('pizza');
      await waitFor(() => expect(field).toHaveFocus());
    }
  });

  describe('its content', () => {
    it('stops at 1200 and centres', () => {
      show();
      expect(styleOf(content()).maxWidth).toBe('1200px');
      expect(styleOf(content()).alignSelf).toBe('center');
    });

    it.each([
      [720, '720px'],
      [0.5, '50%'],
      ['80%', '80%'],
      [0, '0px'],
    ] as const)('takes maxWidth %s as %s', (maxWidth, expected) => {
      show({ maxWidth });
      expect(styleOf(content()).maxWidth).toBe(expected);
    });

    it('has no cap with maxWidth="none"', () => {
      show({ maxWidth: 'none' });
      expect(styleOf(content()).maxWidth).not.toMatch(/\d/);
    });

    it("stops at the theme's own lg", () => {
      render(
        <UiProvider theme={{ breakpoints: { lg: 1000 } }}>
          <AppHeader />
        </UiProvider>,
      );
      expect(styleOf(content()).maxWidth).toBe('1000px');
    });

    it('opens its gutters and gaps from the md breakpoint', () => {
      setWindow(390);
      show();
      expect(styleOf(content()).paddingLeft).toBe('16px');
      expect(styleOf(row()).columnGap || styleOf(row()).gap).toBe('8px');
      setWindow(900);
      expect(styleOf(content()).paddingLeft).toBe('24px');
      expect(styleOf(row()).columnGap || styleOf(row()).gap).toBe('16px');
    });
  });

  describe('its slots', () => {
    it('lays leading, the identity, then the actions, and lets only the identity shrink', () => {
      show({
        leading: <Text testID="leading">voltar</Text>,
        children: <Text testID="identity">Bistrô</Text>,
        actions: <Text testID="action">sacola</Text>,
      });
      const [lead, identity, trailing] = Array.from(row().children) as HTMLElement[];
      expect(lead).toContainElement(screen.getByTestId('leading'));
      expect(identity).toContainElement(screen.getByTestId('identity'));
      expect(trailing).toContainElement(screen.getByTestId('action'));
      expect(styleOf(identity as Element).flexGrow).toBe('1');
      expect(styleOf(identity as Element).flexShrink).toBe('1');
      expect(styleOf(lead as Element).flexShrink).toBe('0');
      expect(styleOf(trailing as Element).flexShrink).toBe('0');
    });

    it('holds the actions in a navigation, each in a cell the bar centres', () => {
      show({
        actions: (
          <>
            <Button dataTestId="enter">Entrar</Button>
            <Button dataTestId="bag">Sacola</Button>
          </>
        ),
      });
      const nav = screen.getByRole('navigation');
      expect(nav).toBe(screen.getByTestId('app-header-actions'));
      expect(styleOf(nav).alignItems).toBe('center');
      expect(nav.children).toHaveLength(2);
      expect(nav.children[0]).toContainElement(screen.getByTestId('enter'));
      expect(nav.children[1]).toContainElement(screen.getByTestId('bag'));
    });

    it('draws words handed to any slot inside a Text', () => {
      show({ leading: 'Voltar', children: 'Bistrô', actions: 'Sair', below: 'Busca' });
      for (const word of ['Voltar', 'Bistrô', 'Sair', 'Busca']) {
        expect(screen.getByText(word).style.fontSize).toBe('16px');
      }
    });

    it('has no trailing column with neither meta nor actions', () => {
      show({ children: 'Bistrô' });
      expect(row().children).toHaveLength(1);
      expect(screen.queryAllByRole('navigation')).toHaveLength(0);
    });

    it('draws the note in 11px capitals that read at 4.5:1, over the actions', () => {
      show({ meta: 'versão 2', actions: 'Sair' });
      const meta = screen.getByTestId('app-header-meta');
      expect(meta).toHaveTextContent('versão 2');
      expect(meta.style.fontSize).toBe('11px');
      expect(meta.style.textTransform).toBe('uppercase');
      expect(meta.nextElementSibling).toBe(screen.getByTestId('app-header-actions'));
    });

    it.each(['light', 'dark'] as const)('keeps the %s note readable', (mode) => {
      const { palette } = createUiTheme({ mode });
      render(
        <UiProvider theme={{ mode }}>
          <AppHeader meta="homologação" />
        </UiProvider>,
      );
      const [r, g, b, a = '1'] = screen.getByTestId('app-header-meta').style.color.match(/[\d.]+/g) ?? [];
      const drawn = blend(palette.background.paper, `rgb(${r}, ${g}, ${b})`, Number(a));
      expect(getContrastRatio(drawn, palette.background.paper)).toBeGreaterThanOrEqual(4.5);
    });

    it('keeps an element given as the note', () => {
      show({ meta: <Text testID="tag">beta</Text> });
      expect(screen.getByTestId('app-header-meta')).toContainElement(screen.getByTestId('tag'));
    });

    it('draws the second row inside the same surface', () => {
      show({ below: <Text testID="search">busca</Text>, dataTestId: 'loja' });
      const below = screen.getByTestId('loja-below');
      expect(screen.getByTestId('loja')).toContainElement(below);
      expect(below).toContainElement(screen.getByTestId('search'));
      expect(styleOf(below).paddingBottom).toBe('12px');
    });
  });
});
