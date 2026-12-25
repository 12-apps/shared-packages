/**
 * One tap floor (FUT-8990), on native: the range calendar's "Limpar" and the
 * line that holds it are as tall as the shared tap floor, never a 40 of their
 * own. The floor is moved to 52 here, so a copy that went back to 40 fails.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it, vi } from 'vitest';

import { PT_BR_DATA_VIEWS_COPY } from '../../../../pt-BR.data-display';
import { UiProvider } from '../../../../provider/UiProvider.native';
import { blend, decomposeColor, getContrastRatio } from '../../../../tokens/color';
import { createUiTheme } from '../../../../tokens/theme';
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

  // The platform's seeds by day and by night, and a blue: the action is read on the paper it is laid on (FUT-9056).
  it.each([
    ['light', undefined],
    ['dark', undefined],
    ['light', '#3B82F6'],
  ] as const)('draws "Limpar" at 4.5:1 or more on its paper and pressed, %s %s (FUT-9056)', async (mode, primary) => {
    const theme = createUiTheme({ mode, palette: primary === undefined ? undefined : { primary } });
    render(
      <UiProvider theme={theme}>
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
    const paper = theme.palette.background.paper;
    const { values } = decomposeColor(getComputedStyle(screen.getByText(PT_BR_DATA_VIEWS_COPY.filters.clear)).color);
    const ink = blend(paper, getComputedStyle(screen.getByText(PT_BR_DATA_VIEWS_COPY.filters.clear)).color, values[3] ?? 1);
    expect(getContrastRatio(ink, paper)).toBeGreaterThanOrEqual(4.5);
    // Pressed, the action lays the translucent hover wash under its label: read flattened over the paper.
    const action = screen.getByTestId('range-clear');
    fireEvent.mouseDown(action, { button: 0, buttons: 1 });
    // The press lands after the Pressable's short press-in delay: the wash is the theme's hover, translucent.
    const face = action.firstElementChild as HTMLElement;
    await waitFor(() => expect(getComputedStyle(face).backgroundColor).toBe(theme.palette.action.hover));
    const wash = getComputedStyle(face).backgroundColor;
    const pressed = blend(paper, wash, decomposeColor(wash).values[3] ?? 1);
    expect(getContrastRatio(getComputedStyle(screen.getByText(PT_BR_DATA_VIEWS_COPY.filters.clear)).color, pressed)).toBeGreaterThanOrEqual(4.5);
  });
});
