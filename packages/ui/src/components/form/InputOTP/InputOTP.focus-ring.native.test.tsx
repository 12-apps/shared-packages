/**
 * A FOCUSED NATIVE `InputOTP` BOX DRAWS NO BROWSER RING (FUT-8116).
 *
 * The box's own 2px border marks focus. On react-native-web the focused
 * `TextInput` also drew the browser's `auto` outline inside it, which a width
 * of 0 alone does not remove: the style has to be named.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { describe, expect, it } from 'vitest';

import { InputOTP } from './InputOTP.native';
import { OTP_BORDER } from './InputOTP.metrics';

const box = (index: number): HTMLElement => screen.getByTestId(`otp-slot-${index}`);

describe('InputOTP (native) focus ring', () => {
  it('names a solid zero-width outline on every box, resting and focused', async () => {
    render(<InputOTP dataTestId="otp" length={4} />);
    for (const index of [0, 1, 2, 3]) {
      expect(box(index)).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '0px' });
    }
    fireEvent.focusIn(box(1));
    await waitFor(() => expect(box(1).style.borderTopWidth).toBe(`${OTP_BORDER.focused}px`));
    expect(box(1)).toHaveStyle({ outlineStyle: 'solid', outlineWidth: '0px' });
  });
});
