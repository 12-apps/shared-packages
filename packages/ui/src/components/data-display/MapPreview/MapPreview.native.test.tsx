import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import * as ReactNative from 'react-native';
import { SafeAreaInsetsContext } from 'react-native-safe-area-context';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { MapPreview } from './MapPreview.native';
import type { MapPreviewProps } from './MapPreview.types.native';
import { UiProvider } from '../../../provider/UiProvider.native';

const COPY: MapPreviewProps['copy'] = {
  zoomIn: 'Aproximar',
  zoomOut: 'Afastar',
  center: 'Centralizar',
  mapType: 'Tipo de mapa',
  fullscreen: 'Tela cheia',
  search: 'Buscar endereço',
  searchPlaceholder: 'Rua, número',
  viewDescription: (lat, lng, zoom) => `Mapa em ${lat}, ${lng}, zoom ${zoom}`,
  mapTypeNames: { roadmap: 'Ruas', satellite: 'Satélite', hybrid: 'Híbrido', terrain: 'Relevo' },
  coordinates: (lat, lng) => `Lat ${lat} Lng ${lng}`,
  zoomLevel: (zoom) => `Zoom ${zoom}`,
};

const PLACE = { lat: 10, lng: 20 };

const element = (props: Partial<MapPreviewProps>): React.JSX.Element => (
  <UiProvider>
    <MapPreview copy={COPY} center={PLACE} animated={false} {...props} />
  </UiProvider>
);

const draw = (props: Partial<MapPreviewProps> = {}) => {
  const view = render(element(props));
  return { redraw: (next: Partial<MapPreviewProps>) => view.rerender(element(next)) };
};

const map = (): HTMLElement => screen.getByTestId('map-preview-container');
const mapName = (): string | null => map().getAttribute('aria-label');
const button = (name: string): HTMLElement => screen.getByRole('button', { name });
/** Through the prototype: the flakiness lint flags `.focus()` (as the Autocomplete tests do). */
const focusOn = (element: HTMLElement) => HTMLElement.prototype.focus.call(element);

type Point = readonly [x: number, y: number];

const touch = (target: HTMLElement, kind: 'touchStart' | 'touchMove' | 'touchEnd', points: Point[], ended: Point[] = []): void => {
  const asTouches = (list: Point[], from = 0) =>
    list.map(([x, y], index) => ({ identifier: from + index, target, pageX: x, pageY: y, clientX: x, clientY: y, force: 1 }));
  const touches = asTouches(points);
  const changedTouches = kind === 'touchEnd' ? asTouches(ended, points.length) : touches;
  fireEvent[kind](target, { touches, targetTouches: touches, changedTouches });
};

/** One finger down at the origin, through every point, and up at the last. */
const slide = (target: HTMLElement, ...points: Point[]): void => {
  touch(target, 'touchStart', [[0, 0]]);
  for (const point of points) touch(target, 'touchMove', [point]);
  touch(target, 'touchEnd', [], [points[points.length - 1] ?? [0, 0]]);
};

const search = (address: string): void => {
  const field = screen.getByRole('textbox', { name: 'Buscar endereço' });
  fireEvent.change(field, { target: { value: address } });
  fireEvent.keyDown(field, { key: 'Enter' });
};

/** Vitest's own: Testing Library's `waitFor` hangs on vitest's fake timers. */
const wait = vi.waitFor;

// A browser takes the focus from a control that becomes `disabled`; jsdom leaves
// it there, so the property is asserted beside the focus.
const expectKept = async (control: HTMLElement): Promise<void> => {
  await wait(() => expect(control).toHaveFocus());
  expect(control).toBeEnabled();
};

const answerAddress = () => act(() => vi.advanceTimersByTimeAsync(300));

describe('MapPreview (native)', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  describe('what it says', () => {
    it('is an image named by its place and zoom, in the words of the host', () => {
      draw();
      expect(screen.getByRole('img', { name: 'Mapa em 10.0000, 20.0000, zoom 15' })).toBe(map());
      expect(map()).toHaveAttribute('tabindex', '0');
      expect(map()).toHaveAttribute('aria-live', 'polite');
      expect(map()).toHaveAttribute('aria-atomic', 'true');
    });

    it('falls back to the legacy coordinates, and to 0, 0 with no place at all', () => {
      const { redraw } = draw({ center: undefined, coordinates: { lat: 1, lng: 2 } });
      expect(mapName()).toBe('Mapa em 1.0000, 2.0000, zoom 15');
      redraw({ center: undefined });
      expect(mapName()).toBe('Mapa em 0.0000, 0.0000, zoom 15');
    });

    it('writes the coordinates and the zoom, hidden from readers', () => {
      draw({ zoom: 3 });
      const words = screen.getByTestId('coordinates-display');
      expect(words).toHaveTextContent('Lat 10.000000 Lng 20.000000Zoom 3');
      expect(words.closest('[aria-hidden="true"]')).not.toBeNull();
      expect(screen.getByTestId('map-scale')).toHaveTextContent('1957 km');
    });

    it('hides the zoom line at zoom 0, as the web does', () => {
      draw({ zoom: 0 });
      expect(screen.getByTestId('coordinates-display')).toHaveTextContent(/^Lat 10.000000 Lng 20.000000$/);
    });

    it('writes the coordinates and the tile numbers in the monospace font', () => {
      draw({ zoom: 11, center: { lat: 0, lng: 0 } });
      const lines = [screen.getByText(/^Lat /), screen.getByText('Zoom 11'), screen.getByText('1024,1024')];
      expect(lines.map((line) => line.style.fontFamily)).toEqual(lines.map(() => expect.stringContaining('monospace')));
    });

    it('speaks a new place on iOS, and not the first one', () => {
      const say = vi.fn();
      const info = ReactNative.AccessibilityInfo as { announceForAccessibilityWithOptions?: unknown };
      const before = info.announceForAccessibilityWithOptions;
      const system = ReactNative.Platform.OS;
      info.announceForAccessibilityWithOptions = say;
      ReactNative.Platform.OS = 'ios';
      try {
        draw();
        expect(say).not.toHaveBeenCalled();
        fireEvent.click(button('Aproximar'));
        expect(say.mock.calls).toEqual([['Mapa em 10.0000, 20.0000, zoom 16', { queue: true }]]);
      } finally {
        ReactNative.Platform.OS = system;
        info.announceForAccessibilityWithOptions = before;
      }
    });
  });

  describe('tiles', () => {
    it('numbers the tiles around the place once the zoom is past 10', () => {
      draw({ zoom: 10, center: { lat: 0, lng: 0 } });
      expect(screen.getByTestId('map-tiles')).toHaveTextContent(/^$/);
      fireEvent.click(button('Aproximar'));
      expect(screen.getByText('1024,1024')).toBeInTheDocument();
    });

    it('leaves the tile numbers out of a text selection, so a mouse drag only moves the map', () => {
      draw({ zoom: 11, center: { lat: 0, lng: 0 } });
      expect(getComputedStyle(screen.getByText('1024,1024')).userSelect).toBe('none');
    });

    it.each([
      ['roadmap', ['#f5f5f5', '#eeeeee', '#f5f5f5', '#eeeeee']],
      ['hybrid', ['#f5f5f5', '#eeeeee', '#f5f5f5', '#eeeeee']],
      ['satellite', ['#212121', '#424242', '#1a1a1a', '#2a2a2a']],
      ['terrain', ['#8BC34A', '#4CAF50', '#7cb342', '#558b2f']],
    ] as const)('stands %s on its own ground, the map and then each tile', (mapType, colours) => {
      draw({ mapType });
      const stops = Array.from(screen.getByTestId('static-map-view').querySelectorAll('stop'), (stop) =>
        stop.getAttribute('stop-color'),
      );
      expect(stops.slice(0, 4)).toEqual(colours);
    });
  });

  describe('controls', () => {
    it('zooms one step at a time and stops at both ends', () => {
      draw({ zoom: 19 });
      fireEvent.click(button('Aproximar'));
      expect(mapName()).toContain('zoom 20');
      expect(button('Aproximar')).toHaveAttribute('aria-disabled', 'true');
      fireEvent.click(button('Aproximar'));
      expect(mapName()).toContain('zoom 20');
      fireEvent.click(button('Afastar'));
      expect(mapName()).toContain('zoom 19');
    });

    it('stops zooming out at 1', () => {
      draw({ zoom: 1 });
      expect(button('Afastar')).toHaveAttribute('aria-disabled', 'true');
      expect(button('Aproximar')).not.toHaveAttribute('aria-disabled');
    });

    it.each([
      { limit: 20, from: 19, at: 'Aproximar', back: 'Afastar' },
      { limit: 1, from: 2, at: 'Afastar', back: 'Aproximar' },
    ])('keeps the focus on $at at zoom $limit, which does nothing more', async ({ limit, from, at, back }) => {
      draw({ zoom: from });
      const control = button(at);
      act(() => focusOn(control));
      fireEvent.click(control);
      await expectKept(control);
      expect(control).toHaveAttribute('aria-disabled', 'true');
      expect(control.firstElementChild).toHaveStyle({ opacity: '0.5' });
      fireEvent.click(control);
      expect(mapName()).toMatch(new RegExp(`zoom ${limit}$`));
      fireEvent.click(button(back));
      expect(control).not.toHaveAttribute('aria-disabled');
    });

    it('keeps a press or a slide on a zoom button from the map, at its limit or not', () => {
      const onMapClick = vi.fn();
      const onMarkerDrag = vi.fn();
      draw({ interactive: true, zoom: 20, onMapClick, onMarkerDrag });
      for (const name of ['Aproximar', 'Afastar']) {
        slide(button(name));
        slide(button(name), [30, 50]);
        fireEvent.click(button(name));
      }
      expect(onMapClick).not.toHaveBeenCalled();
      expect(onMarkerDrag).not.toHaveBeenCalled();
    });

    it('goes round the map types and says which one is on', () => {
      draw();
      const said = Array.from({ length: 5 }, () => {
        const value = button('Tipo de mapa').getAttribute('aria-valuetext');
        fireEvent.click(button('Tipo de mapa'));
        return value;
      });
      expect(said).toEqual(['Ruas', 'Satélite', 'Híbrido', 'Relevo', 'Ruas']);
    });

    it('takes the marker and the ground back to the centre', () => {
      draw({ interactive: true });
      slide(map(), [100, 0]);
      expect(mapName()).toContain('20.0100');
      fireEvent.click(button('Centralizar'));
      expect(mapName()).toContain('10.0000, 20.0000');
    });

    it('gives every control a 44 px press', () => {
      draw();
      for (const control of within(screen.getByTestId('map-controls')).getAllByRole('button')) {
        expect(control).toHaveStyle({ width: '44px', height: '44px' });
      }
    });

    it('leaves the map between the controls, and beside the search, to the finger', () => {
      draw({ showSearch: true });
      for (const id of ['map-controls', 'map-search']) {
        expect(getComputedStyle(screen.getByTestId(id)).pointerEvents).toBe('none');
      }
    });

    it('leaves them out when the host does', () => {
      draw({ showControls: false });
      expect(screen.queryAllByRole('button')).toHaveLength(0);
    });
  });

  describe('gestures', () => {
    it('drags the marker by the full slide and tells the host each step', () => {
      const onMarkerDrag = vi.fn();
      draw({ interactive: true, onMarkerDrag });
      slide(map(), [50, 0], [100, 200]);
      expect(onMarkerDrag.mock.calls).toEqual([
        [{ lat: 10, lng: expect.closeTo(20.005, 6) }],
        [{ lat: expect.closeTo(9.98, 6), lng: expect.closeTo(20.01, 6) }],
      ]);
      expect(mapName()).toContain('9.9800, 20.0100');
    });

    it('is quiet to readers while the finger drags', () => {
      draw({ interactive: true });
      touch(map(), 'touchStart', [[0, 0]]);
      touch(map(), 'touchMove', [[50, 0]]);
      expect(map()).toHaveAttribute('aria-live', 'off');
      touch(map(), 'touchEnd', [], [[50, 0]]);
      expect(map()).toHaveAttribute('aria-live', 'polite');
    });

    it('does not take the end of a drag for a tap', () => {
      const onMapClick = vi.fn();
      draw({ interactive: true, onMapClick });
      slide(map(), [50, 0]);
      expect(onMapClick).not.toHaveBeenCalled();
    });

    it('takes a slide of 8 px for a tap, and tells the host a place beside the centre', () => {
      const onMapClick = vi.fn();
      const onMarkerDrag = vi.fn();
      draw({ interactive: true, onMapClick, onMarkerDrag });
      slide(map(), [8, 0]);
      expect(onMapClick.mock.calls).toEqual([[expect.closeTo(10, 2), expect.closeTo(20, 2)]]);
      const [lat, lng] = onMapClick.mock.calls[0] as [number, number];
      expect(onMarkerDrag.mock.calls).toEqual([[{ lat, lng }]]);
    });

    it('hears a tap on a map that is not interactive, and moves nothing', () => {
      const onMapClick = vi.fn();
      const onMarkerDrag = vi.fn();
      draw({ onMapClick, onMarkerDrag });
      slide(map());
      slide(map(), [80, 0]);
      expect(onMapClick).toHaveBeenCalledTimes(1);
      expect(onMarkerDrag).not.toHaveBeenCalled();
      expect(mapName()).toContain('10.0000, 20.0000');
    });

    it('pans the ground with two fingers and leaves the marker, until both are up', () => {
      const onMarkerDrag = vi.fn();
      draw({ interactive: true, onMarkerDrag });
      const ground = screen.getByTestId('map-tiles');
      touch(map(), 'touchStart', [[0, 0]]);
      touch(map(), 'touchStart', [[0, 0], [40, 0]]);
      touch(map(), 'touchMove', [[0, 0], [40, 0]]);
      touch(map(), 'touchMove', [[30, 10], [70, 10]]);
      const panned = ground.style.transform;
      expect(panned).not.toBe('translateX(0px) translateY(0px)');
      expect(onMarkerDrag).not.toHaveBeenCalled();
      touch(map(), 'touchEnd', [[30, 10]], [[70, 10]]);
      touch(map(), 'touchMove', [[60, 10]]);
      expect(onMarkerDrag).not.toHaveBeenCalled();
      touch(map(), 'touchEnd', [], [[60, 10]]);
      fireEvent.click(button('Aproximar'));
      expect(ground.style.transform).toBe('translateX(0px) translateY(0px)');
    });

    it('stops at the pole and comes round the 180 meridian', () => {
      draw({ interactive: true, center: { lat: 89.99, lng: 179.99 } });
      slide(map(), [300, -300]);
      expect(mapName()).toBe('Mapa em 90.0000, -179.9800, zoom 15');
    });
  });

  describe('a host that changes its mind', () => {
    it('keeps a dragged marker when the host draws again with the same place', () => {
      const { redraw } = draw({ interactive: true });
      slide(map(), [100, 0]);
      redraw({ interactive: true, center: { ...PLACE } });
      expect(mapName()).toContain('20.0100');
    });

    it('starts each slide where the last one left the marker, and tells the handler of now', () => {
      const [first, second] = [vi.fn(), vi.fn()];
      const { redraw } = draw({ interactive: true, onMarkerDrag: first });
      slide(map(), [100, 0]);
      redraw({ interactive: true, onMarkerDrag: second });
      slide(map(), [100, 0]);
      expect(first).toHaveBeenCalledTimes(1);
      expect(second.mock.calls).toEqual([[{ lat: 10, lng: expect.closeTo(20.02, 6) }]]);
    });

    it('goes to a new place', () => {
      const { redraw } = draw();
      redraw({ center: { lat: -5, lng: 7 } });
      expect(mapName()).toContain('-5.0000, 7.0000');
    });
  });

  describe('markers', () => {
    const markers = [
      { position: { lat: 10.5, lng: 21 }, title: 'Loja', description: 'Aberta', onClick: vi.fn() },
      { position: { lat: 10, lng: 20 }, title: 'Depósito' },
      { position: { lat: 9, lng: 19 } },
    ];

    it('names each by its words, or by its place when it has none', () => {
      draw({ markers });
      expect(button('Loja, Aberta')).toBe(screen.getByTestId('map-marker-0'));
      expect(screen.getByRole('img', { name: 'Depósito' })).toBe(screen.getByTestId('map-marker-1'));
      expect(screen.getByRole('img', { name: 'Lat 9.000000 Lng 19.000000' })).toBe(screen.getByTestId('map-marker-2'));
      expect(map()).not.toContainElement(screen.getByTestId('map-marker-0'));
    });

    it('puts each where it lies from the centre', () => {
      draw({ markers });
      expect(screen.getByTestId('map-marker-0').style.transform).toBe('translateX(100px) translateY(-50px)');
    });

    it('goes the short way round the 180 meridian', () => {
      draw({ center: { lat: 0, lng: 179.5 }, markers: [{ position: { lat: 0, lng: -179.5 }, title: 'Fiji' }] });
      expect(screen.getByTestId('map-marker-0').style.transform).toContain('translateX(100px)');
    });

    it('answers the press of its own, and the map does not', () => {
      const onMapClick = vi.fn();
      const onClick = vi.fn();
      draw({ interactive: true, onMapClick, markers: [{ position: PLACE, title: 'Loja', onClick }] });
      const marker = button('Loja');
      slide(marker);
      fireEvent.click(marker);
      expect(onClick).toHaveBeenCalledTimes(1);
      expect(onMapClick).not.toHaveBeenCalled();
    });

    it('steps the centre marker aside for a list, or when the host turns it off', () => {
      const { redraw } = draw();
      expect(screen.getByTestId('map-marker')).toBeInTheDocument();
      redraw({ markers });
      expect(screen.queryAllByTestId('map-marker')).toHaveLength(0);
      redraw({ marker: false });
      expect(screen.queryAllByTestId('map-marker')).toHaveLength(0);
    });
  });

  describe('search', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });

    it('goes to the address at city zoom, and is deaf while it looks', async () => {
      draw({ showSearch: true });
      search(' Tokyo ');
      expect(screen.getByRole('textbox')).toHaveAttribute('readonly');
      await answerAddress();
      expect(mapName()).toBe('Mapa em 35.6762, 139.6503, zoom 12');
      expect(screen.getByRole('textbox')).not.toHaveAttribute('readonly');
    });

    it('keeps the focus and its text while it looks, and says it is busy and off', async () => {
      draw({ showSearch: true });
      const field = screen.getByRole('textbox');
      expect(field).not.toHaveAttribute('aria-disabled');
      act(() => focusOn(field));
      search('Tokyo');
      await expectKept(field);
      expect(field).toHaveAttribute('aria-busy', 'true');
      expect(field).toHaveAttribute('aria-disabled', 'true');
      fireEvent.change(field, { target: { value: 'Tokyo, Paris' } });
      expect(field).toHaveValue('Tokyo');
      await answerAddress();
      await expectKept(field);
      expect(field).not.toHaveAttribute('aria-busy', 'true');
      expect(field).not.toHaveAttribute('aria-disabled');
      fireEvent.change(field, { target: { value: 'Paris' } });
      expect(field).toHaveValue('Paris');
    });

    it('starts no second search on a second Enter', async () => {
      draw({ showSearch: true });
      search('Tokyo');
      await act(() => vi.advanceTimersByTimeAsync(150));
      fireEvent.keyDown(screen.getByRole('textbox'), { key: 'Enter' });
      await act(() => vi.advanceTimersByTimeAsync(150));
      // A second answer would take the zoom back to the city's.
      fireEvent.click(button('Aproximar'));
      await answerAddress();
      expect(mapName()).toContain('zoom 13');
    });

    it('looks again after an answer', async () => {
      draw({ showSearch: true });
      search('Tokyo');
      await answerAddress();
      expect(mapName()).toContain('35.6762, 139.6503');
      search('Paris');
      await answerAddress();
      expect(mapName()).toContain('48.8566, 2.3522');
    });

    it('stays where it is for an address nobody knows, and for none', async () => {
      draw({ showSearch: true });
      search('Atlantis');
      await answerAddress();
      expect(mapName()).toContain('10.0000, 20.0000, zoom 15');
      search('');
      expect(screen.getByRole('textbox')).toBeEnabled();
    });

    it('lets a late answer win over a place that came meanwhile, as the web does', async () => {
      const { redraw } = draw({ showSearch: true });
      search('Paris');
      redraw({ showSearch: true, center: { lat: 1, lng: 1 } });
      expect(mapName()).toContain('1.0000, 1.0000');
      await answerAddress();
      expect(mapName()).toContain('48.8566, 2.3522, zoom 12');
    });

    it('reads the placeholder of the prop before the one of the copy', () => {
      const { redraw } = draw({ showSearch: true });
      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', 'Rua, número');
      redraw({ showSearch: true, searchPlaceholder: 'Onde?' });
      expect(screen.getByRole('textbox')).toHaveAttribute('placeholder', 'Onde?');
    });
  });

  describe('fullscreen', () => {
    it('opens in a dialog with its state, closes by the same button, and gives the focus back', async () => {
      draw({ zoom: 3 });
      fireEvent.click(button('Aproximar'));
      expect(button('Tela cheia')).toHaveAttribute('aria-expanded', 'false');
      fireEvent.click(button('Tela cheia'));
      const dialog = screen.getByRole('dialog', { name: 'Tela cheia' });
      expect(dialog).toContainElement(map());
      expect(mapName()).toContain('zoom 4');
      const close = within(dialog).getByTestId('fullscreen-button');
      expect(close).toHaveAttribute('aria-expanded', 'true');
      await waitFor(() => expect(close).toHaveFocus());
      fireEvent.click(close);
      expect(screen.queryAllByRole('dialog')).toHaveLength(0);
      await waitFor(() => expect(button('Tela cheia')).toHaveFocus());
    });

    it.each([
      ['ios', 'once, when its modal is gone', 1],
      ['android', 'at once as well, for it never says its modal is gone', 2],
    ] as const)('gives the focus of the reader back on %s, %s', (system, _when, times) => {
      const info = ReactNative.AccessibilityInfo as { sendAccessibilityEvent?: unknown };
      const before = ReactNative.Platform.OS;
      const send = vi.fn();
      draw();
      info.sendAccessibilityEvent = send;
      ReactNative.Platform.OS = system;
      try {
        fireEvent.click(button('Tela cheia'));
        send.mockClear();
        fireEvent.click(within(screen.getByRole('dialog')).getByTestId('fullscreen-button'));
        expect(send.mock.calls).toEqual(Array.from({ length: times }, () => [button('Tela cheia'), 'focus']));
      } finally {
        ReactNative.Platform.OS = before;
        delete info.sendAccessibilityEvent;
      }
    });

    it('does not take the focus when it is first drawn', () => {
      const focus = vi.spyOn(HTMLElement.prototype, 'focus');
      draw();
      expect(focus).not.toHaveBeenCalled();
    });

    it('closes when the platform asks: Back, or Escape in a browser', () => {
      draw();
      fireEvent.click(button('Tela cheia'));
      fireEvent.keyUp(document, { key: 'Escape' });
      expect(screen.queryAllByRole('dialog')).toHaveLength(0);
      expect(button('Tela cheia')).toHaveAttribute('aria-expanded', 'false');
    });

    it('keeps the controls clear of the bars of the device', () => {
      render(
        <SafeAreaInsetsContext.Provider value={{ top: 47, right: 0, bottom: 34, left: 0 }}>
          {element({})}
        </SafeAreaInsetsContext.Provider>,
      );
      const chrome = () => screen.getByTestId('map-controls').parentElement;
      expect(chrome()).not.toHaveStyle({ top: '47px' });
      fireEvent.click(button('Tela cheia'));
      expect(chrome()).toHaveStyle({ top: '47px', bottom: '34px' });
    });
  });

  describe('size and look', () => {
    const frame = (): HTMLElement => screen.getByTestId('map-field').parentElement?.parentElement as HTMLElement;
    const clip = (): HTMLElement => screen.getByTestId('map-field').parentElement as HTMLElement;

    it.each([
      [undefined, '400px'],
      ['200px', '200px'],
      ['10rem', '160px'],
      ['50vh', '300px'],
      ['calc(100% - 10px)', '400px'],
    ])('reads a height of %s as %s', (height, drawn) => {
      vi.spyOn(ReactNative, 'useWindowDimensions').mockReturnValue({ width: 390, height: 600, scale: 1, fontScale: 1 });
      draw({ height });
      expect(clip()).toHaveStyle({ height: drawn });
    });

    it('takes a share of its parent, and the style of the host', () => {
      draw({ height: '50%', style: { marginTop: 7 } });
      expect(frame()).toHaveStyle({ height: '50%', marginTop: '7px' });
    });

    it('stands flat as glass and raised otherwise', () => {
      const { redraw } = draw();
      expect(frame().style.boxShadow).not.toBe('');
      redraw({ variant: 'glass' });
      expect(frame().style.boxShadow).toBe('');
    });

    it('makes room for the second column of controls on a short map', () => {
      const { redraw } = draw({ showSearch: true, height: '400px' });
      const right = () => screen.getByTestId('map-search').style.right;
      expect(right()).toBe('54px');
      redraw({ showSearch: true, height: '200px' });
      expect(right()).toBe('98px');
      redraw({ showSearch: true, showControls: false });
      expect(right()).toBe('16px');
    });
  });

  describe('the focus ring of the map', () => {
    const ring = (): HTMLElement | null => screen.queryByTestId('map-focus-ring');
    /** jsdom calls no focus `:focus-visible`: the browser's own answer is given for it. */
    const focusBy = (how: 'key' | 'press'): void => {
      const matches = HTMLElement.prototype.matches;
      vi.spyOn(HTMLElement.prototype, 'matches').mockImplementation(function (this: HTMLElement, selector: string) {
        return selector === ':focus-visible' ? how === 'key' : matches.call(this, selector);
      });
      fireEvent.focusIn(map());
    };
    const above = (under: HTMLElement): boolean =>
      ring() !== null && (under.compareDocumentPosition(ring() as Node) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0 && !under.contains(ring());

    it.each(['roadmap', 'satellite', 'hybrid', 'terrain'] as const)('is painted over the ground of a %s map and all that lies on it', (mapType) => {
      draw({
        mapType,
        markers: [{ position: PLACE, title: 'Loja' }],
        showRoute: true,
        showHeatmap: true,
        heatmapData: [{ lat: 10, lng: 20, weight: 1 }],
      });
      expect(ring()).toBeNull();
      focusBy('key');
      expect(above(screen.getByTestId('static-map-view'))).toBe(true);
      expect(above(map())).toBe(true);
      expect(screen.getByTestId('map-field').lastElementChild).toBe(ring());
      fireEvent.focusOut(map());
      expect(ring()).toBeNull();
    });

    it('lies inside the edge, takes no press and follows the corners of the card', () => {
      draw({ variant: 'glass' });
      focusBy('key');
      const clip = screen.getByTestId('map-field').parentElement as HTMLElement;
      const drawn = getComputedStyle(ring() as HTMLElement);
      expect(drawn.position).toBe('absolute');
      expect(drawn.pointerEvents).toBe('none');
      expect(drawn.borderTopWidth).toBe('2px');
      expect(drawn.borderTopLeftRadius).toBe(getComputedStyle(clip).borderTopLeftRadius);
    });

    it('has square corners over the whole window', () => {
      draw();
      fireEvent.click(button('Tela cheia'));
      focusBy('key');
      expect(getComputedStyle(ring() as HTMLElement).borderTopLeftRadius).toBe('0px');
    });

    it('is not drawn for a press', () => {
      draw();
      focusBy('press');
      expect(ring()).toBeNull();
    });
  });

  describe('the height the map really has', () => {
    const measured = (height: number) => vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(height);
    const layOut = (height: number): void => {
      const box = screen.getByTestId('map-chrome') as HTMLElement & { __reactLayoutHandler?: (event: unknown) => void };
      act(() => box.__reactLayoutHandler?.({ nativeEvent: { layout: { x: 0, y: 0, width: 390, height } } }));
    };
    const searchEnd = (): string => screen.getByTestId('map-search').style.right;
    const rowEnd = (): string => (screen.getByTestId('coordinates-display').parentElement as HTMLElement).style.right;

    it.each([
      [100, '142px', '54px'],
      [150, '98px', '54px'],
      [229, '98px', '54px'],
      [230, '54px', '54px'],
      [400, '54px', '16px'],
    ])('ends the search and the bottom row of a map that is a share of a parent, %s px tall, at %s and %s', (height, search, row) => {
      measured(height);
      draw({ height: '100%', showSearch: true });
      expect([searchEnd(), rowEnd()]).toEqual([search, row]);
    });

    it('believes the layout before the prop: a style of the host can beat it', () => {
      measured(200);
      draw({ height: '400px', style: { height: 202 }, showSearch: true });
      expect([searchEnd(), rowEnd()]).toEqual(['98px', '54px']);
      expect(screen.getByTestId('map-field').parentElement).toHaveStyle({ flexShrink: '1', flexGrow: '1' });
    });

    it('follows a parent that grows or shrinks, and keeps its place while it is hidden', () => {
      draw({ height: '100%', showSearch: true });
      layOut(200);
      expect(searchEnd()).toBe('98px');
      layOut(400);
      expect([searchEnd(), rowEnd()]).toEqual(['54px', '16px']);
      layOut(200);
      layOut(0);
      expect([searchEnd(), rowEnd()]).toEqual(['98px', '54px']);
    });

    it('keeps the finer height of a layout, which the first read rounds', () => {
      measured(230);
      draw({ height: '100%', showSearch: true });
      layOut(229.6);
      expect(searchEnd()).toBe('98px');
    });

    it('shows the pieces that hang on the height once it is known', () => {
      draw({ height: '100%', showSearch: true });
      const pieces = () => [screen.getByTestId('map-search'), screen.getByTestId('coordinates-display').parentElement];
      for (const piece of pieces()) expect(piece).toHaveStyle({ opacity: '0' });
      layOut(200);
      for (const piece of pieces()) expect(piece).not.toHaveStyle({ opacity: '0' });
    });

    it('breaks the controls at the count the other pieces were placed by', () => {
      draw({ height: '100%' });
      layOut(200);
      expect(screen.getByTestId('map-controls')).toHaveStyle({ height: '176px' });
      layOut(400);
      expect(screen.getByTestId('map-controls')).toHaveStyle({ height: '220px' });
    });
  });

  it.each([
    ['200px', true, '54px'],
    ['359px', true, '54px'],
    ['360px', true, '16px'],
    ['200px', false, '16px'],
  ])('ends the bottom row of a %s map, controls %s, at %s', (height, showControls, right) => {
    draw({ height, showControls });
    expect(screen.getByTestId('coordinates-display').parentElement).toHaveStyle({ right });
  });

  describe('overlays', () => {
    it('draws one circle per heat point by its weight, and none without the flag', () => {
      const heatmapData = [
        { lat: 10, lng: 20, weight: 0.5 },
        { lat: 0, lng: 0, weight: -1 },
        { lat: 0, lng: 0, weight: 9 },
      ];
      const { redraw } = draw({ heatmapData, showHeatmap: true });
      const drawn = Array.from(screen.getByTestId('map-heatmap').querySelectorAll('circle'), (circle) =>
        ['cx', 'cy', 'r', 'opacity'].map((name) => circle.getAttribute(name)),
      );
      expect(drawn).toEqual([
        ['600', '100', '15', '0.15'],
        ['400', '200', '0', '0'],
        ['400', '200', '270', '1'],
      ]);
      redraw({ heatmapData });
      expect(screen.queryAllByTestId('map-heatmap')).toHaveLength(0);
      redraw({ showHeatmap: true });
      expect(screen.queryAllByTestId('map-heatmap')).toHaveLength(0);
    });

    it('draws the route in the colour of the host', () => {
      draw({ showRoute: true, routeColor: 'rgb(1, 2, 3)' });
      expect(screen.getByTestId('map-route').querySelector('path')).toHaveAttribute('stroke', 'rgb(1, 2, 3)');
    });
  });

  describe('motion', () => {
    /** The laps asked for: react-native-web ends an animation as it starts under test, so they are held. */
    const laps = async (reduced: boolean, props: Partial<MapPreviewProps>): Promise<unknown[]> => {
      vi.spyOn(ReactNative.AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(reduced);
      const held = { start: vi.fn(), stop: vi.fn(), reset: vi.fn() } as unknown as ReactNative.Animated.CompositeAnimation;
      const timing = vi.spyOn(ReactNative.Animated, 'timing').mockReturnValue(held);
      draw(props);
      await act(async () => undefined);
      return timing.mock.calls.map(([, { duration }]) => duration);
    };

    it('bounces the pins every two seconds and marches the route every one', async () => {
      expect(await laps(false, { animated: true, showRoute: true })).toEqual(expect.arrayContaining([2000, 1000]));
    });

    it('stands still when the person asked for less motion', async () => {
      expect(await laps(true, { animated: true, showRoute: true })).toEqual([]);
    });

    it('stands still when the host asked for none', async () => {
      expect(await laps(false, { animated: false, showRoute: true })).toEqual([]);
    });
  });
});
