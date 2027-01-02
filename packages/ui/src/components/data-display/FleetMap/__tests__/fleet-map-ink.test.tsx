/** A roster reads at the contrast the theme declares, on the web (FUT-8239). */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { fleetMapInkCases } from './fleet-map-ink.cases';
import { Box } from '../../../layout/Box/Box';
import { FleetMap } from '../FleetMap';
import { UiProvider } from '../../../../provider/UiProvider';
import { pagesOf, settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { paintedIn, spelled } from '../../../../tokens/__tests__/painted';
import { FLEET, FLEET_COPY } from '../FleetMap.fixtures';
import { rosterInk } from '../FleetRoster.ink';

fleetMapInkCases({ FleetMap, Box, wrap: (theme, children) => <UiProvider theme={theme}>{children}</UiProvider> });

it('washes the row under the pointer, keeps the selected one, and rings the roster under a brand too light to be seen', () => {
  const theme = settingTheme('light', 4.5, 3, '#ffe082');
  const ink = rosterInk(theme);
  render(
    <UiProvider theme={theme}>
      <FleetMap units={FLEET} copy={FLEET_COPY} selectedId="ana" dataTestId="fleet" />
    </UiProvider>,
  );
  const other = FLEET.find(({ id }) => id !== 'ana')!;
  expect(paintedIn(screen.getByTestId(`fleet-${other.id}`), ':hover', 'background-color')).toBe(spelled(ink.hover));
  expect(paintedIn(screen.getByTestId('fleet-ana'), ':hover', 'background-color')).toBe(spelled(ink.selected));
  const ring = paintedIn(screen.getByTestId('fleet-roster'), ':focus-visible', 'outline');
  expect(ring).toBe(spelled(ink.ring));
  for (const page of pagesOf(theme)) expect(exactSeen(ring, page)).toBeGreaterThanOrEqual(3);
});
