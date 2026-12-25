/**
 * One tap floor (FUT-8990), on native: the range calendar's "Limpar" and the
 * line that holds it are as tall as the shared tap floor, never a 40 of their
 * own. The floor is moved to 52 here, so a copy that went back to 40 fails.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { PT_BR_DATA_VIEWS_COPY } from '../../../../pt-BR.data-display';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { DataViewsCopyProvider } from '../data-views-copy-context';
import { DayRangeCalendar } from '../data-views-core.native';

vi.mock('../../../../platform/tap-reach', () => ({
  TAP_FLOOR_PX: 52,
  tapReach: (size: number): number => Math.max(0, Math.ceil((52 - size) / 2)),
}));

describe('DayRangeCalendar (native): "Limpar" follows the shared tap floor', () => {
  it('holds the line and the button at the floor', () => {
    render(
      <UiProvider>
        <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
          <DayRangeCalendar
            fieldLabel="Data"
            value={{}}
            onChange={() => undefined}
            months={1}
            viewKey="v"
            testId="range"
            summary="Data: 01/10–15/10"
            onClear={() => undefined}
          />
        </DataViewsCopyProvider>
      </UiProvider>,
    );
    expect(screen.getByTestId('range-calendar-line')).toHaveStyle({ minHeight: '52px' });
    expect(screen.getByTestId('range-clear').firstElementChild).toHaveStyle({ minHeight: '52px' });
  });
});
