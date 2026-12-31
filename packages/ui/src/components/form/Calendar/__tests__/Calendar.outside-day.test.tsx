import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { solveBrandPalette } from '../../../../tokens/brand-palette';
import { blend, decomposeColor } from '../../../../tokens/color';
import { createUiTheme, type UiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';
import { bandColor, endpointFill } from '../Calendar.band';
import { Calendar } from '../Calendar';
import { colorFor, isFaded } from '../Calendar.look';
import type { DayRenderArgs } from '../Calendar.types';

const over = (ground: string, colour: string): string => blend(ground, colour, decomposeColor(colour).values[3] ?? 1);
const ratio = (ink: string, ground: string): number => exactSeen(over(ground, ink), ground);

const outside: DayRenderArgs = {
  date: new Date(2026, 1, 28, 12),
  inCurrentMonth: false,
  selected: false,
  inRange: false,
  rangeStart: false,
  rangeEnd: false,
  disabled: false,
  today: false,
};

const inkOf = ({ palette }: UiTheme, day: DayRenderArgs): string =>
  ({
    'primary.contrastText': palette.primary.contrastText,
    'text.primary': palette.text.primary,
    'text.secondary': palette.text.secondary,
    'text.disabled': palette.text.disabled,
    transparent: 'transparent',
  })[colorFor(day, true, false)];

const BRANDS = ['#ffe600', '#0b1f66', '#e11d48', '#777777', '#000000', '#ffffff', '#6366f1', '#00e5ff'];
const SOLVED = (['light', 'dark'] as const).flatMap((mode) =>
  [4.5, 7].flatMap((text) => BRANDS.map((primary) => ({ mode, text, primary }))),
);
const solved = ({ mode, text, primary }: (typeof SOLVED)[number]): UiTheme =>
  createUiTheme({ brandPalette: solveBrandPalette({ primary, secondary: '#8b5cf6', mode, contrast: { text } }) });

/** Each ground a day outside the month that can be picked is drawn on, at the number, and weaker than a day of the month. */
const expectReadable = (theme: UiTheme, number: number): void => {
  const { paper, default: page } = theme.palette.background;
  const month = { ...outside, inCurrentMonth: true };
  for (const ground of [paper, page]) {
    const pressed = over(ground, theme.palette.action.hover);
    const band = over(ground, bandColor(theme, outside));
    for (const under of [ground, pressed, band]) {
      expect(ratio(inkOf(theme, outside), under)).toBeGreaterThanOrEqual(number);
    }
    expect(ratio(inkOf(theme, outside), ground)).toBeLessThan(ratio(inkOf(theme, month), ground));
  }
};

describe('a day outside the month that can be picked (FUT-8042)', () => {
  it.each(SOLVED)('reads at $text on every ground, $mode, primary $primary', (basis) => {
    expectReadable(solved(basis), basis.text);
  });

  it.each(['light', 'dark'] as const)('reads at 4.5 in the default %s theme', (mode) => {
    expectReadable(createUiTheme({ mode }), 4.5);
  });

  it('keeps the ink of the chosen day', () => {
    const theme = createUiTheme();
    const chosen = { ...outside, selected: true };
    expect(ratio(inkOf(theme, chosen), endpointFill(theme))).toBeGreaterThanOrEqual(4.5);
    expect(isFaded(chosen)).toBe(false);
  });

  it('draws it whole in the secondary ink, and still fades the one that cannot be picked', () => {
    const calendar = (isDateDisabled: (date: Date) => boolean) => (
      <Calendar ariaLabel="Dates" value={new Date(2026, 2, 14)} firstDayOfWeek={1} isDateDisabled={isDateDisabled} />
    );
    const { rerender } = render(calendar(() => false));
    const [february, march] = screen.getAllByTestId('calendar-date-28') as [HTMLElement, HTMLElement];
    expect(february).toHaveStyle({ color: 'rgba(0, 0, 0, 0.6)', opacity: '1' });
    expect(march).toHaveStyle({ color: 'rgba(0, 0, 0, 0.87)', opacity: '1' });
    rerender(calendar(() => true));
    expect(february).toHaveStyle({ color: 'rgba(0, 0, 0, 0.38)', opacity: '0.5' });
    expect(march).toHaveStyle({ color: 'rgba(0, 0, 0, 0.38)', opacity: '1' });
  });
});
