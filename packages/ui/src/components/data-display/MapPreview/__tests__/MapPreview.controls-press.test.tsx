import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { ThemeProvider, createTheme } from '../../../../mui/styles';
import { EN_US_MAP_PREVIEW_COPY } from '../../../../en-US.data-display';
import { MapPreview } from '../MapPreview';

const onMapClick = vi.fn();
const onMarkerDrag = vi.fn();

const draw = (zoom: number) =>
  render(
    <ThemeProvider theme={createTheme()}>
      <MapPreview
        copy={EN_US_MAP_PREVIEW_COPY}
        center={{ lat: 10, lng: 20 }}
        zoom={zoom}
        interactive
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
});
