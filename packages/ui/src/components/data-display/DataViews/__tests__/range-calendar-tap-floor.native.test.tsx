/**
 * One tap floor (FUT-8990), on native: the range calendar's "Limpar" and the
 * line that holds it are as tall as the shared tap floor, never a 40 of their
 * own. The floor is moved to 52 here, so a copy that went back to 40 fails.
 */
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { PT_BR_DATA_VIEWS_COPY } from '../../../../pt-BR.data-display';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
import { DataViewsCopyProvider } from '../data-views-copy-context';
import { drawnGround } from '../__stories__/drawn-ground';
import { DayRangeCalendar } from '../data-views-core.native';
import { RangePill } from '../data-views-range-pill.native';
import type { RangeFieldConfig } from '../data-views-types';

type Row = { day: string };
const day: RangeFieldConfig<Row> = { id: 'day', kind: 'day', label: 'Data', accessor: (row) => row.day };

/** `colour` as it shows over the opaque `under`: a translucent ink flattened, as the eye reads it. */
function seen(colour: string, under: string): string {
  return blend(under, colour, decomposeColor(colour).values[3] ?? 1);
}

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

  // The platform's seeds by day and by night, a blue and a light brand: "Limpar" is read on the ground drawn
  // under it, the range pill's popover, whose paper is raised by night, bare and pressed (FUT-9056).
  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#3B82F6'],
    ['light', '#FACC15'],
  ] as const)('draws "Limpar" at 4.5:1 or more on its popover and pressed, %s %s (FUT-9056)', async (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(
      <UiProvider theme={theme}>
        <DataViewsCopyProvider copy={PT_BR_DATA_VIEWS_COPY}>
          <RangePill field={day} value={{ min: '2026-10-01', max: '2026-10-15' }} onChange={() => undefined} testIdPrefix="p" />
        </DataViewsCopyProvider>
      </UiProvider>,
    );
    fireEvent.click(screen.getByTestId('p-range-day'));
    const action = await screen.findByTestId('p-range-day-clear');
    const label = within(action).getByText(PT_BR_DATA_VIEWS_COPY.filters.clear);
    const rest = drawnGround(label);
    expect(rest).toBe(getComputedStyle(screen.getByTestId('p-range-day-popover-paper')).backgroundColor);
    expect(getContrastRatio(seen(getComputedStyle(label).color, rest), rest)).toBeGreaterThanOrEqual(4.5);
    // Pressed, the action lays the translucent hover wash under its label, after the Pressable's short press-in delay.
    fireEvent.mouseDown(action, { button: 0, buttons: 1 });
    const face = action.firstElementChild as HTMLElement;
    await waitFor(() => expect(getComputedStyle(face).backgroundColor).toBe(theme.palette.action.hover));
    const pressed = drawnGround(label);
    expect(getContrastRatio(seen(getComputedStyle(label).color, pressed), pressed)).toBeGreaterThanOrEqual(4.5);
  });
});
