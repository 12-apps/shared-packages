/**
 * Inside a filled `Box` the dial code and the arrow of a native `PhoneInput` read on what the field paints (FUT-8240), at
 * rest and under the wash of a press: the opaque wash of a solved role lies too far from the fill for one ink on both.
 */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { PhoneInput } from './PhoneInput.native';
import { EN_US_PHONE_INPUT_COPY as copy } from '../../../en-US.form';
import { UiProvider } from '../../../provider/UiProvider.native';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { paintedOver } from '../../../tokens/hold-contrast';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { createUiTheme } from '../../../tokens/theme';
import { Box } from '../../layout/Box/Box.native';
import { wordsAsTyped } from '../../layout/Box/box-colors';
import { fieldPaints } from '../Input/Input.look.native';

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#111111', '#1B263B', '#F8D7A8'].flatMap((primary) =>
    (['primary', 'inverse'] as const).flatMap((bg) => (['outlined', 'filled', 'glass'] as const).map((variant) => ({ mode, primary, bg, variant }))),
  ),
);

describe.each(CASES)('a native $variant phone on $bg, $mode, $primary', ({ mode, primary, bg, variant }) => {
  const theme = createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text: 4.5 } }) });
  const fill = bg === 'primary' ? theme.palette.primary.main : theme.palette.text.primary;
  const tints = fieldPaints(wordsAsTyped(theme, fill), variant).flat();
  const grounds = tints.length > 0 ? tints.map((tint) => paintedOver([tint], [fill])[0] ?? fill) : [fill];

  it('reads its dial code and its arrow', () => {
    render(
      <UiProvider theme={theme}>
        <Box bg={bg}>
          <PhoneInput copy={copy} variant={variant} />
        </Box>
      </UiProvider>,
    );
    const code = getComputedStyle(screen.getByTestId('country-dial-code')).color;
    const arrow = screen.getByTestId('country-dropdown-icon');
    const mark = arrow.querySelector('[fill]:not([fill="none"])')?.getAttribute('fill') ?? '';
    for (const ground of grounds) {
      expect(exactSeen(code, ground)).toBeGreaterThanOrEqual(4.5);
      expect(exactSeen(mark, ground)).toBeGreaterThanOrEqual(3);
    }
  });
});
