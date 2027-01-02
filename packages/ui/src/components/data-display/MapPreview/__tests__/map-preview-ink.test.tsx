/** A map's words and marks read at the contrast the theme declares, on the web (FUT-8239). */
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { mapPreviewInkCases } from './map-preview-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { MapPreview } from '../MapPreview';
import { UiProvider } from '../../../../provider/UiProvider';
import { PT_BR_MAP_PREVIEW_COPY } from '../../../../pt-BR';
import { pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { colourIn, spelled } from '../../../../tokens/__tests__/painted';
import { seenIn } from '../../../../tokens/__tests__/seen-in';
import { MAP_SURFACE } from '../../../../tokens/ink.core';
import { mapInk, mapPanes } from '../MapPreview.ink';

const card = (): Element => screen.getByTestId('map-preview-container');
const tile = (): Element => screen.getAllByText(/^-?\d+,-?\d+$/)[0]!;
mapPreviewInkCases({
  MapPreview,
  Box,
  wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider>,
  card,
  face: (control) => control,
  tileEdge: (label) => label,
  field: (search) => search.querySelector('.MuiOutlinedInput-root')!,
  stopsOf: (element) => getComputedStyle(element).backgroundImage.match(/rgba?\([^)]*\)|#[0-9a-f]{6}/gi) ?? [],
  grounds: () => [card(), screen.getByTestId('static-map-view'), tile()],
});

const theme = settingTheme('light', 7, 3, '#ffe082');
const PLACE = { lat: 10, lng: 20 };
const ink = mapInk(theme, 'satellite', MAP_SURFACE, theme.palette.danger);
const draw = (markers?: { position: typeof PLACE; title: string }[]) =>
  render(
    <UiProvider theme={theme}>
      <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={PLACE} zoom={12} mapType="satellite" animated={false} showControls showRoute markers={markers} />
    </UiProvider>,
  );

it.each(['zoom-in-button', 'zoom-out-button', 'center-button', 'map-type-button', 'fullscreen-button', 'map-marker-0'])('names %s in a bubble that reads', async (id) => {
  draw([{ position: PLACE, title: 'Loja' }]);
  const named = screen.getByTestId(id);
  fireEvent.mouseOver(id === 'map-marker-0' ? named.querySelector('svg')! : named);
  const bubble = (await screen.findByRole('tooltip')).querySelector('.MuiTooltip-tooltip')!;
  expect(getComputedStyle(bubble).color).toBe(spelled(ink.hint.color));
  expect(getComputedStyle(bubble).backgroundColor).toBe(spelled(ink.hint.backgroundColor));
  expect(seenIn(bubble, pagesOf(theme))).toBeGreaterThanOrEqual(7);
});

it('draws the route and the pins of the stand-in map in the ink held there', () => {
  const { container } = draw();
  expect(container.querySelector('path[stroke-dasharray]')!.getAttribute('stroke')).toBe(ink.route);
  const pins = [...container.querySelectorAll('[data-testid="PlaceIcon"]')];
  expect(pins).not.toHaveLength(0);
  for (const pin of pins) expect(getComputedStyle(pin).color).toBe(spelled(ink.pin));
});

/** jsdom weighs no selector, so a page's `fieldset` reads as the theme's own rule: what the field states for its own edge is read from its sheet. */
const ownEdgeOf = (field: Element): string | undefined => {
  const rules = [...document.styleSheets].flatMap((sheet) => [...sheet.cssRules]).filter((rule): rule is CSSStyleRule => 'selectorText' in rule);
  const own = rules.filter((rule) => rule.selectorText.endsWith('.MuiOutlinedInput-root fieldset') && field.matches(rule.selectorText));
  return own.at(-1)?.style.getPropertyValue('border-color');
};

it('edges the search field in the line of its pane', () => {
  render(
    <UiProvider theme={theme}>
      <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={PLACE} animated={false} showSearch />
    </UiProvider>,
  );
  const edge = ownEdgeOf(screen.getByTestId('map-search').querySelector('fieldset')!);
  expect(colourIn(edge ?? '')).toBe(spelled(mapPanes(theme).edge));
});

it.each([
  ['the centre', undefined, () => screen.getByTestId('map-marker')],
  ['a place', [{ position: PLACE, title: 'Loja' }], () => screen.getByTestId('map-marker-0').querySelector('svg')!],
])('drops the shadow of the marker of %s', (_name, markers, drawn) => {
  render(
    <UiProvider theme={theme}>
      <MapPreview copy={PT_BR_MAP_PREVIEW_COPY} center={PLACE} animated={false} marker={!markers} markers={markers} />
    </UiProvider>,
  );
  expect(colourIn(getComputedStyle(drawn()).getPropertyValue('filter'))).toBe(spelled('rgba(0, 0, 0, 0.3)'));
});
