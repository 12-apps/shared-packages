/** A region map's list and legend read at the contrast the theme declares, on the web (FUT-8239). */
import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { regionMapInkCases } from './region-map-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { RegionMap } from '../RegionMap';
import { UiProvider } from '../../../../provider/UiProvider';
import { pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { paintedIn, spelled } from '../../../../tokens/__tests__/painted';
import { roleTyped } from '../../../../tokens/role-paint';
import { REGION_MAP_AREAS, REGION_MAP_CENTER, REGION_MAP_COPY } from '../RegionMap.fixtures';
import { aroundInk, drawingInk, rowInk, toggleInk } from '../RegionMap.ink';

regionMapInkCases({ RegionMap, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });

const theme = settingTheme('light', 4.5, 3, '#ffe082');
const regions = REGION_MAP_AREAS.slice(0, 2).map((area, index) => ({ ...area, excluded: index === 1 }));
const pin = { at: REGION_MAP_CENTER, label: 'Store', ariaLabel: 'Store pin', onDrop: () => {} };
const draw = () =>
  render(
    <UiProvider theme={theme}>
      <RegionMap regions={regions} center={REGION_MAP_CENTER} pin={pin} copy={REGION_MAP_COPY} listMode="collapsed" onToggle={() => {}} dataTestId="map" />
    </UiProvider>,
  );

it.each([
  ['a row', 0, false],
  ['an excluded row', 1, true],
] as const)('rings %s under a brand too light to be seen, and washes it under the pointer', (_name, index, excluded) => {
  draw();
  fireEvent.click(screen.getByTestId('map-list-toggle'));
  const row = screen.getByTestId(`map-row-${regions[index]!.id}`);
  const ring = paintedIn(row, '.Mui-focusVisible', 'outline');
  expect(ring).toBe(spelled(aroundInk(theme).pin));
  for (const page of pagesOf(theme)) expect(exactSeen(ring, page)).toBeGreaterThanOrEqual(3);
  const ink = rowInk(theme, excluded, false);
  for (const state of [':hover', '.Mui-focusVisible']) expect(paintedIn(row, state, 'background-color')).toBe(spelled(excluded ? ink.ground! : ink.pressedGround));
  if (excluded) expect(paintedIn(row, ':active', 'background-color')).toBe(spelled(ink.pressedGround));
});

it('edges a row in the line held around the map', () => {
  draw();
  fireEvent.click(screen.getByTestId('map-list-toggle'));
  expect(paintedIn(screen.getByTestId(`map-row-${regions[0]!.id}`), '', 'border-color')).toBe(spelled(aroundInk(theme).line));
});

it('washes the button that opens the list under the pointer', () => {
  draw();
  const { wash } = toggleInk(theme, roleTyped(theme.palette.primary, 0.04));
  expect(paintedIn(screen.getByTestId('map-list-toggle'), ':hover', 'background-color')).toBe(spelled(wash));
});

it('hatches the swatch of the legend in the inks held around the map', () => {
  draw();
  const { line, hatch } = aroundInk(theme);
  const swatch = screen.getByText(REGION_MAP_COPY.legendExcluded).previousElementSibling!;
  const painted = getComputedStyle(swatch).backgroundImage.match(/rgba?\([^)]*\)|#[0-9a-f]{6}/gi) ?? [];
  expect([...new Set(painted.map(spelled))]).toEqual([spelled(line), spelled(hatch)]);
});

it("rings the pin in the drawing's own ink", () => {
  draw();
  expect(paintedIn(screen.getByTestId('map-pin'), ':focus-visible', 'outline-color')).toBe(spelled(drawingInk(theme).pin));
});
