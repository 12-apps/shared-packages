import { render, screen } from '@testing-library/react';
import * as React from 'react';
import { describe, expect, it } from 'vitest';

import { Box } from './Box.native';
import { AppFrame } from '../AppFrame/AppFrame.native';

/** `bleed="end"` on native: out through the Main's end gutter it sits in, and padded back (FUT-9273). */
describe('Box bleed="end" (native)', () => {
  it("runs out by the larger of Main's gutter and its end room", () => {
    render(
      <>
        <AppFrame.Main p={2} endRoom={40}>
          <Box bleed="end" mr={1} dataTestId="room" />
        </AppFrame.Main>
        <AppFrame.Main p={3} endRoom="8px">
          <Box bleed="end" dataTestId="gutter" />
        </AppFrame.Main>
      </>,
    );
    expect(screen.getByTestId('room')).toHaveStyle({ marginRight: '-40px', paddingRight: '40px' });
    expect(screen.getByTestId('gutter')).toHaveStyle({ marginRight: '-24px', paddingRight: '24px' });
  });

  it('a Box that does not ask bleeds nothing inside a Main', () => {
    render(
      <AppFrame.Main endRoom={40}>
        <Box mr={1} dataTestId="plain" />
      </AppFrame.Main>,
    );
    expect(screen.getByTestId('plain')).toHaveStyle({ marginRight: '8px' });
    expect(screen.getByTestId('plain').style.paddingRight).toBe('');
  });

  it('bleeds nothing outside a Main', () => {
    render(<Box bleed="end" dataTestId="loose" />);
    expect(screen.getByTestId('loose').style.marginRight).toBe('');
    expect(screen.getByTestId('loose').style.paddingRight).toBe('');
  });
});
