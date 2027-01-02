/** The centre of a region map, drawn as a dot, under a brand too light to be seen (FUT-8239). */
import { render, screen } from '@testing-library/react';
import { expect, it } from 'vitest';

import { REGION_MAP_AREAS, REGION_MAP_CENTER, REGION_MAP_COPY } from '../RegionMap.fixtures';
import { RegionMap } from '../RegionMap';
import { UiProvider } from '../../../../provider/UiProvider';
import { settingTheme } from '../../../../tokens/__tests__/contrast-settings';
import { exactSeen } from '../../../../tokens/__tests__/measure';

const theme = settingTheme('light', 4.5, 3, '#ffe082');

it('holds the centre dot on the paper', () => {
  render(
    <UiProvider theme={theme}>
      <RegionMap regions={REGION_MAP_AREAS} center={REGION_MAP_CENTER} copy={REGION_MAP_COPY} listMode="none" dataTestId="map" />
    </UiProvider>,
  );
  expect(exactSeen(screen.getByTestId('map-center').getAttribute('fill')!, theme.palette.background.paper)).toBeGreaterThanOrEqual(3);
});
