import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { UiProvider } from '../../../provider/UiProvider.native';
import { createUiTheme } from '../../../tokens/theme';

/** Native draws a sticky box in place, so `takesNoRoom` leaves it its room (FUT-9455). */
describe('Box takesNoRoom (native)', () => {
  it('writes no margin, at the box or in a below entry', () => {
    render(
      <UiProvider theme={createUiTheme({ mode: 'light' })}>
        <Box position="sticky" height={57} takesNoRoom below={{ phoneOrTouch: true, takesNoRoom: true }} testID="bar" />
      </UiProvider>,
    );
    const bar = screen.getByTestId('bar');
    expect(getComputedStyle(bar).marginBottom).toBe('0px');
    expect(bar.getAttributeNames().map((name) => name.toLowerCase())).not.toContain('takesnoroom');
  });
});
