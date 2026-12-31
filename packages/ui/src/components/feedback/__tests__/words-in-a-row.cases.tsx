import { fireEvent, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { getContrastRatio } from '../../../tokens/color';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme, type UiTheme } from '../../../tokens/theme';

/** A brand on which a light theme's own words do not read. */
const DEEP = '#1a237e';

interface Row {
  part: React.ReactElement;
  /** The words it writes straight on what lies around it. */
  words: readonly string[];
  /** The button whose press brings the last of the words. */
  press?: string;
  /** The test ids of its marks. */
  marks?: readonly string[];
}

interface Rows {
  name: string;
  parts: Record<string, Row>;
  /** `children` in a `Box` with the test id `box`: filled with the brand, or painting nothing. */
  boxed: (theme: UiTheme, children: React.ReactElement, bg?: 'primary') => React.ReactElement;
}

/** What `element` reads at on `ground`. */
const readsAt = (element: HTMLElement, ground: string): number => {
  const [ink = ''] = paintedOver([getComputedStyle(element).color], [ground]);
  return getContrastRatio(ink, ground);
};

const PLACES = [
  ['on the page', undefined],
  ['in a filled Box', 'primary'],
] as const;

/** A part that paints no ground of its own reads on what it stands on, at the number the theme declares. */
export const wordsInARowCases = ({ name, parts, boxed }: Rows): void =>
  describe.each(Object.entries(parts))(`the words of %s, ${name}`, (_part, { part, words, press, marks = [] }) => {
    describe.each(PLACES)('%s', (_place, bg) => {
      it.each([4.5, 7])('read at a declared %s', async (text) => {
        const theme = createUiTheme({ mode: 'light', contrast: { text }, palette: { primary: DEEP } });
        render(boxed(theme, part, bg));
        if (press) fireEvent.click(screen.getByTestId(press));
        const ground = bg ? getComputedStyle(screen.getByTestId('box')).getPropertyValue('background-color') : theme.palette.background.default;
        for (const word of words) expect(readsAt(await screen.findByText(word), ground), word).toBeGreaterThanOrEqual(text);
        for (const mark of marks) expect(readsAt(screen.getByTestId(mark), ground), mark).toBeGreaterThanOrEqual(3);
      });
    });
  });
