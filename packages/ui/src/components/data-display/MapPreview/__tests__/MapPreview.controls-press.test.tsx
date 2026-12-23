import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider, createTheme } from '../../../../mui/styles';
import { EN_US_MAP_PREVIEW_COPY } from '../../../../en-US.data-display';
import { MapPreview } from '../MapPreview';

const onMapClick = vi.fn();
const onMarkerDrag = vi.fn();

const draw = (zoom: number, interactive = true) =>
  render(
    <ThemeProvider theme={createTheme()}>
      <MapPreview
        copy={EN_US_MAP_PREVIEW_COPY}
        center={{ lat: 10, lng: 20 }}
        zoom={zoom}
        interactive={interactive}
        showSearch
        onMapClick={onMapClick}
        onMarkerDrag={onMarkerDrag}
      />
    </ThemeProvider>,
  );

const place = () => screen.getByTestId('map-preview-container').getAttribute('aria-label');
const ground = () => screen.getByTestId('static-map-view');
const field = () => screen.getByRole('textbox');
const at = (x: number, y: number) => ({ clientX: x, clientY: y });

/** Down on one element, across the map and up on another: a browser clicks what holds both. */
const dragBetween = (from: Element, to: Element) => {
  fireEvent.mouseDown(from, at(0, 0));
  fireEvent.mouseMove(ground(), at(30, 50));
  fireEvent.mouseUp(to, at(30, 50));
};
const wrapper = () => ground().parentElement as HTMLElement;

const expectUnheard = () => {
  expect(onMapClick).not.toHaveBeenCalled();
  expect(onMarkerDrag).not.toHaveBeenCalled();
};

beforeEach(() => {
  onMapClick.mockClear();
  onMarkerDrag.mockClear();
});

// jsdom sends a click up from a really disabled button too, which a browser does
// not: the story `PressOnUnavailableControl` holds the browser's own answer.
describe('a press on what stands over the MapPreview', () => {
  it.each([
    { zoom: 20, id: 'zoom-in-button' },
    { zoom: 1, id: 'zoom-out-button' },
  ])('is not heard by the map from $id at zoom $zoom', ({ zoom, id }) => {
    draw(zoom);
    const before = place();
    const control = screen.getByTestId(id);
    fireEvent.mouseDown(control);
    fireEvent.mouseUp(control);
    fireEvent.click(control);
    expectUnheard();
    expect(place()).toBe(before);
  });

  it('does not drag the marker from a zoom button at its limit, nor click where it is let go', () => {
    draw(20);
    const before = place();
    dragBetween(screen.getByTestId('zoom-in-button'), ground());
    fireEvent.click(wrapper());
    expectUnheard();
    expect(place()).toBe(before);
    fireEvent.mouseDown(ground());
    fireEvent.mouseUp(ground());
    fireEvent.click(ground());
    expect(onMapClick).toHaveBeenCalledTimes(1);
  });

  it.each(['zoom-out-button', 'center-button', 'map-type-button', 'fullscreen-button'])(
    'is not heard by the map from %s, which still works',
    (id) => {
      draw(15);
      fireEvent.click(screen.getByTestId(id));
      expectUnheard();
      expect(place()).toContain(`zoom level ${id === 'zoom-out-button' ? 14 : 15}`);
    },
  );

  it('still reaches the page around the map', () => {
    const onPagePress = vi.fn();
    document.addEventListener('mousedown', onPagePress);
    draw(15);
    fireEvent.mouseDown(screen.getByTestId('center-button'));
    document.removeEventListener('mousedown', onPagePress);
    expect(onPagePress).toHaveBeenCalledTimes(1);
  });

  it('is not heard by the map from the words of a tooltip', async () => {
    draw(20);
    fireEvent.mouseOver(screen.getByTestId('zoom-in-button'));
    const words = await screen.findByRole('tooltip');
    fireEvent.mouseDown(words);
    fireEvent.click(words);
    expectUnheard();
  });

  describe('the search field', () => {
    beforeEach(() => {
      vi.useFakeTimers();
    });
    afterEach(() => {
      vi.useRealTimers();
    });

    it('is not heard by the map, idle, typed in or busy', async () => {
      draw(15);
      const pressField = () => {
        fireEvent.mouseDown(field());
        fireEvent.mouseUp(field());
        fireEvent.click(field());
      };
      pressField();
      fireEvent.change(field(), { target: { value: 'Tokyo' } });
      fireEvent.keyPress(field(), { key: 'Enter', charCode: 13 });
      expect(field()).toHaveAttribute('aria-busy', 'true');
      pressField();
      await act(() => vi.advanceTimersByTimeAsync(300));
      expectUnheard();
      expect(place()).toContain('35.6762, 139.6503');
    });
  });
});

describe('a press on the bare MapPreview', () => {
  it('is a click on the map, and moves the marker', () => {
    draw(15);
    fireEvent.mouseDown(ground());
    fireEvent.mouseUp(ground());
    fireEvent.click(ground());
    expect(onMapClick).toHaveBeenCalledTimes(1);
    expect(onMarkerDrag).toHaveBeenCalledTimes(1);
  });

  it('drags the marker, and lets it go over a control', () => {
    draw(15);
    dragBetween(ground(), screen.getByTestId('center-button'));
    expect(onMarkerDrag.mock.calls).toEqual([
      [{ lat: expect.closeTo(9.995, 6), lng: expect.closeTo(20.003, 6) }],
    ]);
    fireEvent.mouseMove(ground(), at(200, 200));
    expect(onMarkerDrag).toHaveBeenCalledTimes(1);
  });

  describe('the click a browser sends when a drag is let go', () => {
    const press = (x: number, y: number, shiftKey = false) => fireEvent.mouseDown(ground(), { ...at(x, y), shiftKey });
    const slide = (x: number, y: number) => fireEvent.mouseMove(ground(), at(x, y));
    const letGo = (x: number, y: number) => {
      fireEvent.mouseUp(ground(), at(x, y));
      fireEvent.click(ground(), at(x, y));
    };
    const dropped = { lat: expect.closeTo(9.995, 6), lng: expect.closeTo(20.003, 6) };
    const clickCounts = () => {
      onMapClick.mockClear();
      press(5, 5);
      letGo(5, 5);
      expect(onMapClick).toHaveBeenCalledTimes(1);
    };

    it('leaves the marker where it was dropped, and the next click counts', () => {
      draw(15);
      press(0, 0);
      slide(10, 10);
      slide(30, 50);
      letGo(30, 50);
      expect(onMapClick).not.toHaveBeenCalled();
      expect(onMarkerDrag).toHaveBeenLastCalledWith(dropped);
      expect(place()).toContain('9.9950, 20.0030');
      clickCounts();
    });

    it('leaves the marker alone after a pan', () => {
      draw(15);
      const before = place();
      press(0, 0, true);
      slide(30, 50);
      letGo(30, 50);
      expectUnheard();
      expect(place()).toBe(before);
      clickCounts();
    });

    it('is still the drag\'s when the marker comes back to where it began', () => {
      draw(15);
      press(0, 0);
      slide(30, 50);
      slide(0, 0);
      letGo(0, 0);
      expect(onMapClick).not.toHaveBeenCalled();
      expect(place()).toContain('10.0000, 20.0000');
    });

    it('is still the drag\'s when the pointer left the map and came back', () => {
      draw(15);
      press(0, 0);
      slide(30, 50);
      fireEvent.mouseLeave(wrapper());
      letGo(30, 50);
      expect(onMapClick).not.toHaveBeenCalled();
      expect(onMarkerDrag).toHaveBeenLastCalledWith(dropped);
    });

    it('is not a click after a flick off the map, too fast for a move to be heard on it', () => {
      draw(15);
      press(0, 0);
      fireEvent.mouseLeave(wrapper(), at(0, 900));
      slide(30, 50);
      letGo(30, 50);
      expectUnheard();
    });

    it.each([false, true])('is a click on the map when the press never moved, with Shift %s', (shift) => {
      draw(15);
      press(7, 7, shift);
      slide(7, 7);
      letGo(7, 7);
      expect(onMapClick).toHaveBeenCalledTimes(1);
    });

    const jitters = ([[1, 0], [0, -1], [2, 2], [7, 0], [8, 0], [-5, 5]] as const).flatMap(([x, y]) => [
      { x, y, shift: false },
      { x, y, shift: true },
    ]);

    it.each(jitters)('is a click when the hand slipped $x, $y px, with Shift $shift, and nothing moved', ({ x, y, shift }) => {
      draw(15);
      const before = ground().outerHTML;
      press(100, 100, shift);
      slide(100 + x, 100 + y);
      fireEvent.mouseUp(ground(), at(100 + x, 100 + y));
      expect(ground().outerHTML).toBe(before);
      expect(onMarkerDrag).not.toHaveBeenCalled();
      fireEvent.click(ground(), at(100 + x, 100 + y));
      expect(onMapClick).toHaveBeenCalledTimes(1);
      expect(onMarkerDrag).toHaveBeenCalledTimes(1);
    });

    it.each([
      { x: 9, y: 0, shift: false },
      { x: 0, y: 9, shift: true },
      { x: 6, y: -6, shift: false },
      { x: 6, y: -6, shift: true },
    ])('is a drag from $x, $y px on, with Shift $shift, and follows the pointer back', ({ x, y, shift }) => {
      draw(15);
      press(100, 100, shift);
      slide(100 + x, 100 + y);
      slide(101, 100);
      letGo(101, 100);
      expect(onMapClick).not.toHaveBeenCalled();
      expect(onMarkerDrag).toHaveBeenCalledTimes(shift ? 0 : 2);
      if (!shift) expect(place()).toContain('10.0000, 20.0001');
    });

    it('is a click when the hand slipped over the map\'s edge and back', () => {
      draw(15);
      press(0, 100);
      fireEvent.mouseLeave(wrapper(), at(-1, 100));
      letGo(0, 100);
      expect(onMapClick).toHaveBeenCalledTimes(1);
    });

    it('is not a click when the pointer left by the edge beside it and came back far away', () => {
      draw(15);
      press(0, 100);
      fireEvent.mouseLeave(wrapper(), at(-1, 100));
      letGo(0, 300);
      expectUnheard();
    });

    it('is a click on a map that is not interactive, where a slide moves nothing', () => {
      draw(15, false);
      press(0, 0);
      slide(30, 50);
      letGo(30, 50);
      expect(onMapClick).toHaveBeenCalledTimes(1);
      expect(onMarkerDrag).not.toHaveBeenCalled();
    });
  });
});
