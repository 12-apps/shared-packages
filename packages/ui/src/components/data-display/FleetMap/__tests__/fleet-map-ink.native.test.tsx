/** A roster reads at the contrast the theme declares, on native (FUT-8239). */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vitest';

import { fleetMapInkCases } from './fleet-map-ink.cases';
import { Box } from '../../../layout/Box/Box.native';
import { FleetMap } from '../FleetMap.native';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { spelled } from '../../../../tokens/__tests__/painted';
import { FLEET, FLEET_COPY } from '../FleetMap.fixtures';
import { rosterInk } from '../FleetRoster.ink';

fleetMapInkCases({ FleetMap, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });

it('washes the row a finger is on', () => {
  vi.useFakeTimers();
  const theme = settingTheme('light', 4.5, 3);
  render(
    <UiProvider theme={theme}>
      <FleetMap units={FLEET} copy={FLEET_COPY} selectedId="ana" dataTestId="fleet" />
    </UiProvider>,
  );
  const row = screen.getByTestId(`fleet-${FLEET.find(({ id }) => id !== 'ana')!.id}`);
  fireEvent.mouseDown(row, { button: 0 });
  act(() => void vi.advanceTimersByTime(200));
  expect(getComputedStyle(row).backgroundColor).toBe(spelled(rosterInk(theme).hover));
  vi.useRealTimers();
});
