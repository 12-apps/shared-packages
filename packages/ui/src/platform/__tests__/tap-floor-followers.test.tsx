/**
 * One tap floor (FUT-8990): every component that holds a fingertip's target
 * reads `TAP_FLOOR_PX` (and `tapReach`) from `platform/tap-reach`, never a 40
 * of its own. The floor is moved to 52 here, so a component that went back to
 * its own literal keeps 40 and fails its line.
 */
import { createTheme, ThemeProvider } from '@mui/material/styles/index.js';
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { ALERT_DIALOG_BUTTON_HEIGHT } from '../../components/data-display/AlertDialog/AlertDialog.metrics';
import { BANNER_CONTROL_MIN } from '../../components/data-display/Banner/Banner.metrics';
import { DataViewsCopyProvider } from '../../components/data-display/DataViews/data-views-copy-context';
import { DayRangeCalendar } from '../../components/data-display/DataViews/data-views-range-calendar';
import { RETRY_MIN_HEIGHT } from '../../components/data-display/ErrorState/ErrorState.metrics';
import { DAY_RULER_METRICS } from '../../components/data-display/DayRuler/DayRuler.metrics';
import { SCHEDULE_NAME_METRICS } from '../../components/data-display/ScheduleGrid/ScheduleGrid.metrics';
import { chipTapSlop } from '../../components/data-display/Chip/Chip.look.native';
import { CHIP_DELETE_TARGET_PX, CHIP_SIZES, CHIP_TAP_FLOOR_PX } from '../../components/data-display/Chip/Chip.metrics';
import {
  STACKED_MODAL_ICON,
  STACKED_MODAL_ICON_HIT_SLOP,
  STACKED_MODAL_TAP_FLOOR_PX,
} from '../../components/feedback/StackedModal/StackedModal.metrics';
import { INLINE_TAP_HEIGHT } from '../../components/form/Button/Button.metrics';
import { HEADER_BUTTON_MIN_TAP } from '../../components/form/HeaderButton/HeaderButton.metrics';
import { OTP_FIT_MIN_HEIGHT_PX } from '../../components/form/InputOTP/InputOTP.metrics';
import { NATIVE_SELECT_MIN_HEIGHT } from '../../components/form/NativeSelect/NativeSelect.metrics';
import { RichTextEditor } from '../../components/form/RichTextEditor';
import { ROW_TAP_FLOOR_PX } from '../../components/form/SearchPalette/SearchPalette.metrics';
import { TAP_TARGET_MIN } from '../../components/form/Switch/Switch.metrics';
import { FIT_PART } from '../../components/form/ToggleGroup/ToggleGroup.metrics';
import { MULTI_SELECT } from '../../components/layout/ContentToolbar/MultiSelectDropdown.metrics';
import { SETTING_CARD } from '../../components/layout/SettingCard/SettingCard.metrics';
import { TargetCard } from '../../components/layout/TargetCard/TargetCard';
import { TAB_CLOSE } from '../../components/navigation/Tabs/Tabs.metrics';
import { COPY_BUTTON_SIZE, COPYABLE_PADDING_RIGHT } from '../../components/typography/Code/Code.metrics';
import { PT_BR_DATA_VIEWS_COPY } from '../../pt-BR.data-display';

const MOVED_FLOOR = 52;

vi.mock('../tap-reach', () => ({
  TAP_FLOOR_PX: 52,
  tapReach: (size: number): number => Math.max(0, Math.ceil((52 - size) / 2)),
}));

afterEach(cleanup);

/** Every CSS text emotion wrote, at-rules included. */
const emitted = (): string => [...document.querySelectorAll('style')].map((tag) => tag.textContent ?? '').join('\n');

describe('the shared tap floor', () => {
  it('is the floor of every exported tap-target number', () => {
    expect({
      CHIP_TAP_FLOOR_PX,
      CHIP_DELETE_TARGET_PX,
      STACKED_MODAL_TAP_FLOOR_PX,
      ROW_TAP_FLOOR_PX,
      HEADER_BUTTON_MIN_TAP,
      TAP_TARGET_MIN,
      INLINE_TAP_HEIGHT,
      infoTapTarget: SETTING_CARD.infoTapTarget,
      tabCloseTarget: TAB_CLOSE.target,
      clearTarget: MULTI_SELECT.pill.clearTarget,
      scheduleNameHitArea: SCHEDULE_NAME_METRICS.button.hitArea,
      dayRulerBlockHitArea: DAY_RULER_METRICS.block.hitArea,
      toggleFitMinWidth: FIT_PART.minWidth,
      toggleFitMinHeight: FIT_PART.minHeight,
      COPY_BUTTON_SIZE,
      ALERT_DIALOG_BUTTON_HEIGHT,
      BANNER_CONTROL_MIN,
      RETRY_MIN_HEIGHT,
      OTP_FIT_MIN_HEIGHT_PX,
      NATIVE_SELECT_MIN_HEIGHT,
    }).toEqual({
      CHIP_TAP_FLOOR_PX: MOVED_FLOOR,
      CHIP_DELETE_TARGET_PX: MOVED_FLOOR,
      STACKED_MODAL_TAP_FLOOR_PX: MOVED_FLOOR,
      ROW_TAP_FLOOR_PX: MOVED_FLOOR,
      HEADER_BUTTON_MIN_TAP: MOVED_FLOOR,
      TAP_TARGET_MIN: MOVED_FLOOR,
      INLINE_TAP_HEIGHT: MOVED_FLOOR,
      infoTapTarget: MOVED_FLOOR,
      tabCloseTarget: MOVED_FLOOR,
      clearTarget: MOVED_FLOOR,
      scheduleNameHitArea: MOVED_FLOOR,
      dayRulerBlockHitArea: MOVED_FLOOR,
      toggleFitMinWidth: MOVED_FLOOR,
      toggleFitMinHeight: MOVED_FLOOR,
      COPY_BUTTON_SIZE: MOVED_FLOOR,
      ALERT_DIALOG_BUTTON_HEIGHT: MOVED_FLOOR,
      BANNER_CONTROL_MIN: MOVED_FLOOR,
      RETRY_MIN_HEIGHT: MOVED_FLOOR,
      OTP_FIT_MIN_HEIGHT_PX: MOVED_FLOOR,
      NATIVE_SELECT_MIN_HEIGHT: MOVED_FLOOR,
    });
  });

  it('is what a hand-sized press area reaches', () => {
    expect(CHIP_SIZES.small.height + 2 * (chipTapSlop(CHIP_SIZES.small, true, true) ?? 0)).toBe(MOVED_FLOOR);
    expect(STACKED_MODAL_ICON.size + 2 * STACKED_MODAL_ICON.padding + 2 * STACKED_MODAL_ICON_HIT_SLOP).toBe(MOVED_FLOOR);
    // The [i]'s 16px glyph gives back exactly what its target grew by, above and below.
    expect(16 - 2 * SETTING_CARD.infoTapMarginBlock).toBe(MOVED_FLOOR);
    // A copyable Code block keeps its inset, the button and the gap free on the right: 8 + 52 + 12.
    expect(COPYABLE_PADDING_RIGHT).toBe(72);
  });

  it("is TargetCard's own button target", () => {
    render(
      <TargetCard heading="Printers" onClick={() => undefined} dataTestId="card">
        <p>Two connected</p>
      </TargetCard>,
    );
    expect(screen.getByRole('button')).toHaveStyle({ minHeight: '3.25rem', minWidth: '3.25rem' });
  });

  it('is the range calendar\'s "Limpar" target and the line that holds it', () => {
    render(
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
      </DataViewsCopyProvider>,
    );
    expect(screen.getByTestId('range-clear')).toHaveStyle({ minHeight: '3.25rem' });
    expect(screen.getByTestId('range-calendar-line')).toHaveStyle({ minHeight: '3.25rem' });
  });

  it("is the narrow RichTextEditor toolbar's button", () => {
    render(
      <ThemeProvider theme={createTheme()}>
        <RichTextEditor value="" />
      </ThemeProvider>,
    );
    expect(emitted()).toMatch(/@container \(max-width: ?[\d.]+rem\)\s*\{\s*\.css-[\w-]+\s*\{\s*width:\s*3\.25rem;\s*height:\s*3\.25rem;/);
  });
});
