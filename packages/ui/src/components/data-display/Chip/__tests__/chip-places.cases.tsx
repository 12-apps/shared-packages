import { render } from '@testing-library/react';
import type * as React from 'react';
import { describe, expect, it } from 'vitest';

import { type ChipRenderer, drawn, groundsOf, lowest, SETTINGS, themeAt } from './chip-outlined-ink.cases';
import type { ScheduleGridProps } from '../../ScheduleGrid/ScheduleGrid.types';

export interface PlacesRenderer extends Omit<ChipRenderer, 'Box'> {
  Box: React.ComponentType<{ focusable?: boolean; children?: React.ReactNode }>;
  Tooltip: React.ComponentType<{ content: React.ReactNode; children: React.ReactElement }>;
  ScheduleGrid: React.ComponentType<ScheduleGridProps>;
}

/** An outlined Chip where other components put it. */
export function placesCases({ Chip, Box, Tooltip, ScheduleGrid, wrap }: PlacesRenderer): void {
  describe.each(SETTINGS)('an outlined Chip in its place, %s, words at %s and border at %s', (mode, text, nonText) => {
    const theme = themeAt(mode, [text, nonText]);
    const reads = (id: string): void => {
      const { words, border } = drawn(id);
      expect(lowest(words, groundsOf(theme)), `${id} words`).toBeGreaterThanOrEqual(text);
      expect(lowest(border, groundsOf(theme)), `${id} border`).toBeGreaterThanOrEqual(nonText);
    };

    it('of warning reads in a Box that takes focus and tells more in a tooltip', () => {
      render(wrap(theme, <Tooltip content="b"><Box focusable><Chip label="a" size="sm" variant="outlined" color="warning" dataTestId="chip" /></Box></Tooltip>));
      reads('chip');
    });

    it('reads in the name cell of a ScheduleGrid, at rest and on a hovered ground (R5-ui-7)', () => {
      const row = {
        id: 'a',
        label: 'Ana',
        nameAdornment: <Chip label="Tag" size="sm" variant="outlined" dataTestId="tag" />,
        chips: <Chip label="1 rule" size="sm" variant="outlined" color="warning" onClick={() => undefined} dataTestId="rule" />,
      };
      render(wrap(theme, <ScheduleGrid columns={[{ label: 'Mon' }]} groups={[{ title: 'Team', rows: [row] }]} cell={() => ({ blocks: [] })} aria-label="Week" />));
      reads('tag');
      reads('rule');
    });
  });
}
