import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import type { ChipRenderer } from './chip-outlined-ink.cases';
import type { ChipLook } from '../Chip.paint';
// `.js`, spelled out, for the reason `chip-outlined-ink.cases` gives.
import { solveBrandPalette } from '../../../../tokens/brand-palette.js';
import { inkOn } from '../../../../tokens/hold-contrast';
import { createUiTheme } from '../../../../tokens/theme';
import { exactSeen } from '../../../../tokens/__tests__/measure';

type State = 'rest' | 'pressed';

/** What shows where a chip ends: its ground, and the line round it, a border or one drawn inside. */
export interface Bounds {
  ground: string;
  line?: string;
}

export interface EdgeRenderer extends Pick<ChipRenderer, 'Chip' | 'wrap'> {
  Box: React.ComponentType<{ bg?: 'primary' | 'secondary'; dataTestId?: string; children?: React.ReactNode }>;
  /** The chip `chip` at rest, or under a pointer (the web) or held down (native). */
  bounds: (state: State) => Promise<Bounds>;
}

const MID = '#777777';
const PALE = '#fdf3d8';
const MARK = 3;
const STATES = ['rest', 'pressed'] as const;
const picked: ChipLook = { variant: 'outlined', color: 'neutral', selected: true };
const soft = (color: ChipLook['color']): ChipLook => ({ variant: 'soft', color });

const CASES = [
  ['an outlined neutral one, picked, in a mid-tone Box in light', 'light', MID, 'secondary', picked],
  ['an outlined neutral one, picked, in a mid-tone Box in dark', 'dark', MID, 'primary', picked],
  ['a soft neutral one in a mid-tone Box', 'dark', MID, 'primary', soft('neutral')],
  ['a soft danger one in a pale Box', 'light', PALE, 'primary', soft('danger')],
  ['a soft warning one in a pale Box', 'light', PALE, 'primary', soft('warning')],
  ['a soft neutral one in a pale Box', 'light', PALE, 'primary', soft('neutral')],
] as const;

/** Where a chip ends inside a filled `Box`: its ground stands out from the fill, or a line round it does. */
export function boxEdgeCases({ Chip, Box, wrap, bounds }: EdgeRenderer): void {
  const themeOf = (mode: 'light' | 'dark', primary: string) => createUiTheme({ brandPalette: solveBrandPalette({ mode, primary }) });
  const chip = (look: ChipLook) => <Chip label="a" {...look} onClick={() => undefined} dataTestId="chip" />;

  describe('the edge of a Chip in a filled Box', () => {
    it.each(CASES)('shows round %s, at rest and pressed', async (_, mode, primary, bg, look) => {
      render(wrap(themeOf(mode, primary), <Box bg={bg} dataTestId="box">{chip(look)}</Box>));
      const fill = getComputedStyle(screen.getByTestId('box')).backgroundColor;
      for (const state of STATES) {
        const { ground, line = 'rgba(0, 0, 0, 0)' } = await bounds(state);
        const own = inkOn(ground, fill);
        expect(Math.max(exactSeen(own, fill), exactSeen(inkOn(line, own), fill)), state).toBeGreaterThanOrEqual(MARK);
      }
    });

    it('draws no line round a soft one on the page, nor where its ground stands out from the fill', async () => {
      const { unmount } = render(wrap(themeOf('light', PALE), chip(soft('danger'))));
      for (const state of STATES) expect((await bounds(state)).line, `page, ${state}`).toBeUndefined();
      unmount();
      render(wrap(themeOf('dark', PALE), <Box bg="primary">{chip(soft('danger'))}</Box>));
      for (const state of STATES) expect((await bounds(state)).line, `fill, ${state}`).toBeUndefined();
    });
  });
}
