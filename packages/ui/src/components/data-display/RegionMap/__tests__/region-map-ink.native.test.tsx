/** A region map's list and legend read at the contrast the theme declares, on native (FUT-8239). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { focusOn } from './native-stage';
import { regionMapInkCases } from './region-map-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { RegionMap } from '../RegionMap.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { spelled } from '../../../../tokens/__tests__/painted';
import { REGION_MAP_AREAS, REGION_MAP_CENTER, REGION_MAP_COPY } from '../RegionMap.fixtures';
import { aroundInk, drawingInk, rowInk, toggleInk } from '../RegionMap.ink';
import { PIN_PATH } from '../RegionMap.metrics';

regionMapInkCases({ RegionMap, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });

const theme = settingTheme('light', 4.5, 3, '#ffe082');
const AREA = REGION_MAP_AREAS[0]!;
const pin = { at: REGION_MAP_CENTER, label: 'Store', ariaLabel: 'Store pin', onDrop: () => {} };
const draw = () => {
  render(
    <UiProvider theme={theme}>
      <RegionMap regions={[AREA]} center={REGION_MAP_CENTER} pin={pin} copy={REGION_MAP_COPY} listMode="collapsed" onToggle={() => {}} dataTestId="map" />
    </UiProvider>,
  );
  const toggle = screen.getByTestId('map-list-toggle');
  fireEvent.click(toggle);
  return { toggle, row: screen.getByTestId(`map-row-${AREA.id}`) };
};

it.each(['toggle', 'row'] as const)('rings the %s under a brand too light to be seen', async (stop) => {
  const target = draw()[stop];
  fireEvent.keyDown(document.body, { key: 'Tab' });
  await focusOn(target);
  const ring = (target.firstElementChild as HTMLElement).style.outlineColor;
  expect(spelled(ring)).toBe(spelled(aroundInk(theme).pin));
  for (const page of pagesOf(theme)) expect(exactSeen(ring, page)).toBeGreaterThanOrEqual(3);
});

it.each([
  ['the row', 'row', (row: HTMLElement) => row.firstElementChild!.firstElementChild!, rowInk(theme, false, false).pressedGround],
  ['the button that opens the list', 'toggle', (toggle: HTMLElement) => toggle.firstElementChild!, toggleInk(theme, theme.palette.action.hover).wash],
] as const)('washes %s a finger is on', (_name, stop, washed, wash) => {
  const target = draw()[stop];
  vi.useFakeTimers();
  fireEvent.mouseDown(target, { button: 0 });
  act(() => void vi.advanceTimersByTime(200));
  expect(getComputedStyle(washed(target)).backgroundColor).toBe(spelled(wash));
  vi.useRealTimers();
});

it('edges a row, and draws the hatch of the legend, in the inks held around the map', () => {
  const { row } = draw();
  const { line, hatch } = aroundInk(theme);
  expect(getComputedStyle(row.firstElementChild!.firstElementChild!).borderTopColor).toBe(spelled(line));
  const swatch = screen.getByText(REGION_MAP_COPY.legendExcluded).previousElementSibling!;
  expect(getComputedStyle(swatch).backgroundColor).toBe(spelled(hatch));
  expect(swatch.querySelector('path')!.getAttribute('stroke')).toBe(line);
});

it("rings the pin in the drawing's own ink", async () => {
  draw();
  const target = screen.getByTestId('map-pin');
  fireEvent.keyDown(document.body, { key: 'Tab' });
  await focusOn(target);
  expect(getComputedStyle(target).outlineColor).toBe(spelled(drawingInk(theme).pin));
});

it("fills the pin in the drawing's own ink", () => {
  draw();
  expect(screen.getByTestId('map-pin').querySelector(`path[d="${PIN_PATH}"]`)!.getAttribute('fill')).toBe(drawingInk(theme).pin);
});
