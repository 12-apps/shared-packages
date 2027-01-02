/** A map's words and marks read at the contrast the theme declares, on native (FUT-8239). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { mapPreviewInkCases } from './map-preview-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { MapPreview } from '../MapPreview.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { PT_BR_MAP_PREVIEW_COPY } from '../../../../pt-BR';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { spelled } from '../../../../tokens/__tests__/painted';
import { glassOf, paneOf } from '../../../../tokens/glass';
import { MAP_SURFACE } from '../../../../tokens/ink.core';
import { mapInk } from '../MapPreview.ink';

/** The gradient is the first drawing inside what it fills. */
const groundIn = (element: Element): Element => element.querySelector('linearGradient')!.closest('svg')!;
/** The edge stands round what cuts the map to its corners. */
const frame = (): Element => screen.getByTestId('map-field').parentElement!.parentElement!;
mapPreviewInkCases({
  MapPreview,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  card: frame,
  face: (control) => control.firstElementChild!,
  tileEdge: (label) => label.previousElementSibling!,
  field: (search) => search.firstElementChild!,
  stopsOf: (svg) =>
    [...svg.querySelectorAll('stop')].map((stop) => glassOf(paneOf(stop.getAttribute('stop-color')!, Number(stop.getAttribute('stop-opacity') ?? 1)))),
  grounds: () => [groundIn(frame()), groundIn(screen.getByTestId('static-map-view')), groundIn(screen.getByTestId('map-tiles'))],
});

const theme = settingTheme('light', 4.5, 3, '#ffe082');
const PLACE = { lat: 10, lng: 20 };
const ink = mapInk(theme, 'satellite', MAP_SURFACE, theme.palette.danger);
const draw = () =>
  render(
    <UiProvider theme={theme}>
      <MapPreview
        copy={PT_BR_MAP_PREVIEW_COPY}
        center={PLACE}
        zoom={12}
        mapType="satellite"
        animated={false}
        showControls
        showRoute
        markers={[{ position: PLACE, title: 'Loja', onClick: () => {} }]}
      />
    </UiProvider>,
  );

it('draws the route and the pins of the stand-in map in the ink held there', () => {
  draw();
  expect(screen.getByTestId('map-route').querySelector('path')!.getAttribute('stroke')).toBe(ink.route);
  const pins = [...screen.getByTestId('static-map-view').querySelectorAll(`svg[fill="${ink.pin}"]`)];
  expect(pins).not.toHaveLength(0);
});

it.each([
  ['the map', 'map-preview-container', () => screen.getByTestId('map-focus-ring').style.borderTopColor],
  ['a marker', 'map-marker-0', () => screen.getByTestId('map-marker-0').style.outlineColor],
  ['a control', 'center-button', () => (screen.getByTestId('center-button').firstElementChild as HTMLElement).style.outlineColor],
])('rings %s in the ink held on the map', (_name, id, ring) => {
  draw();
  fireEvent.keyDown(document.body, { key: 'Tab' });
  act(() => HTMLElement.prototype.focus.call(screen.getByTestId(id)));
  expect(spelled(ring())).toBe(spelled(ink.ring));
});
