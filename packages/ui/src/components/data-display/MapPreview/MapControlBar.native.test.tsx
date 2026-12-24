import { render } from '@testing-library/react';
import * as React from 'react';
import { Platform } from 'react-native';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { MapControlBar } from './MapControlBar.native';
import { MAX_ZOOM, MIN_ZOOM } from './MapPreview.constants';
import { EN_US_MAP_PREVIEW_COPY } from '../../../en-US.data-display';
import { UiProvider } from '../../../provider/UiProvider.native';

/** What each button was given last: a device reads these props, never an attribute. */
const given = vi.hoisted(() => new Map<unknown, Record<string, unknown>>());

vi.mock('react-native', async (importOriginal) => {
  const actual = await importOriginal<typeof import('react-native')>();
  const Pressable = React.forwardRef<unknown, Record<string, unknown>>(function Pressable(props, ref) {
    given.set(props.testID, props);
    return React.createElement(actual.Pressable as React.ElementType, { ...props, ref });
  });
  return { ...actual, Pressable };
});

const drawAt = (zoom: number) =>
  render(
    <UiProvider>
      <MapControlBar
        copy={EN_US_MAP_PREVIEW_COPY}
        zoom={zoom}
        mapType="roadmap"
        height={400}
        fullscreen={false}
        fullscreenRef={null}
        onZoomIn={vi.fn()}
        onZoomOut={vi.fn()}
        onCenter={vi.fn()}
        onToggleMapType={vi.fn()}
        onToggleFullscreen={vi.fn()}
      />
    </UiProvider>,
  );

describe('MapControlBar on a device', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    given.clear();
  });

  it.each([
    { zoom: MAX_ZOOM, zoomIn: true, zoomOut: undefined },
    { zoom: MIN_ZOOM, zoomIn: undefined, zoomOut: true },
    { zoom: 12, zoomIn: undefined, zoomOut: undefined },
  ])('tells the reader which zoom button is off at zoom $zoom', ({ zoom, zoomIn, zoomOut }) => {
    vi.spyOn(Platform, 'OS', 'get').mockReturnValue('ios');
    drawAt(zoom);
    expect({
      zoomIn: given.get('zoom-in-button')?.['aria-disabled'],
      zoomOut: given.get('zoom-out-button')?.['aria-disabled'],
    }).toEqual({ zoomIn, zoomOut });
    expect(given.size).toBe(5);
  });
});
