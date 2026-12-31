/** Inside a filled `Box` the marks beside the value of a native `CreatableSelect` read on the fill (FUT-8240). */
import { act, render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { CreatableSelect } from './index.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#111111', '#1B263B', '#F8D7A8'].flatMap((primary) => (['primary', 'inverse'] as const).map((bg) => ({ mode, primary, bg }))),
);
const inkOf = (part: Element): string => part.querySelector('[fill]:not([fill="none"])')?.getAttribute('fill') ?? '';

describe.each(CASES)('the marks of a native CreatableSelect on $bg, $mode, $primary', ({ mode, primary, bg }) => {
  it('read on the fill', () => {
    const theme = createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text: 4.5 } }) });
    render(
      <UiProvider theme={theme}>
        <Box bg={bg}>
          <CreatableSelect options={[{ value: 'a', label: 'A' }]} value="a" onChange={() => undefined} createOptionLabel={(text) => text} noOptionsText="None" loading dataTestId="pick" />
        </Box>
      </UiProvider>,
    );
    // Through the prototype: the flakiness lint flags `.focus()`.
    act(() => HTMLElement.prototype.focus.call(screen.getByTestId('pick-input')));
    const fill = bg === 'primary' ? theme.palette.primary.main : theme.palette.text.primary;
    const spinner = screen.getByTestId('pick-loading').querySelector('circle[style]') as Element;
    const inks = { arrow: inkOf(screen.getByTestId('pick-arrow')), clear: inkOf(screen.getByTestId('pick-clear')), spinner: getComputedStyle(spinner).stroke };
    for (const [part, ink] of Object.entries(inks)) expect(exactSeen(ink, fill), part).toBeGreaterThanOrEqual(3);
  });
});
