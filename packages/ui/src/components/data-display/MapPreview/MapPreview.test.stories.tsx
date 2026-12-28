import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import type { Meta, StoryObj } from '@storybook/react-vite';
import React from 'react';
import { expect, fn, userEvent, waitFor, within } from 'storybook/test';

import { MapPreview } from './MapPreview';
import type { HeatmapPoint,MapMarker } from './MapPreview.types';
import { PT_BR_MAP_PREVIEW_COPY } from '../../../pt-BR';
import { densityThemeOptions } from '../../../tokens/density';

const meta: Meta<typeof MapPreview> = {
  args: { copy: PT_BR_MAP_PREVIEW_COPY },
  title: 'Media/MapPreview/Tests',
  component: MapPreview,
  parameters: {
    layout: 'centered',
    chromatic: { disableSnapshot: false },
    // Increase timeout for map loading
    test: {
      timeout: 30000, // 30 seconds for map rendering
    },
  },
  tags: ['autodocs', 'test', 'component:MapPreview'],
};

export default meta;
type Story = StoryObj<typeof meta>;

// Test data
const defaultCenter = { lat: 37.7749, lng: -122.4194 };
const testMarkers: MapMarker[] = [
  {
    position: { lat: 37.7749, lng: -122.4194 },
    title: 'Marker 1',
    description: 'First test marker',
    onClick: fn(),
  },
];
const testHeatmapData: HeatmapPoint[] = [{ lat: 37.7749, lng: -122.4194, weight: 0.8 }];

// 1. Basic Interaction Tests
export const BasicInteraction: Story = {
  render: () => (
    <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} interactive={true} showControls={true} zoom={15} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map container to render with extended timeout
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
        return container;
      },
      { timeout: 10000 }
    );

    // Wait for static map view to render
    await waitFor(
      async () => {
        const staticMap = await canvas.findByTestId('static-map-view');
        expect(staticMap).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Verify map controls are present
    const controls = await canvas.findByTestId('map-controls');
    expect(controls).toBeInTheDocument();

    // Verify coordinates display
    const coordsDisplay = await canvas.findByTestId('coordinates-display');
    expect(coordsDisplay).toBeInTheDocument();

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// 2. Marker Interaction Tests
export const MarkerInteraction: Story = {
  render: () => <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} markers={testMarkers} interactive={true} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map to render first
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Test marker renders with extended wait
    await waitFor(
      async () => {
        const markerElement = await canvas.findByTestId('map-marker-0');
        expect(markerElement).toBeInTheDocument();
        return markerElement;
      },
      { timeout: 10000 }
    );

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// 3. Keyboard Navigation Tests
export const KeyboardNavigation: Story = {
  render: () => <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} showControls={true} interactive={true} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map to render and test container is focusable
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
        expect(container).toHaveAttribute('tabIndex', '0');
        return container;
      },
      { timeout: 10000 }
    );

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// 4. Screen Reader Tests
export const ScreenReader: Story = {
  render: () => <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} showControls={true} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map and test ARIA labels
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
        expect(container).toHaveAttribute('role', 'img');
        expect(container).toHaveAttribute('aria-label');
        return container;
      },
      { timeout: 10000 }
    );

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// 5. Focus Management Tests
export const FocusManagement: Story = {
  render: () => <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} showControls={true} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map and test initial focus
    const mapContainer = await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
        return container;
      },
      { timeout: 10000 }
    );

    // The container carries tabIndex={0}, so clicking it should focus it.
    await userEvent.click(mapContainer);
    await waitFor(() => expect(mapContainer).toHaveFocus());

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// A real browser takes the focus from a control that becomes `disabled`.
export const FocusKeptWhenUnavailable: Story = {
  render: () => (
    <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} showControls showSearch zoom={19} animated={false} />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const zoomIn = await canvas.findByTestId('zoom-in-button');
    HTMLElement.prototype.focus.call(zoomIn);
    await userEvent.keyboard('{Enter}');
    await waitFor(() => expect(zoomIn).toHaveAttribute('aria-disabled', 'true'));
    await waitFor(() => expect(zoomIn).toHaveFocus());

    const field = canvas.getByRole('textbox');
    await userEvent.type(field, 'Tokyo{Enter}');
    await waitFor(() => expect(field).toHaveAttribute('aria-busy', 'true'));
    expect(field).toHaveAttribute('aria-disabled', 'true');
    await waitFor(() => expect(field).toHaveFocus());
    await waitFor(() => expect(field).not.toHaveAttribute('aria-busy', 'true'));
    expect(field).not.toHaveAttribute('aria-disabled');
    await waitFor(() => expect(field).toHaveFocus());
    await userEvent.keyboard('!');
    expect(field).toHaveValue('Tokyo!');
  },
};

// A browser gives no press of a really disabled control to the map under it, and
// one that is only said to be unavailable must not either.
export const PressOnUnavailableControl: Story = {
  args: { onMapClick: fn(), onMarkerDrag: fn() },
  render: (args) => (
    <MapPreview {...args} center={defaultCenter} interactive showControls showSearch zoom={20} animated={false} />
  ),
  play: async ({ args, canvasElement }) => {
    const canvas = within(canvasElement);
    const zoomIn = await canvas.findByTestId('zoom-in-button');
    await userEvent.click(zoomIn);
    HTMLElement.prototype.focus.call(zoomIn);
    await userEvent.keyboard('{Enter}');
    await userEvent.keyboard(' ');
    await expect(args.onMapClick).not.toHaveBeenCalled();
    await expect(args.onMarkerDrag).not.toHaveBeenCalled();

    const field = canvas.getByRole('textbox');
    HTMLElement.prototype.focus.call(field);
    await userEvent.keyboard('Tokyo{Enter}');
    await waitFor(() => expect(field).toHaveAttribute('aria-busy', 'true'));
    await userEvent.click(field);
    await expect(args.onMapClick).not.toHaveBeenCalled();
    await expect(args.onMarkerDrag).not.toHaveBeenCalled();
  },
};

// 6. Responsive Design Tests
export const ResponsiveDesign: Story = {
  render: () => <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} height="300px" showControls={true} />,
  globals: { viewport: { value: 'xxs', isRotated: false } },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map to render in mobile viewport
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// On a phone nothing over the map covers another piece. The boxes are the maps'
// own widths, because the layout answers to the space it is given.
const PHONE_MAPS = [
  { width: 320, height: '400px' },
  { width: 390, height: '400px' },
  { width: 320, height: '300px' },
] as const;
const PIECES = [
  'map-compass',
  'map-search',
  'map-scale',
  'coordinates-display',
  'zoom-in-button',
  'zoom-out-button',
  'center-button',
  'map-type-button',
  'fullscreen-button',
];

const overlapsIn = (map: HTMLElement): string[] => {
  const boxes = PIECES.map((id) => ({ id, box: within(map).getByTestId(id).getBoundingClientRect() }));
  return boxes.flatMap((one, index) =>
    boxes
      .slice(index + 1)
      .filter(
        ({ box }) =>
          Math.min(one.box.right, box.right) - Math.max(one.box.left, box.left) > 0.5 &&
          Math.min(one.box.bottom, box.bottom) - Math.max(one.box.top, box.top) > 0.5,
      )
      .map(({ id }) => `${one.id} over ${id}`),
  );
};

export const NothingCoveredOnAPhone: Story = {
  render: (args) => (
    <>
      {PHONE_MAPS.map(({ width, height }) => (
        <div key={`${width}-${height}`} data-testid={`map-${width}-${height}`} style={{ width }}>
          <MapPreview {...args} center={defaultCenter} height={height} showControls showSearch animated={false} />
        </div>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const { width, height } of PHONE_MAPS) {
      const map = await canvas.findByTestId(`map-${width}-${height}`);
      await waitFor(() => expect({ width, height, overlaps: overlapsIn(map) }).toEqual({ width, height, overlaps: [] }));
    }
  },
};

// Wide and low: the scale stands at the far end, where the column of controls
// comes down. From 260 px up it has room under them and keeps that end.
const LOW_MAPS = [200, 220, 240, 260].flatMap((height) => [600, 1280].map((width) => ({ width, height })));

export const ScaleClearOfTheControls: Story = {
  render: (args) => (
    <>
      {LOW_MAPS.map(({ width, height }) => (
        <div key={`${width}-${height}`} data-testid={`map-${width}-${height}`} style={{ width }}>
          <MapPreview {...args} center={defaultCenter} height={`${height}px`} showControls showSearch animated={false} />
        </div>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const { width, height } of LOW_MAPS) {
      const map = await canvas.findByTestId(`map-${width}-${height}`);
      await waitFor(() => expect({ width, height, overlaps: overlapsIn(map) }).toEqual({ width, height, overlaps: [] }));
      const scale = within(map).getByTestId('map-scale').getBoundingClientRect();
      const control = within(map).getByTestId('map-type-button').getBoundingClientRect();
      // A finger's column is taller: on native the scale is beside it on all four.
      const native = within(map).queryAllByTestId('map-chrome').length > 0;
      const beside = scale.right <= control.left;
      expect({ width, height, beside }).toEqual({ width, height, beside: native || height < 260 });
    }
  },
};

// The heat covers the whole map, and the route crosses it: both pass behind the
// words at the bottom, and every control still answers.
const DRAWN_ON = [
  { width: 390, height: '300px' },
  { width: 390, height: '400px' },
  { width: 900, height: '400px' },
] as const;
const CONTROLS = PIECES.filter((id) => id.endsWith('-button'));

const topAt = (map: HTMLElement, id: string, x: number, y: number): boolean => {
  const piece = within(map).getByTestId(id);
  const box = piece.getBoundingClientRect();
  return piece.contains(document.elementFromPoint(box.left + box.width * x, box.top + box.height * y));
};

export const DrawingsBehindTheWords: Story = {
  render: (args) => (
    <>
      <style>
        {'.drawings-heard :is(svg, svg *, [data-testid="coordinates-display"], [data-testid="map-scale"]) { pointer-events: auto !important; }'}
      </style>
      {DRAWN_ON.map(({ width, height }) => (
        <div key={`${width}-${height}`} data-testid={`map-${width}-${height}`} style={{ width }}>
          <MapPreview
            {...args}
            center={defaultCenter}
            height={height}
            showControls
            showRoute
            showHeatmap
            heatmapData={[{ lat: 0, lng: 0, weight: 40 }]}
            animated={false}
          />
        </div>
      ))}
    </>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    for (const { width, height } of DRAWN_ON) {
      const map = await canvas.findByTestId(`map-${width}-${height}`);
      map.scrollIntoView();
      const covered = (ids: string[], places: number[]) =>
        ids.filter((id) => !places.every((place) => topAt(map, id, place, 0.5)));
      await waitFor(() => expect({ width, height, unheard: covered(CONTROLS, [0.5]) }).toEqual({ width, height, unheard: [] }));
      // Only what hears the pointer is found at a point, and a drawing never does.
      map.classList.add('drawings-heard');
      expect({ width, height, covered: covered(['coordinates-display', 'map-scale'], [0.1, 0.5, 0.9]) }).toEqual({
        width,
        height,
        covered: [],
      });
      map.classList.remove('drawings-heard');
    }
  },
};

// Under 208 px the controls and the bottom row stand closer, or the fifth control
// is cut and the scale goes under the search field. The stories below read the
// web's own places: a native control is a finger tall, touches the next and goes
// on in a second column (NATIVE-NOTES.md). They are padded, not centred, so that
// a window narrower than their box makes it narrower too.
const columnIn = (canvasElement: HTMLElement) => {
  const inside = within(canvasElement);
  const map = inside.getByTestId('static-map-view').getBoundingClientRect();
  const boxes = CONTROLS.map((id) => inside.getByTestId(id).getBoundingClientRect());
  const coordinates = inside.getByTestId('coordinates-display').getBoundingClientRect();
  const round = (px: number) => Math.round(px * 10) / 10;
  return {
    top: round((boxes[0]?.top ?? NaN) - map.top),
    right: round(map.right - (boxes[0]?.right ?? NaN)),
    gaps: boxes.slice(1).map((box, index) => round(box.top - (boxes[index]?.bottom ?? NaN))),
    whole: boxes.every((box) => box.top >= map.top && box.bottom <= map.bottom),
    unheard: CONTROLS.filter((id) => !topAt(canvasElement, id, 0.5, 0.5)),
    coordinates: { left: round(coordinates.left - map.left), bottom: round(map.bottom - coordinates.bottom) },
  };
};

export const FiveControlsInAShortMap: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  render: (args) => (
    <div style={{ width: 390, maxWidth: '100%' }}>
      <MapPreview {...args} center={defaultCenter} height="200px" showControls animated={false} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(columnIn(canvasElement)).toEqual({
        top: 8,
        right: 8,
        gaps: [4, 4, 4, 4],
        whole: true,
        unheard: [],
        coordinates: { left: 8, bottom: 8 },
      }),
    );
  },
};

const comfortable = createTheme({ ...densityThemeOptions('comfortable') });

export const ScaleClearOfTheSearchInAShortMap: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  render: (args) => (
    <ThemeProvider theme={comfortable}>
      <div style={{ width: 390, maxWidth: '100%' }}>
        <MapPreview {...args} center={defaultCenter} height="200px" showControls showSearch animated={false} />
      </div>
    </ThemeProvider>
  ),
  play: async ({ canvasElement }) => {
    const box = (id: string) => within(canvasElement).getByTestId(id).getBoundingClientRect();
    await waitFor(() => expect(box('map-scale').top).toBeGreaterThanOrEqual(box('map-search').bottom));
    expect(box('coordinates-display').top).toBeGreaterThanOrEqual(box('map-scale').bottom);
  },
};

export const ControlsAtTheDefaultHeight: Story = {
  tags: ['native-skip'],
  parameters: { layout: 'padded' },
  render: (args) => (
    <div style={{ width: 390, maxWidth: '100%' }}>
      <MapPreview {...args} center={defaultCenter} showControls animated={false} />
    </div>
  ),
  play: async ({ canvasElement }) => {
    await waitFor(() =>
      expect(columnIn(canvasElement)).toEqual({
        top: 16,
        right: 16,
        gaps: [8, 8, 8, 8],
        whole: true,
        unheard: [],
        coordinates: { left: 16, bottom: 16 },
      }),
    );
  },
};

// 7. Theme Variation Tests
export const ThemeVariations: Story = {
  render: () => <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} variant="glass" showControls={true} />,
  parameters: {
    backgrounds: { default: 'dark' },
  },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for glass variant to render
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// 8. Visual State Tests
export const VisualStates: Story = {
  render: () => <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={defaultCenter} mapType="satellite" showControls={true} />,
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for static map view to render with satellite type
    await waitFor(
      async () => {
        const staticMap = await canvas.findByTestId('static-map-view');
        expect(staticMap).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// 9. Performance Tests
export const Performance: Story = {
  render: () => (
    <MapPreview copy={PT_BR_MAP_PREVIEW_COPY}
      center={defaultCenter}
      // Spread deterministically around the centre. These were random offsets,
      // which meant the marker layout — and any snapshot of it — differed on
      // every run.
      markers={Array.from({ length: 5 }, (_, i) => ({
        position: {
          lat: defaultCenter.lat + (i - 2) * 0.02,
          lng: defaultCenter.lng + (2 - i) * 0.02,
        },
        title: `Marker ${i + 1}`,
      }))}
      showControls={true}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map to render with multiple markers
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Verify all markers rendered
    await waitFor(
      async () => {
        const markers = Array.from({ length: 5 }, (_, i) =>
          canvas.queryByTestId(`map-marker-${i}`)
        );
        const renderedMarkers = markers.filter(m => m !== null);
        expect(renderedMarkers.length).toBe(5);
      },
      { timeout: 10000 }
    );

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// 10. Edge Cases Tests
export const EdgeCases: Story = {
  render: () => (
    <MapPreview copy={PT_BR_MAP_PREVIEW_COPY}
      center={{ lat: 90, lng: 180 }}
      zoom={20}
      height="100px"
      markers={[]}
      showControls={true}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map with extreme coordinates to render
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};

// 11. Integration Tests
export const Integration: Story = {
  render: () => (
    <MapPreview copy={PT_BR_MAP_PREVIEW_COPY}
      center={defaultCenter}
      markers={testMarkers}
      showRoute={true}
      showHeatmap={true}
      heatmapData={testHeatmapData}
      showControls={true}
      interactive={true}
    />
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);

    // Wait for map with all features to render
    await waitFor(
      async () => {
        const container = await canvas.findByTestId('map-preview-container');
        expect(container).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Verify marker rendered
    await waitFor(
      async () => {
        const marker = await canvas.findByTestId('map-marker-0');
        expect(marker).toBeInTheDocument();
      },
      { timeout: 10000 }
    );

    // Verify controls rendered
    const controls = await canvas.findByTestId('map-controls');
    expect(controls).toBeInTheDocument();

    // Mark test as passed
    const statusElement = document.createElement('div');
    statusElement.setAttribute('aria-label', 'Status of the test run');
    statusElement.textContent = 'PASS';
    canvasElement.appendChild(statusElement);
  },
};
