/** Inside a filled `Box` the quiet headings of the native meter read on its own paper, which lets the fill through (FUT-8240). */
import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { UiProvider } from '../../../provider/UiProvider.native';
import { PT_BR_PASSWORD_STRENGTH_COPY as copy } from '../../../pt-BR.form';
import { solveBrandPalette } from '../../../tokens/brand-palette';
import { glassOf } from '../../../tokens/glass';
import { paintedOver } from '../../../tokens/hold-contrast';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { Box } from '../../layout/Box/Box.native';
import { PasswordStrength } from './PasswordStrength.native';
import { containerPaint } from './PasswordStrength.look';

const CASES = (['light', 'dark'] as const).flatMap((mode) =>
  ['#111111', '#1B263B', '#F8D7A8'].flatMap((primary) => (['primary', 'success', 'inverse'] as const).map((bg) => ({ mode, primary, bg }))),
);

describe.each(CASES)('the headings of a native PasswordStrength on $bg, $mode, $primary', ({ mode, primary, bg }) => {
  it('read on the paper of the meter', () => {
    const theme = createUiTheme({ mode, brandPalette: solveBrandPalette({ primary, mode, contrast: { text: 4.5 } }) });
    render(
      <UiProvider theme={theme}>
        <Box bg={bg}>
          <PasswordStrength copy={copy} value="abc" showSuggestions animated={false} />
        </Box>
      </UiProvider>,
    );
    const fill = bg === 'inverse' ? theme.palette.text.primary : theme.palette[bg].main;
    const paper = paintedOver(containerPaint(theme).stops.map(glassOf), [fill]);
    for (const heading of [copy.strengthHeading, copy.requirementsHeading, copy.suggestionsHeading]) {
      const ink = getComputedStyle(screen.getByText(heading)).color;
      for (const ground of paper) expect(exactSeen(ink, ground), heading).toBeGreaterThanOrEqual(4.5 - 0.005);
    }
  });
});
