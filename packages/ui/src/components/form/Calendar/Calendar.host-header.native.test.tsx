import { cleanup, render, screen } from '@testing-library/react';
import * as React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { Calendar } from './Calendar.native';
import type { CalendarProps } from './Calendar.types.native';
import { Text } from '../../typography/Text/Text.native';

/** The least width the title between the two arrows may be squeezed to. */
function titleFloor(renderHeader?: CalendarProps['renderHeader']): string {
  render(<Calendar ariaLabel="Datas" locale="pt-BR" value={new Date(2026, 8, 14)} onChange={vi.fn()} renderHeader={renderHeader} />);
  return getComputedStyle(screen.getByRole('heading', { level: 2 })).minWidth;
}

/** jsdom lays nothing out: `Calendar.native.stories.tsx` measures the arrows themselves in a browser. */
describe('Calendar (native): the room its title leaves the month arrows', () => {
  afterEach(cleanup);

  it('lets a header the host cuts short give way, so the next arrow stays in the month', () => {
    expect(titleFloor(() => <Text truncate>Escala da equipe da cozinha em setembro de 2026</Text>)).toBe('0px');
  });

  it("never squeezes the month's own name under its longest word", () => {
    expect(titleFloor()).toBe('auto');
  });
});
