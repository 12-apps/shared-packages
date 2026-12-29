/** The native twin of `__tests__/input-on-a-filled-box.test.tsx`: what a field writes on a brand's fill reads there (FUT-8240). */
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { Input } from './Input.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';
import { exactSeen } from '../../../tokens/__tests__/measure';
import { Box } from '../../layout/Box/Box.native';

describe.each([['light', 4.5], ['light', 7], ['dark', 4.5], ['dark', 7]] as const)('a native field on a filled Box, %s at %s', (mode, text) => {
  const theme = createUiTheme({ mode, contrast: { text }, palette: { primary: '#6366F1' } });
  const show = (off: boolean) => (
    <UiProvider theme={theme}>
      <Box bg="primary">
        <Input label="Street" helperText="Hint" value="Elm" startAdornment="No." disabled={off} testID="field" />
      </Box>
    </UiProvider>
  );
  const inks = () => [screen.getByDisplayValue('Elm'), ...['Street', 'Hint', 'No.'].map((word) => screen.getByText(word))].map((word) => getComputedStyle(word).color);

  it('reads the value, the label, the hint and the prefix', () => {
    render(show(false));
    const fill = theme.palette.primary.main;
    // A brand's fill stays as typed, and a middle one leaves no room for 7: the best ink there is the bound then.
    const best = Math.max(exactSeen('#000', fill), exactSeen('#fff', fill));
    for (const ink of inks()) expect(exactSeen(ink, fill)).toBeGreaterThanOrEqual(Math.min(text, best));
  });

  it('leaves a disabled field in the inks it had', () => {
    render(show(true));
    const [value, label] = inks();
    for (const ink of [value, label]) expect(ink?.replaceAll(' ', '')).toBe(theme.palette.text.disabled.replaceAll(' ', ''));
  });
});
