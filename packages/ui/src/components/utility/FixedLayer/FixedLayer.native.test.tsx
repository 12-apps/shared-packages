import { act, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { Text } from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';

import { createUiTheme } from '../../../tokens/theme';
import { FixedLayer } from './index.native';

/**
 * THE NATIVE `FixedLayer`: absolute at its view's edge, at `zIndex.appBar`,
 * padded by the edge's safe-area inset, reporting its height from `onLayout`.
 * `onLayout` under react-native-web is read from one shared ResizeObserver and
 * the element's offset box; jsdom lays nothing out, so both are supplied.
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
  Object.defineProperty(element, 'offsetWidth', { configurable: true, value: 390 });
  Object.defineProperty(element, 'offsetHeight', { configurable: true, value: height });
  act(() => {
    layout.notify?.([{ target: element } as unknown as ResizeObserverEntry], {} as ResizeObserver);
  });
}

const theme = createUiTheme();
const insets = { top: 47, right: 12, bottom: 34, left: 10 };

const styleOf = (id: string): CSSStyleDeclaration => window.getComputedStyle(screen.getByTestId(id));

describe('FixedLayer (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  it('sits absolute at the bottom of its view, across it, at zIndex.appBar', () => {
    render(
      <FixedLayer dataTestId="bar">
        <Text>Desfazer</Text>
      </FixedLayer>,
    );
    const style = styleOf('bar');
    expect(style.position).toBe('absolute');
    expect(style.bottom).toBe('0px');
    expect(style.left).toBe('0px');
    expect(style.right).toBe('0px');
    expect(Number(style.zIndex)).toBe(theme.zIndex.appBar);
    expect(Number(style.zIndex)).toBeLessThan(theme.zIndex.modal);
    expect(screen.getByText('Desfazer')).toBeTruthy();
  });

  it('sits at zIndex.modal when layer="modal", and in the same place with disablePortal', () => {
    render(
      <FixedLayer layer="modal" disablePortal dataTestId="bar">
        <Text>Instalar</Text>
      </FixedLayer>,
    );
    const style = styleOf('bar');
    expect(Number(style.zIndex)).toBe(theme.zIndex.modal);
    expect(style.position).toBe('absolute');
    expect(style.bottom).toBe('0px');
  });

  it('pads the bottom inset, and no side inset for the column', () => {
    render(
      <SafeAreaInsetsContext.Provider value={insets}>
        <FixedLayer dataTestId="bar">
          <Text>Desfazer</Text>
        </FixedLayer>
      </SafeAreaInsetsContext.Provider>,
    );
    const style = styleOf('bar');
    expect(style.paddingBottom).toBe('34px');
    expect(style.paddingTop).toBe('0px');
    expect(style.paddingLeft).toBe('0px');
  });

  it('holds the top edge with the top inset, and the side insets for the screen width', () => {
    render(
      <SafeAreaInsetsContext.Provider value={insets}>
        <FixedLayer edge="top" width="screen" dataTestId="bar">
          <Text>Aviso</Text>
        </FixedLayer>
      </SafeAreaInsetsContext.Provider>,
    );
    const style = styleOf('bar');
    expect(style.top).toBe('0px');
    expect(style.bottom).toBe('');
    expect(style.paddingTop).toBe('47px');
    expect(style.paddingLeft).toBe('10px');
    expect(style.paddingRight).toBe('12px');
  });

  it('pads nothing with no SafeAreaProvider above it', () => {
    render(
      <FixedLayer dataTestId="bar">
        <Text>Desfazer</Text>
      </FixedLayer>,
    );
    expect(styleOf('bar').paddingBottom).toBe('0px');
  });

  it('reports its height once per change from onLayout, and 0 when it goes', async () => {
    const onHeightChange = vi.fn();
    const { unmount } = render(
      <FixedLayer dataTestId="bar" onHeightChange={onHeightChange}>
        <Text>Desfazer</Text>
      </FixedLayer>,
    );
    layOut(screen.getByTestId('bar'), 56);
    await waitFor(() => expect(onHeightChange).toHaveBeenLastCalledWith(56));
    layOut(screen.getByTestId('bar'), 56);
    layOut(screen.getByTestId('bar'), 90);
    await waitFor(() => expect(onHeightChange).toHaveBeenLastCalledWith(90));
    expect(onHeightChange).toHaveBeenCalledTimes(2);
    unmount();
    expect(onHeightChange).toHaveBeenLastCalledWith(0);
  });

  it('reports nothing on unmount when it was never laid out', () => {
    const onHeightChange = vi.fn();
    const { unmount } = render(
      <SafeAreaInsetsContext.Provider value={insets}>
        <FixedLayer onHeightChange={onHeightChange}>
          <Text>Desfazer</Text>
        </FixedLayer>
      </SafeAreaInsetsContext.Provider>,
    );
    unmount();
    expect(onHeightChange).not.toHaveBeenCalled();
  });

  it('is a named region only when it has a label', () => {
    render(
      <FixedLayer dataTestId="bar" label="Desfazer o último pronto">
        <Text>Desfazer</Text>
      </FixedLayer>,
    );
    expect(screen.getByRole('region', { name: 'Desfazer o último pronto' })).toBe(screen.getByTestId('bar'));
  });
});

describe('FixedLayer surface (native, round 1)', () => {
  it('paints its surface under the padded safe-area strip, the colour a Box bg paints', () => {
    render(
      <SafeAreaInsetsContext.Provider value={insets}>
        <FixedLayer surface="paper" dataTestId="bar">
          <Text>Desfazer</Text>
        </FixedLayer>
      </SafeAreaInsetsContext.Provider>,
    );
    const style = styleOf('bar');
    expect(style.paddingBottom).toBe('34px');
    expect(style.backgroundColor).not.toBe('');
    expect(style.backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  });

  it('with no surface it paints nothing (a lone floating button)', () => {
    render(
      <FixedLayer dataTestId="bar">
        <Text>Desfazer</Text>
      </FixedLayer>,
    );
    expect(['', 'rgba(0, 0, 0, 0)', 'transparent']).toContain(styleOf('bar').backgroundColor);
  });
});

describe('FixedLayer margin (native)', () => {
  beforeAll(() => vi.stubGlobal('ResizeObserver', LayoutObserver));
  afterAll(() => vi.unstubAllGlobals());

  const card = (
    margin: number | undefined,
    onHeightChange?: (height: number) => void,
    edge?: 'bottom' | 'top',
  ): React.JSX.Element => (
    <SafeAreaInsetsContext.Provider value={insets}>
      <FixedLayer edge={edge} width="screen" margin={margin} onHeightChange={onHeightChange} dataTestId="card">
        <Text>Instalar</Text>
      </FixedLayer>
    </SafeAreaInsetsContext.Provider>
  );

  it('keeps the room and the insets outside the box, none inside', () => {
    render(card(1.5));
    const style = styleOf('card');
    expect([style.marginBottom, style.marginLeft, style.marginRight]).toEqual(['46px', '22px', '24px']);
    expect([style.paddingBottom, style.paddingLeft, style.paddingRight]).toEqual(['0px', '0px', '0px']);
    expect(style.marginTop).toBe('0px');
  });

  it('on the top edge the room and the inset are above it', () => {
    render(card(1.5, undefined, 'top'));
    const style = styleOf('card');
    expect([style.marginTop, style.marginBottom]).toEqual(['59px', '0px']);
    expect([style.paddingTop, style.paddingBottom]).toEqual(['0px', '0px']);
  });

  it.each(['bottom', 'top'] as const)('with none, the height over the %s inset is the box alone: the inset is in it', async (edge) => {
    const onHeightChange = vi.fn();
    render(card(undefined, onHeightChange, edge));
    layOut(screen.getByTestId('card'), 90);
    await waitFor(() => expect(onHeightChange).toHaveBeenCalled());
    expect(onHeightChange.mock.calls).toEqual([[90]]);
  });

  it('on the top edge it reports the top inset with the room', async () => {
    const onHeightChange = vi.fn();
    render(card(1.5, onHeightChange, 'top'));
    layOut(screen.getByTestId('card'), 56);
    await waitFor(() => expect(onHeightChange).toHaveBeenLastCalledWith(56 + 59));
  });

  it('none keeps the insets inside, with no margin', () => {
    render(card(undefined));
    const style = styleOf('card');
    expect([style.marginBottom, style.marginLeft, style.marginRight]).toEqual(['0px', '0px', '0px']);
    expect([style.paddingBottom, style.paddingLeft, style.paddingRight]).toEqual(['34px', '10px', '12px']);
  });

  it('reports what it covers from the edge, again when only the margin changes', async () => {
    const onHeightChange = vi.fn();
    const { rerender } = render(card(1.5, onHeightChange));
    layOut(screen.getByTestId('card'), 56);
    await waitFor(() => expect(onHeightChange).toHaveBeenLastCalledWith(56 + 46));
    rerender(card(2, onHeightChange));
    await waitFor(() => expect(onHeightChange).toHaveBeenLastCalledWith(56 + 50));
    expect(onHeightChange).toHaveBeenCalledTimes(2);
  });
});
