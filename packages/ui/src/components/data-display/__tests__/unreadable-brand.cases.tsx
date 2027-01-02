import { render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { PT_BR_MAP_PREVIEW_COPY } from '../../../pt-BR';
import { colourIn, spelled } from '../../../tokens/__tests__/painted';
import { DATA_VIZ_NEON } from '../../../tokens/ink.core';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';
import { chartInk, type ChartPaints } from '../Chart/Chart.ink';
import type { ChartProps } from '../Chart/Chart.types';
import { REGION_MAP_AREAS, REGION_MAP_CENTER, REGION_MAP_COPY } from '../RegionMap/RegionMap.fixtures';
import { rowInk } from '../RegionMap/RegionMap.ink';
import type { RegionMapListMode } from '../RegionMap/RegionMap.types';
import { actionInk, dotInk } from '../Timeline/Timeline.ink';
import { barWord } from '../TimingDiagram/TimingDiagram.ink';

/** Colours a host may write that the package cannot read a number from. */
const UNREADABLE = ['color(display-p3 0.2 0.4 0.9)', 'var(--brand)', 'transparent', 'red'];
/** Those of them that cover what they are painted on. */
export const OPAQUE = UNREADABLE.filter((color) => color !== 'transparent');

type Kit = Record<'Chart' | 'MapPreview' | 'RegionMap' | 'Timeline', React.ElementType>;

const chart = (Chart: React.ElementType, look: Partial<ChartProps>): React.ReactElement => (
  <Chart title="Sales" type="bar" animate={false} data={[{ name: 'Mon', a: 10 }]} series={[{ dataKey: 'a' }]} {...look} />
);

/** `compact` has no button of MUI's, which calculates its own hover from the brand and reads fewer colours than a browser. */
const timeline = (Timeline: React.ElementType, color?: string): React.ReactElement => (
  <Timeline variant="compact" animated={false} items={[{ id: '1', title: 'Paid', timestamp: 'now', ...(color ? { color } : {}) }]} />
);

const [EXCLUDED, ...SERVED] = REGION_MAP_AREAS;
const regions = (RegionMap: React.ElementType): React.ReactElement => (
  <RegionMap regions={[{ ...EXCLUDED, excluded: true }, ...SERVED]} center={REGION_MAP_CENTER} copy={REGION_MAP_COPY} listMode="shown" onToggle={() => undefined} dataTestId="map" />
);

const map = (MapPreview: React.ElementType, mapType: string): React.ReactElement => (
  <MapPreview center={{ lat: 10, lng: 20 }} mapType={mapType} animated={false} copy={PT_BR_MAP_PREVIEW_COPY} />
);

/** `listMode` is how the map drawn in the brand lists its regions: an open list on the web is MUI's `Chip`, which reads fewer colours than a browser. `wrap` draws the scene under the theme, as the host's provider does on that renderer; `inkOf` reads the colour a dot's glyph is drawn in there. */
export const drawsUnreadableColours = ({ Chart, MapPreview, RegionMap, Timeline }: Kit, listMode: (color: string) => RegionMapListMode, wrap: (theme: UiTheme, scene: React.ReactElement) => React.ReactElement, inkOf: (glyph: HTMLElement) => string): void => {
  describe.each(UNREADABLE)('a colour the package cannot read: %s', (color) => {
    const seed = { main: color, light: color, dark: color, contrastText: '#ffffff' };
    const scenes: [string, React.ReactElement, boolean][] = [
      ['Chart', chart(Chart, {}), true],
      ['Chart that glows', chart(Chart, { glow: true }), true],
      ['Timeline', timeline(Timeline), true],
      ['RegionMap', <RegionMap regions={REGION_MAP_AREAS} center={REGION_MAP_CENTER} copy={REGION_MAP_COPY} listMode={listMode(color)} onToggle={() => undefined} dataTestId="map" />, true],
      ['Timeline item', timeline(Timeline, color), false],
    ];

    it.each(scenes)('%s is drawn', (_name, scene, asBrand) => {
      for (const mode of ['light', 'dark'] as const) {
        const theme = createUiTheme({ mode, ...(asBrand ? { palette: { primary: seed } } : {}) });
        const { container, unmount } = render(wrap(theme, scene));
        expect(container.textContent).not.toBe('');
        unmount();
      }
    });
  });

  // What is painted over the whole ground in such a colour leaves nothing to hold an ink on: the ink is drawn as asked.
  describe.each(OPAQUE)('an ink on a fill of %s is the one asked for', (color) => {
    const seed = { main: color, light: color, dark: color, contrastText: '#ffffff' };
    const drawn = (theme: UiTheme, scene: React.ReactElement, read: () => string, asked: string): void => {
      const { unmount } = render(wrap(theme, scene));
      expect(colourIn(read())).toBe(spelled(asked));
      unmount();
    };

    describe.each(['light', 'dark'] as const)('%s', (mode) => {
      it.each([['the brand', undefined], ['an entry', color]])('the glyph of a dot coloured by %s', (_by, given) => {
        const theme = createUiTheme({ mode, ...(given ? {} : { palette: { primary: seed } }) });
        drawn(theme, timeline(Timeline, given), () => inkOf(screen.getByTestId('item-icon-default')), theme.palette.background.paper);
      });

      it('the name on an excluded row', () => {
        const plain = createUiTheme({ mode });
        const theme = { ...plain, palette: { ...plain.palette, text: { ...plain.palette.text, primary: color } } };
        expect(rowInk(theme, true, false)).toMatchObject({ ground: color, name: theme.palette.background.paper, detail: theme.palette.background.paper });
        if (listMode(color) !== 'shown') return;
        const name = (): HTMLElement => within(screen.getByTestId(`map-row-${EXCLUDED?.id}`)).getByText(EXCLUDED?.name ?? '');
        drawn(theme, regions(RegionMap), () => getComputedStyle(name()).color, theme.palette.background.paper);
      });

      it.each(['roadmap', 'satellite', 'terrain'])('the coordinates of a %s', (mapType) => {
        const theme = createUiTheme({ mode, palette: { background: { paper: color } } });
        drawn(theme, map(MapPreview, mapType), () => getComputedStyle(screen.getByText(/10\.000000/)).color, theme.palette.text.primary);
      });

      it('the title, the ticks and the series of a neon chart, and the time on a bar', () => {
        const theme = createUiTheme({ mode });
        const { primary } = theme.palette;
        const paints: ChartPaints = { neon: { ...DATA_VIZ_NEON, ground: color }, accent: primary, roles: [primary] };
        const { title, tick, series } = chartInk(theme, { variant: 'neon' }, paints);
        expect({ title, tick, series }).toEqual({ title: DATA_VIZ_NEON.accent, tick: DATA_VIZ_NEON.accent, series: DATA_VIZ_NEON.series });
        for (const share of [1, 0.8]) expect(barWord(theme, color, share)).toBe('#fff');
      });

      it('the far end of a dot, as the brand gives it', () => {
        const theme = createUiTheme({ mode, palette: { primary: { ...seed, light: '#42a5f5' } } });
        expect(dotInk(theme)).toMatchObject({ stops: [color, '#42a5f5'], glyph: theme.palette.background.paper });
      });

      it('the label of the button of an entry, whose sweep has one such end', () => {
        const stops = [color, '#764ba2'];
        expect(actionInk(createUiTheme({ mode }), stops)).toEqual({ label: '#fff', fills: stops });
      });
    });
  });
};
