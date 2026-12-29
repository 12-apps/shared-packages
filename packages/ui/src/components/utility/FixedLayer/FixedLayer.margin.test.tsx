import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { APP_BOTTOM_INSET_VAR, fixedLayerStyle, safeAreaRulerStyle } from './FixedLayer';
import { FIXED_LAYER_ROOM_VAR, FixedLayer } from './index';

/** `margin`: room OUTSIDE the box, where the page shows and takes the taps. The browser half is `FixedLayer.test.stories.tsx`. */
const placed = { edge: 'bottom', box: null, zIndex: 1100 } as const;

afterEach(() => {
  vi.restoreAllMocks();
});

describe('FixedLayer margin (web)', () => {
  it('across the screen: the room and the safe-area insets are outside the box, none inside', () => {
    const style = fixedLayerStyle({ ...placed, margin: '12px' });
    expect(style).toMatchObject({
      bottom: 0,
      left: 0,
      right: 0,
      marginBottom: 'calc(12px + env(safe-area-inset-bottom, 0px))',
      marginLeft: 'calc(12px + env(safe-area-inset-left, 0px))',
      marginRight: 'calc(12px + env(safe-area-inset-right, 0px))',
    });
    expect(Object.keys(style).filter((key) => key.startsWith('padding'))).toEqual([]);
    expect(style).not.toHaveProperty('marginTop');
  });

  it('on the top edge the room is above it', () => {
    const style = fixedLayerStyle({ ...placed, edge: 'top', margin: '12px' });
    expect(style.marginTop).toBe('calc(12px + env(safe-area-inset-top, 0px))');
    expect(style).not.toHaveProperty('marginBottom');
  });

  it('in a column it is narrower by both sides and stands off the docked bar', () => {
    const style = fixedLayerStyle({ ...placed, box: { left: 100, width: 300 }, clearance: '60px', margin: '12px' });
    expect(style).toMatchObject({ left: 100, width: 276, marginLeft: '12px', marginRight: '12px', bottom: '60px' });
    expect(style.marginBottom).toBe('calc(12px + max(0px, calc(env(safe-area-inset-bottom, 0px) - 60px)))');
  });

  it.each([null, { left: 100, width: 300 }])('none and an empty one place it as before (box %j)', (box) => {
    const none = fixedLayerStyle({ ...placed, box });
    expect(fixedLayerStyle({ ...placed, box, margin: '' })).toEqual(none);
    expect(Object.keys(none).filter((key) => key.startsWith('margin'))).toEqual([]);
    expect(none.paddingBottom).toBe('env(safe-area-inset-bottom, 0px)');
  });

  it.each([
    { edge: 'bottom', heldMargin: 'marginBottom' },
    { edge: 'top', heldMargin: 'marginTop' },
  ] as const)('is read in spacing units, and the height it reports includes the held $edge', ({ edge, heldMargin }) => {
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(DOMRect.fromRect({ width: 300, height: 80 }));
    const computed = window.getComputedStyle.bind(window);
    // jsdom drops `calc()` over `env()`: the layer answers the px a browser computes.
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const style = computed(element);
      if (element.getAttribute('data-testid') !== 'card') return style;
      return new Proxy(style, {
        get: (target, key) => (key === heldMargin ? '12px' : (Reflect.get(target, key) as unknown)),
      });
    });
    const onHeightChange = vi.fn();
    render(
      <ThemeProvider theme={createTheme()}>
        <div><FixedLayer edge={edge} margin={1.5} onHeightChange={onHeightChange} dataTestId="card">Instalar</FixedLayer></div>
      </ThemeProvider>,
    );
    expect(screen.getByTestId('card').style.marginLeft).toBe('12px');
    expect(onHeightChange).toHaveBeenLastCalledWith(92);
    expect(document.documentElement.style.getPropertyValue(FIXED_LAYER_ROOM_VAR[edge])).toBe('92px');
  });
});

describe('the safe-area inset changing while the layer shows (web)', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  /** Stands in for the browser's observer; lists each one made, with what it watches. `FixedLayer.test.stories.tsx` changes a real inset. */
  const stubObservers = (): { notify: () => void; watched: Element[] }[] => {
    const observers: { notify: () => void; watched: Element[] }[] = [];
    class WatchList {
      private readonly entry: (typeof observers)[number];
      constructor(notify: ResizeObserverCallback) {
        this.entry = { notify: () => notify([], this as unknown as ResizeObserver), watched: [] };
        observers.push(this.entry);
      }
      observe(element: Element): void {
        this.entry.watched.push(element);
      }
      unobserve(): void {}
      disconnect(): void {
        this.entry.watched = [];
      }
    }
    vi.stubGlobal('ResizeObserver', WatchList);
    return observers;
  };

  it.each(['bottom', 'top'] as const)('the ruler is as tall as the %s inset, unseen and out of the flow', (edge) => {
    expect(safeAreaRulerStyle(edge)).toEqual({
      position: 'absolute',
      [edge]: 0,
      width: 0,
      height: `env(safe-area-inset-${edge}, 0px)`,
      visibility: 'hidden',
    });
  });

  it('reports again when the ruler resizes, once per height, and draws nothing again', () => {
    const made = stubObservers();
    const box = { height: 80 };
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(() => DOMRect.fromRect({ width: 300, height: box.height }));
    const onHeightChange = vi.fn();
    const drawn = vi.fn();
    render(
      <ThemeProvider theme={createTheme()}>
        <React.Profiler id="layer" onRender={drawn}>
          <FixedLayer width="screen" onHeightChange={onHeightChange} dataTestId="card">Instalar</FixedLayer>
        </React.Profiler>
      </ThemeProvider>,
    );
    const ruler = screen.getByTestId('card').querySelector('[data-fixed-layer-ruler]');
    const onRuler = made.filter(({ watched }) => ruler !== null && watched.includes(ruler));
    // The layer too: its content can grow with no render of its own.
    expect(onRuler.map(({ watched }) => watched)).toContainEqual([screen.getByTestId('card'), ruler]);
    const renders = drawn.mock.calls.length;

    onRuler.forEach(({ notify }) => notify());
    expect(onHeightChange).toHaveBeenCalledTimes(1);
    box.height = 114;
    onRuler.forEach(({ notify }) => notify());
    expect(onHeightChange).toHaveBeenLastCalledWith(114);
    expect(onHeightChange).toHaveBeenCalledTimes(2);
    expect(document.documentElement.style.getPropertyValue(FIXED_LAYER_ROOM_VAR.bottom)).toBe('114px');
    expect(drawn).toHaveBeenCalledTimes(renders);
  });

  it('stands on the docked bar again when the ruler resizes, and watches nothing once gone', () => {
    const made = stubObservers();
    let bar = '52px';
    const computed = window.getComputedStyle.bind(window);
    // The bar's height follows the inset with no class or style change: only the computed value moves.
    vi.spyOn(window, 'getComputedStyle').mockImplementation((element) => {
      const read = computed(element);
      const getPropertyValue = (name: string): string => (name === APP_BOTTOM_INSET_VAR ? bar : read.getPropertyValue(name));
      return new Proxy(read, {
        get: (target, key) => (key === 'getPropertyValue' ? getPropertyValue : (Reflect.get(target, key) as unknown)),
      });
    });
    const drawn = vi.fn();
    const { unmount } = render(
      <ThemeProvider theme={createTheme()}>
        <React.Profiler id="layer" onRender={drawn}>
          <FixedLayer width="screen" dataTestId="card">Desfazer</FixedLayer>
        </React.Profiler>
      </ThemeProvider>,
    );
    const card = screen.getByTestId('card');
    const ruler = card.querySelector('[data-fixed-layer-ruler]');
    const resizeRuler = (): void => act(() => made.filter(({ watched }) => ruler !== null && watched.includes(ruler)).forEach(({ notify }) => notify()));
    const renders = drawn.mock.calls.length;

    resizeRuler();
    expect(card.style.bottom).toBe('52px');
    expect(drawn).toHaveBeenCalledTimes(renders);
    bar = '86px';
    resizeRuler();
    expect(card.style.bottom).toBe('86px');
    expect(drawn).toHaveBeenCalledTimes(renders + 1);

    unmount();
    expect(made.flatMap(({ watched }) => watched)).toEqual([]);
  });
});
