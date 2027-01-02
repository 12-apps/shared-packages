import { cleanup, render, screen, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { PT_BR_MAP_PREVIEW_COPY } from '../../../../pt-BR';
import { cardGround, type Ground, surfaceGround, tileGround } from '../mapGround';
import { mapPanes } from '../MapPreview.ink';
import type { MapPreviewProps, MapType } from '../MapPreview.types';
import { CONTRAST_SETTINGS, pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { spelled } from '../../../../tokens/__tests__/painted';
import type { Renderer } from '../../../../tokens/__tests__/reads-on-grounds';
import { glassOf, paneOf } from '../../../../tokens/glass';
import { paintedOver } from '../../../../tokens/hold-contrast';
import { MAP_SURFACE } from '../../../../tokens/ink.core';
import type { UiTheme } from '../../../../tokens/theme';

type Drawn = Pick<MapPreviewProps, 'copy' | 'center' | 'zoom' | 'mapType' | 'variant' | 'showControls' | 'showRoute' | 'animated' | 'marker' | 'markers' | 'showSearch' | 'searchPlaceholder'>;

const PLACE = { lat: 10, lng: 20 };
const TYPES: MapType[] = ['roadmap', 'satellite', 'terrain'];
/** Undefined is the package's own brand; the others read as a mark on the light page alone, on the dark one alone, or on neither. */
const BRANDS = [undefined, '#1565c0', '#90caf9', '#777777'];

const washes = (stops: Ground): string[] => stops.map(({ color, opacity }) => glassOf(paneOf(color, opacity)));

/** Every colour a tile may show, over each of `behind`: the card, the map's surface and the tile, as both renderers lay them. */
const mapGrounds = (theme: UiTheme, mapType: MapType, glass: boolean, behind: readonly string[]): string[] =>
  [cardGround(theme.palette.background.paper, glass), surfaceGround(mapType, theme, MAP_SURFACE), tileGround(mapType, theme, MAP_SURFACE)].reduce<string[]>(
    (under, stops) => paintedOver(washes(stops), under),
    [...behind],
  );

const colorOf = (element: Element): string => getComputedStyle(element).color;
/** The web's glyph takes the colour of its element, the native one names its own. */
const glyphOf = (parent: Element): string => {
  const svg = parent.querySelector('svg')!;
  return svg.getAttribute('fill') ?? colorOf(svg);
};
const groundOf = (element: Element): string => {
  const { backgroundColor } = getComputedStyle(element);
  return backgroundColor || getComputedStyle(element).background;
};

interface MapRenderer extends Renderer {
  MapPreview: React.ComponentType<Drawn>;
  /** The element that carries the map's own card: its edge and, on the web, its ground. */
  card: () => Element;
  /** A control's face, the edge of a tile beside its label, and the field's pane with the edge of its own. */
  face: (control: Element) => Element;
  tileEdge: (label: Element) => Element;
  field: (search: Element) => Element;
  /** The colours of a ground's two stops, as `element` paints them. */
  stopsOf: (element: Element) => string[];
  /** What holds the ground of the card, the surface and a tile. */
  grounds: () => readonly [Element, Element, Element];
}

/** What a map writes and marks on its own ground and on the panes that stand over it (FUT-8239). */
export function mapPreviewInkCases({ MapPreview, Box, wrap, card, face, tileEdge, field, stopsOf, grounds }: MapRenderer): void {
  const scenes = TYPES.flatMap((mapType) => [
    ...BRANDS.map((brand) => ({ mapType, brand, variant: 'default', inside: false }) as const),
    { mapType, brand: undefined, variant: 'glass', inside: false } as const,
    { mapType, brand: undefined, variant: 'glass', inside: true } as const,
  ]);
  describe.each(CONTRAST_SETTINGS)('MapPreview, %s, words at %s and marks at %s', (mode, text, nonText) => {
    it.each(scenes)('reads on a $mapType map, $variant, brand $brand, in a filled Box $inside', ({ mapType, brand, variant, inside }) => {
      const theme = settingTheme(mode, text, nonText, brand);
      const map = (props: Partial<Drawn>) => (
        <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={PLACE} zoom={12} mapType={mapType} variant={variant} animated={false} showControls showRoute {...props} />
      );
      const draw = (props: Partial<Drawn>) => render(wrap(theme, inside ? <Box bg="primary">{map(props)}</Box> : map(props)));
      const ground = mapGrounds(theme, mapType, variant === 'glass', inside ? [theme.palette.primary.main] : pagesOf(theme));
      const reads = (name: string, ink: string, on: readonly string[], min: number): void => {
        // Under glass over a mid-tone fill, and on the mid grey tiles of a road map by night, neither black nor white makes 7:
        // there the ink reads as well as the better of the two.
        const best = inside || name === 'tile label' ? Math.max(...['#fff', '#000'].map((absolute) => Math.min(...on.map((under) => exactSeen(absolute, under))))) - 0.01 : min;
        for (const under of on) expect(exactSeen(ink, under), `${name} ${ink} on ${under}`).toBeGreaterThanOrEqual(Math.min(min, best));
      };
      const pane = (element: Element): string[] => paintedOver([groundOf(element)], ground);

      draw({ marker: true });
      const coordinates = screen.getByTestId('coordinates-display');
      const scale = screen.getByTestId('map-scale');
      for (const line of coordinates.children) reads('coordinates', colorOf(line), pane(coordinates), text);
      reads('scale', colorOf(within(scale).getByText(/\d/)), pane(scale), text);
      reads('scale rule', groundOf(scale.firstElementChild!), pane(scale), nonText);
      reads('tile label', colorOf(screen.getAllByText(/^-?\d+,-?\d+$/)[0]!), ground, text);
      const compass = screen.getByTestId('map-compass');
      reads('compass', glyphOf(compass), pane(compass), nonText);
      const control = screen.getByTestId('center-button');
      const face = glyphOf(control);
      const facePane = groundOf(control) === 'rgba(0, 0, 0, 0)' || groundOf(control) === '' ? control.firstElementChild! : control;
      reads('control', face, [...pane(facePane), theme.palette.background.paper], nonText);
      reads('centre marker', glyphOf(screen.getByTestId('map-marker')), ground, nonText);
      cleanup();

      draw({ markers: [{ position: PLACE, title: 'Loja' }] });
      reads('marker', glyphOf(screen.getByTestId('map-marker-0')), ground, nonText);
      cleanup();
    });
  });

  const theme = settingTheme('light', 4.5, 3);
  const panes = mapPanes(theme);
  const tileLabel = (): Element => screen.getAllByText(/^-?\d+,-?\d+$/)[0]!;
  const draw = (props: Partial<Drawn>) =>
    render(wrap(theme, <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={PLACE} zoom={12} mapType="satellite" animated={false} showControls showSearch marker {...props} />));
  it.each([
    ['the card', card, panes.cardEdge(false), 'default'],
    ['the card of glass', card, panes.cardEdge(true), 'glass'],
    ['the coordinates', () => screen.getByTestId('coordinates-display'), panes.edge, 'default'],
    ['a control', () => face(screen.getByTestId('center-button')), panes.edge, 'default'],
    ['a tile', () => tileEdge(tileLabel()), panes.tileEdge, 'default'],
  ] as const)('edges %s in its own line', (_name, part, line, variant) => {
    draw({ variant });
    expect(getComputedStyle(part()).borderTopColor).toBe(spelled(line));
  });
  it('lays the search field on its pane', () => {
    draw({});
    expect(spelled(groundOf(field(screen.getByTestId('map-search'))))).toBe(spelled(panes.solid));
  });
  it.each(TYPES)('paints the card, the surface and the tiles of a %s map in their own grounds', (mapType) => {
    draw({ mapType });
    const own = [cardGround(theme.palette.background.paper, false), surfaceGround(mapType, theme, MAP_SURFACE), tileGround(mapType, theme, MAP_SURFACE)];
    expect(grounds().map((element) => stopsOf(element).map(spelled))).toEqual(own.map((stops) => washes(stops).map(spelled)));
  });
  it('paints a terrain map, and the tiles of a satellite one, in the colours the tokens hold', () => {
    const { terrainFrom, terrainTo, terrainTileFrom, terrainTileTo, satelliteTileFrom, satelliteTileTo } = MAP_SURFACE;
    const inGlass = (from: [string, number], to: [string, number]): string[] => [from, to].map(([color, opacity]) => spelled(glassOf(paneOf(color, opacity))));
    const { unmount } = draw({ mapType: 'terrain' });
    const [, surface, tile] = grounds();
    expect(stopsOf(surface).map(spelled)).toEqual(inGlass([terrainFrom, 0.2], [terrainTo, 0.3]));
    expect(stopsOf(tile).map(spelled)).toEqual(inGlass([terrainTileFrom, 0.1], [terrainTileTo, 0.1]));
    unmount();
    draw({ mapType: 'satellite' });
    expect(stopsOf(grounds()[2]).map(spelled)).toEqual(inGlass([satelliteTileFrom, 0.9], [satelliteTileTo, 0.9]));
  });
}
